(() => {
  "use strict";
  const root = document.querySelector("[data-forecast]");
  if (!root) return;

  const select = (name) => root.querySelector("[data-fc-" + name + "]");
  const data = JSON.parse(select("data").content.textContent);
  const namespace = "http://www.w3.org/2000/svg";
  const models = ["sarima", "xgb", "lstm"];
  const locale = window.InsightfullyI18n?.locale ?? "it-IT";
  const t = window.InsightfullyI18n?.text ?? ((text, values = {}) =>
    text.replace(/\{(\w+)\}/g, (token, key) => values[key] ?? token));
  const monthDetail = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  const monthTick = new Intl.DateTimeFormat(locale, { month: "short", year: "2-digit", timeZone: "UTC" });
  const inputWindows = [
    [660, 1190, 1240, 2030], [2100, 2690, 2760, 3550],
    [3620, 4210, 4280, 5070], [5140, 5730, 5800, 6590],
    [6660, 7250, 7320, 8110],
  ];
  const previewStart = inputWindows.at(-1)[3] + 330;
  const previewFinish = previewStart + 3930;
  const returnStart = previewFinish + 300;
  const forecastStart = 7350;
  const testStart = forecastStart + returnStart + 1350;
  const storyTimes = [0, 4800, forecastStart, testStart, testStart + 7150];
  const heldoutLaunch = 1320;
  const heldoutFlight = 790;
  const heldoutStep = 222;
  const heldoutArrival = heldoutLaunch + heldoutFlight;
  const weightedDelay = heldoutArrival + 11 * heldoutStep + 390;
  const colors = ["#7fbdff", "#d7baff", "#ffcb94"];
  const dashes = [[6, 4], [2, 4], [11, 4, 2, 4]];
  const duration = storyTimes.at(-1);
  const waveCount = 6;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const chapters = [
    {key: "booking", title: "Dagli acquisti alla curva", text: "Ogni volta che qualcuno compra un biglietto, il totale del mese cresce. I totali mensili formano la domanda storica.", label: "Biglietti acquistati"},
    {key: "learning", title: "I modelli imparano dai dati passati", text: "Usiamo 84 mesi di storico per riconoscere tendenze e ricorrenze, come i picchi estivi.", label: "Mesi di storico"},
    {key: "forecast", title: "Dal passato ai prossimi dodici mesi", text: "Partiamo dallo storico e dalla stagionalità. XGBoost integra anche i posti disponibili, le visite senza acquisto e i prezzi.", label: "Mesi previsti"},
    {key: "test", title: "Quanto siamo andati vicini?", text: "La linea bianca mostra cosa è successo nei 12 mesi tenuti da parte. Confrontiamo questi valori con le stime dei modelli.", label: "Mesi verificati"},
  ];
  const detail = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const decimal = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const svg = select("chart");
  const plot = select("plot");
  const slider = select("month");
  const segmentPicker = select("segment");
  const play = select("play");
  const progress = select("progress");
  const story = select("story");
  const flow = select("flow");
  const lab = select("lab");
  const drawer = select("test-drawer");
  const holdoutCard = drawer.querySelector(".fc-test-holdout");
  const heldoutMonths = [...holdoutCard.querySelectorAll("[data-fc-test-month]")];
  const trainToggle = select("train-toggle");
  const inputs = [...lab.querySelectorAll("[data-fc-lab-input]")];
  const output = select("lab-output");
  const labBars = select("lab-bars");
  const calendar = [...lab.querySelectorAll(".fc-lab-calendar span")];
  const monthInitial = new Intl.DateTimeFormat(locale, { month: "narrow", timeZone: "UTC" });
  for (const row of [calendar, [...lab.querySelectorAll(".fc-lab-history-axis span")]]) {
    row.forEach((element, index) => {
      const month = new Date(Date.UTC(data.startYear, index, 1));
      element.textContent = monthInitial.format(month);
    });
  }
  const canvas = select("lab-curve");
  const context = canvas.getContext("2d");
  const transfer = document.createElement("canvas");
  transfer.className = "fc-transfer";
  transfer.setAttribute("aria-hidden", "true");
  plot.append(transfer);
  const transferContext = transfer.getContext("2d");
  const clusterLabel = select("source-cluster");
  const price = new Intl.NumberFormat(locale, { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
  const drivers = ["capacity", "interest", "prices"].map((key) => ({
    key,
    bars: [...lab.querySelectorAll('[data-fc-lab-driver="' + key + '"] > span')],
    range: lab.querySelector('[data-fc-driver-value="' + key + '"]'),
    format: key === "prices" ? price : detail,
  }));
  const inputItems = [Array.from(labBars.children), calendar, ...drivers.map(({ bars }) => bars)];
  const modelTarget = output.querySelector(".fc-lab-output-label span");
  modelTarget.replaceChildren(...["SARIMA", "XGBoost", "LSTM"].flatMap((name, i) => {
    const marker = document.createElement("span");
    marker.dataset.fcLabModel = models[i];
    marker.textContent = name;
    return i ? [" · ", marker] : [marker];
  }));
  const legend = root.querySelector(".fc-legend");
  const packet = document.createElement("span");
  packet.className = "fc-lab-packet";
  packet.setAttribute("data-fc-lab-packet", "");
  packet.setAttribute("aria-hidden", "true");
  lab.append(packet);
  lab.hidden = drawer.hidden = false;
  const [historyBars] = inputItems;
  let previewSize, transferSize;
  let trainingExpanded = false;

  const results = select("results");
  const observedKey = root.querySelector(".fc-key-observed");
  const storyCopy = story.querySelector(".fc-story-copy");
  const panel = document.createElement("div");
  panel.className = "fc-story-panel";
  panel.append(...storyCopy.children);
  const storyPanels = chapters.map((chapter, index) => {
    const element = index === 0 ? panel : panel.cloneNode(true);
    element.querySelector("[data-fc-title]").textContent = t(chapter.title);
    element.querySelector("[data-fc-story-text]").textContent = t(chapter.text);
    element.querySelector("[data-fc-story-label]").textContent = t(chapter.label);
    element.querySelector("[data-fc-story-value]").textContent = detail.format(index === 1 ? data.trainMonths : 12);
    element.querySelector("[data-fc-story-month]").hidden = index !== 0;
    storyCopy.append(element);
    return element;
  });
  const storyValue = panel.querySelector("[data-fc-story-value]");
  const storyMonth = panel.querySelector("[data-fc-story-month]");
  const resultBody = document.createElement("div");
  resultBody.className = "fc-results-body";
  resultBody.append(...results.children);
  results.append(resultBody);
  root.dataset.fcMotion = "true";
  const chapterButtons = [...root.querySelectorAll("[data-fc-chapter]")];
  const flowNodes = [...flow.querySelectorAll("[data-fc-flow-node]")];
  const modelButtons = new Map(Array.from(root.querySelectorAll("[data-fc-model]"),
    (button) => [button.dataset.fcModel, button]));
  const scoreFields = new Map(models.map((id) =>
    [id, root.querySelector('[data-fc-error="' + id + '"] .fc-score')]));
  const readingFields = new Map(["actual", ...models].map((id) =>
    [id, root.querySelector('[data-fc-reading="' + id + '"]')]));

  let segment = data.segments[0];
  let selectedMonth = Number(slider.value);
  let frame = null;
  let lastTime = null;
  let elapsed = 0;
  let staged = null;
  let activeChapter = -1;
  let autoPlayed = false;
  let resumeInView = false;
  let transport;

  function svgNode(name, props = {}, caption) {
    const node = document.createElementNS(namespace, name);
    for (const [attribute, value] of Object.entries(props)) node.setAttribute(attribute, value);
    if (caption !== undefined) node.textContent = caption;
    return node;
  }

  function monthDate(offset) {
    return new Date(Date.UTC(data.startYear, offset, 1));
  }

  function dateLabel(index) {
    return monthDetail.format(monthDate(data.trainMonths + index));
  }

  function readingLabel(value) {
    const difference = Math.round(value * 10) / 10;
    if (difference < 0) return "−" + detail.format(Math.abs(difference));
    if (difference > 0) return "+" + detail.format(difference);
    return "0";
  }

  function updateReadings() {
    const actual = segment.actual[data.trainMonths + selectedMonth];
    const label = dateLabel(selectedMonth);
    select("month-label").textContent = label;
    slider.setAttribute("aria-valuetext", label);
    readingFields.get("actual").textContent = detail.format(actual);
    for (const id of models) {
      const reading = segment.predictions[id][selectedMonth];
      const delta = document.createElement("span");
      delta.className = "fc-delta";
      delta.textContent = "(" + readingLabel(reading - actual) + ")";
      readingFields.get(id).replaceChildren(detail.format(reading), delta);
    }
  }

  function updateScores() {
    const actuals = segment.actual.slice(data.trainMonths);
    const denominator = segment.weights.reduce((total, weight) => total + weight, 0);
    const scores = models.map((id) => {
      const errors = segment.predictions[id].reduce((total, forecast, index) =>
        total + segment.weights[index] * (forecast - actuals[index]) ** 2, 0);
      return Math.sqrt(errors / denominator);
    });
    const best = Math.min(...scores);
    models.forEach((id, index) => {
      scoreFields.get(id).textContent = decimal.format(scores[index]);
      modelButtons.get(id).toggleAttribute("data-fc-best", scores[index] === best);
    });
  }

  function updateFocus() {
    if (!staged) return;
    const { focus, gaps, offset, x, y, top, bottom } = staged;
    const dataIndex = offset + selectedMonth;
    const px = x(dataIndex);
    const actual = segment.actual[data.trainMonths + selectedMonth];
    const activeModels = models.filter((id) => modelButtons.get(id).getAttribute("aria-pressed") === "true");
    const spacing = staged.width < 440 ? 3 : 5;
    gaps.replaceChildren(...activeModels.map((id, i) => {
      const gx = px + (i - (activeModels.length - 1) / 2) * spacing;
      return svgNode("line", { class: "fc-test-gap fc-" + id, x1: gx, x2: gx,
        y1: y(actual), y2: y(segment.predictions[id][selectedMonth]) });
    }));
    const dots = activeModels.map((id) => svgNode("circle", {
        class: "fc-focus-dot fc-" + id, cx: px, cy: y(segment.predictions[id][selectedMonth]), r: 4.6,
      }));
    focus.replaceChildren(
      svgNode("line", { class: "fc-focus-line", x1: px, y1: top, x2: px, y2: bottom }),
      ...dots,
      svgNode("circle", { class: "fc-focus-dot fc-observed", cx: px, cy: y(actual), r: 5.3 }),
    );
  }

  function buildBookingFlow({width, top, left, right, history, x, y}) {
    const compact = width < 440;
    const travelers = compact ? 6 : 8;
    const tileWidth = Math.min(compact ? 35 : 52, (right - left) / travelers - 5);
    const tileY = Math.min(42, top - 40);
    const layer = svgNode("g", {class: "fc-book-flow", "aria-hidden": "true", "pointer-events": "none"});
    const sources = Array.from({length: travelers}, (_, index) => {
      const sourceX = left + (index + .5) * (right - left) / travelers;
      const group = svgNode("g", {class: "fc-book-person", transform: "translate(" + sourceX + " " + tileY + ")"});
      const sale = svgNode("g", {class: "fc-book-sale", opacity: 0});
      sale.append(
        svgNode("circle", {cx: 10, cy: -1, r: 7.5, fill: "#bee8ff", stroke: "#d9f3ff", "stroke-width": 1}),
        svgNode("path", {d: "M6.5-1 9 1.5l4.7-5", fill: "none", stroke: "#163c65",
          "stroke-width": 1.5, "stroke-linecap": "round", "stroke-linejoin": "round"}),
      );
      const figures = svgNode("g", {transform: "scale(" + Math.min(1, tileWidth / 35) + ")"});
      figures.append(
        svgNode("path", {class: "fc-book-avatar", d: "M-14 8v-1a7 7 0 0 1 14 0v1M-7-2a4 4 0 1 0 0-8 4 4 0 1 0 0 8",
          fill: "none", stroke: "#b1dbff", "stroke-width": 1.7, "stroke-linecap": "round"}),
        svgNode("path", {class: "fc-book-phone", d: "M7-8h6v14H7zM9 3.5h2", fill: "none", stroke: "#79b5e3",
          "stroke-width": 1.2, "stroke-linecap": "round", "stroke-linejoin": "round"}),
        sale,
      );
      group.append(svgNode("rect", {class: "fc-book-person-card", x: -tileWidth / 2, y: -21, width: tileWidth,
        height: 42, rx: 8, fill: "#183b62", stroke: "#4273a8"}), figures);
      layer.append(group);
      return {x: sourceX + 9, y: tileY + 18, sale};
    });
    const tickets = Array.from({length: 9}, (_, index) => {
      const trail = svgNode("path", {class: "fc-book-trail", fill: "none", stroke: "#98d2ff", "stroke-width": 1.3,
        "stroke-linecap": "round", opacity: 0});
      const stub = svgNode("g", {class: "fc-book-ticket", opacity: 0});
      stub.append(
        svgNode("path", {d: "M-9-5H9v2.5a2.5 2.5 0 0 0 0 5V5H-9V2.5a2.5 2.5 0 0 0 0-5Z",
          fill: index % 3 ? "#d6edff" : "#ffd3a0", stroke: "#315b85", "stroke-width": 1,
          "stroke-linejoin": "round"}),
        svgNode("path", {d: "M-4-1.6H0M-4 1.6H0M3-3v6", fill: "none", stroke: "#47719a",
          "stroke-width": .9, "stroke-linecap": "round"}),
      );
      layer.append(trail, stub);
      return {trail, stub};
    });
    const impact = svgNode("circle", {class: "fc-book-impact", r: 4, fill: "#d7edff", "fill-opacity": .24,
      stroke: "#c5e8ff", "stroke-width": 1.5, opacity: 0});
    layer.append(impact);

    function paint(waveProgress, fraction, targetIndex, count, opacity) {
      layer.setAttribute("opacity", opacity);
      layer.setAttribute("transform", "translate(0 " + (-9 * (1 - opacity)) + ")");
      if (!opacity) return;
      const arrivalX = x(targetIndex);
      const arrivalY = y(history[targetIndex]);
      const energy = Math.min(count, tickets.length);
      const activity = new Array(travelers).fill(0);
      for (const [index, {trail, stub}] of tickets.entries()) {
        const start = .07 + index * .047;
        const end = .65 + index * .035;
        if (index >= energy || waveProgress < start || waveProgress >= end) {
          stub.setAttribute("opacity", 0);
          trail.setAttribute("opacity", 0);
          continue;
        }
        const sourceIndex = (targetIndex + index * 3 + Math.floor(index / 3)) % travelers;
        const source = sources[sourceIndex];
        const age = (waveProgress - start) / (end - start);
        const flare = Math.sin(Math.PI * Math.min(1, age * 3));
        activity[sourceIndex] = Math.max(activity[sourceIndex], flare);
        const sweep = ((index % 3) - 1) * Math.min(42, (right - left) * .11);
        const midX = Math.max(left, Math.min(right, .5 * (source.x + arrivalX) + sweep));
        const midY = source.y + (arrivalY - source.y) * .27;
        const point = (progress) => {
          const rest = 1 - progress;
          return [
            rest * rest * source.x + 2 * rest * progress * midX + progress * progress * arrivalX,
            rest * rest * source.y + 2 * rest * progress * midY + progress * progress * arrivalY,
          ];
        };
        const position = point(age);
        const tail = point(Math.max(0, age - .13));
        const scale = (compact ? .9 : 1.07) * (1 - .5 * age ** 3);
        const alpha = Math.min(1, age * 12, (1 - age) * 5);
        const tilt = ((index % 4) - 1.5) * (12 + 8 * fraction) * (1 - age);
        stub.setAttribute("transform", "translate(" + position.join(" ") + ") rotate(" + tilt + ") scale(" + scale + ")");
        stub.setAttribute("opacity", alpha);
        trail.setAttribute("d", "M" + tail.join(" ") + "L" + position.join(" "));
        trail.setAttribute("opacity", alpha * .32);
      }
      sources.forEach(({sale}, index) => sale.setAttribute("opacity", activity[index]));
      const arrival = Math.max(0, (waveProgress - .64) / .36);
      impact.setAttribute("cx", arrivalX);
      impact.setAttribute("cy", arrivalY);
      impact.setAttribute("r", 4 + arrival * 13);
      impact.setAttribute("opacity", Math.sin(Math.PI * arrival) * .9);
    }

    return {layer, paint};
  }

  function buildPlot() {
    const width = Math.max(220, Math.round(plot.getBoundingClientRect().width));
    const height = Math.round(plot.getBoundingClientRect().height);
    const top = Math.max(96, Math.ceil(drawer.getBoundingClientRect().height) + 44);
    resizePreview();
    transferSize = resizeCanvas(transfer, transferContext, transferSize);
    if (staged?.width === width && staged.height === height && staged.top === top &&
        staged.segment === segment && staged.trainingExpanded === trainingExpanded) {
      draw(elapsed);
      return;
    }
    const compact = width < 440;
    const left = compact ? 31 : 42;
    const right = width - (compact ? 8 : 13);
    const bottom = height - 31;
    const historyCount = trainingExpanded ? data.trainMonths : compact ? 14 : 22;
    const historyStart = data.trainMonths - historyCount;
    const history = segment.actual.slice(historyStart, data.trainMonths);
    const actual = segment.actual.slice(data.trainMonths);
    const chartValues = [...history, ...actual, ...models.flatMap((id) => segment.predictions[id])];
    const padding = compact ? 7 : 9;
    const step = Math.max(5, Math.ceil((Math.max(...chartValues) - Math.min(...chartValues) + padding * 2) / 20) * 5);
    const min = Math.floor((Math.min(...chartValues) - padding) / step) * step;
    const max = Math.ceil((Math.max(...chartValues) + padding) / step) * step;
    const x = (index) => left + index / (historyCount + actual.length - 1) * (right - left);
    const y = (value) => bottom - (value - min) / (max - min) * (bottom - top);
    const cut = x(historyCount - 0.5);
    const branchFrom = x(historyCount - 1);

    function path(values, start, id) {
      const points = values.map((value, index) => x(index + start).toFixed(2) + "," + y(value).toFixed(2)).join(" ");
      return svgNode("polyline", { class: "fc-trace fc-" + id, points });
    }

    function revealGroup(id, from) {
      const rect = svgNode("rect", { x: from, y: 0, width: 0, height });
      const clip = svgNode("clipPath", { id: "forecast-clip-" + id });
      clip.append(rect);
      defs.append(clip);
      return {
        rect,
        layer: svgNode("g", { "clip-path": "url(#forecast-clip-" + id + ")" }),
      };
    }

    const defs = svgNode("defs");
    const past = revealGroup("past", left - 3);
    const future = revealGroup("future", branchFrom - 3);
    const heldout = revealGroup("actual", branchFrom - 3);
    const guide = svgNode("g");
    const labelAttrs = { x: cut + 8, y: top - 13, class: "fc-plot-label fc-test-label" };
    const futureLabel = svgNode("text", labelAttrs, t("FUTURO · 12 MESI"));
    const testLabel = svgNode("text", labelAttrs, t("TEST · 12 MESI"));
    guide.append(
      svgNode("rect", { x: cut, y: top, width: right - cut, height: bottom - top, class: "fc-test-zone" }),
      svgNode("line", { x1: cut, y1: top - 4, x2: cut, y2: bottom, class: "fc-cut-line" }),
      futureLabel, testLabel,
    );

    const grid = svgNode("g");
    if (trainingExpanded) grid.append(svgNode("rect", {
      x: left, y: top, width: cut - left, height: bottom - top, class: "fc-training-zone",
    }));
    for (let value = min; value <= max; value += step) {
      const py = y(value);
      grid.append(
        svgNode("line", { x1: left, y1: py, x2: right, y2: py, class: "fc-grid-line" }),
        svgNode("text", { x: left - 7, y: py + 4, "text-anchor": "end", class: "fc-tick" }, detail.format(value)),
      );
    }
    const testLast = historyCount + actual.length - 1;
    const indices = trainingExpanded
      ? (compact ? [0, 42, testLast] : [0, 24, 48, 72, historyCount, testLast])
      : (compact ? [0, historyCount, testLast] : [0, 7, 14, historyCount, historyCount + 4, historyCount + 8, testLast]);
    for (const index of indices) {
      const offset = historyStart + index;
      const label = monthTick.format(monthDate(offset));
      const anchor = index === 0 ? "start" : index === testLast ? "end" : "middle";
      grid.append(svgNode("text", { x: x(index), y: height - 9, "text-anchor": anchor, class: "fc-tick" }, label));
    }

    past.layer.append(path(history, 0, "history"));
    const last = history.at(-1);
    const traces = new Map();
    for (const id of models) {
      const trace = path([last, ...segment.predictions[id]], historyCount - 1, id);
      traces.set(id, trace);
      future.layer.append(trace);
    }
    heldout.layer.append(path(actual, historyCount, "observed"));
    const markers = actual.map((value, index) => {
      const px = x(historyCount + index);
      const node = svgNode("circle", { class: "fc-marker", cx: px, cy: y(value), r: 2.5 });
      if (segment.weights[index] > 1) node.setAttribute("data-fc-weighted-month", "");
      heldout.layer.append(node);
      return { node, at: px - branchFrom + 3 };
    });
    const focus = svgNode("g", { "pointer-events": "none" });
    const gaps = svgNode("g", { class: "fc-test-gaps", "aria-hidden": "true", "pointer-events": "none" });
    const booking = buildBookingFlow({width, top, left, right, history, x, y});
    const mouseArea = svgNode("rect", {
      class: "fc-hover-slots", x: cut, y: top, width: right - cut + 3, height: bottom - top, fill: "transparent",
    });
    mouseArea.addEventListener("pointerdown", (event) => {
      if (trainingExpanded) return;
      autoPlayed = true;
      resumeInView = false;
      const rect = svg.getBoundingClientRect();
      const svgX = (event.clientX - rect.left) * width / rect.width;
      const index = Math.round((svgX - left) / (right - left) * testLast - historyCount);
      selectedMonth = Math.min(11, Math.max(0, index));
      slider.value = selectedMonth;
      complete();
      updateFocus();
      updateReadings();
    });

    svg.setAttribute("viewBox", [0, 0, width, height].join(" "));
    svg.setAttribute("aria-label", t(
      "Profilo {profile}. Storico, tre previsioni, valori osservati nel test e scostamenti sotto il grafico.",
      { profile: segmentPicker.selectedOptions[0].textContent },
    ));
    svg.replaceChildren(
      defs, guide, grid,
      svgNode("text", { x: left, y: top - 13, class: "fc-plot-label" }, trainingExpanded ? t("84 mesi passati") : t("STORICO · ESTRATTO")),
      past.layer, future.layer, heldout.layer, gaps, focus, booking.layer, mouseArea,
    );
    staged = { width, height, segment, trainingExpanded, guide, futureLabel, testLabel, past, future, heldout, focus, gaps, traces, markers,
      booking, history, historyStart, offset: historyCount, x, y, top, bottom, left,
      historyWidth: branchFrom - left + 6, testWidth: right - branchFrom + 6 };
    updateVisibility();
    fillLabHistory();
    updateFocus();
    draw(elapsed);
  }

  function ratio(value, start, end) {
    return Math.max(0, Math.min(1, (value - start) / (end - start)));
  }

  function ease(value, start, end) {
    const p = ratio(value, start, end);
    return p * p * (3 - 2 * p);
  }

  function paintPanel(element, opacity, offset = 0) {
    const alpha = String(Math.round(opacity * 1000) / 1000);
    const visibility = alpha === "0" ? "hidden" : "visible";
    const dy = Math.round(offset * 100) / 100;
    const transform = dy ? "translateY(" + dy + "px)" : "";
    if (element.style.opacity !== alpha) element.style.opacity = alpha;
    if (element.style.visibility !== visibility) element.style.visibility = visibility;
    if (element.style.transform !== transform) element.style.transform = transform;
  }

  function writeText(element, value) {
    if (element.textContent !== value) element.textContent = value;
  }

  function setChapter(next) {
    if (next === activeChapter) return;
    activeChapter = next;
    root.dataset.fcScene = chapters[next].key;
    root.dataset.fcPhaseAccent = String(next === 2);
    flow.setAttribute("aria-hidden", String(next !== 1));
    lab.inert = next !== 2;
    drawer.inert = next !== 3;
    lab.setAttribute("aria-hidden", String(next !== 2));
    drawer.setAttribute("aria-hidden", String(next !== 3));
    storyPanels.forEach((element, index) => {
      element.inert = index !== next;
      element.setAttribute("aria-hidden", String(index !== next));
    });
    for (const [index, control] of chapterButtons.entries()) {
      control.setAttribute("aria-pressed", String(index === next));
    }
    for (const [index, node] of flowNodes.entries()) {
      node.dataset.state = index < next ? "passed" : index === next ? "active" : "next";
    }
  }

  function drawStory(value, next, motion) {
    const boundary = storyTimes[next + 1];
    const blend = motion && next < chapters.length - 1 ? ease(value, boundary - 360, boundary) : 0;
    storyPanels.forEach((element, index) => {
      if (index === next) paintPanel(element, 1 - blend, -7 * blend);
      else if (index === next + 1) paintPanel(element, blend, 7 * (1 - blend));
      else paintPanel(element, 0);
    });
  }

  function drawBookings(value, opacity) {
    const {booking, history, historyStart, left, x, past} = staged;
    const bookingFraction = ratio(value, 0, storyTimes[1]);
    const wavePosition = Math.min(waveCount - .0001, bookingFraction * waveCount);
    const wave = Math.floor(wavePosition);
    const waveProgress = wavePosition - wave;
    const first = Math.max(0, Math.ceil(wave * history.length / waveCount) - 1);
    const target = Math.ceil((wave + 1) * history.length / waveCount) - 1;
    const arrival = ease(waveProgress, .38, .95);
    const lineEnd = x(first) + (x(target) - x(first)) * arrival;
    const count = Math.round(4 + 5 * history[target] / Math.max(...history));
    past.rect.setAttribute("width", Math.max(0, lineEnd - left + 6) * ratio(value, 240, 560));
    booking.paint(waveProgress, bookingFraction, target, count, opacity);
    writeText(storyMonth, monthDetail.format(monthDate(historyStart + target)));
    writeText(storyValue, detail.format(Math.round(history[target] * arrival) * 1000));
  }

  function fillLabHistory() {
    const months = segment.actual.slice(data.trainMonths - historyBars.length, data.trainMonths);
    const setBars = (bars, values, min) => {
      const span = Math.max(1, Math.max(...values) - min);
      bars.forEach((bar, i) => {
        const height = 12 + 88 * (values[i] - min) / span;
        bar.style.setProperty("--fc-volume", height.toFixed(1) + "%");
      });
    };
    writeText(clusterLabel, segmentPicker.selectedOptions[0].textContent);
    setBars(historyBars, months, 0);
    drivers.forEach(({ key, bars, range, format }) => {
      const values = segment.drivers[key].values.slice(data.trainMonths);
      setBars(bars, values, 0);
      if (range) {
        const low = Math.min(...values);
        const high = Math.max(...values);
        writeText(range, format.formatRange?.(low, high) ?? format.format(low) + "–" + format.format(high));
      }
    });
    const observed = segment.actual.slice(data.trainMonths);
    const maximum = Math.max(...observed);
    heldoutMonths.forEach((month, i) => month.style.setProperty("--fc-observed", (observed[i] / maximum).toFixed(3)));
  }

  function resizeCanvas(surface, canvasContext, previous) {
    if (!canvasContext) return null;
    const rect = surface.getBoundingClientRect();
    const width = Math.round(rect.width);
    const height = Math.round(rect.height);
    if (!width || !height || (previous?.width === width && previous.height === height)) return previous;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    surface.width = width * pixelRatio;
    surface.height = height * pixelRatio;
    canvasContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    return { width, height };
  }

  function resizePreview() {
    previewSize = resizeCanvas(canvas, context, previewSize);
  }

  function previewCurves(time) {
    const { width, height } = previewSize;
    const left = 5, right = width - 5, top = 7, bottom = height - 7;
    const last = segment.actual[data.trainMonths - 1];
    const forecasts = models.map(id => [last, ...segment.predictions[id]]);
    const { baselinePredictions, capacityPredictions, interestPredictions } = segment.validation.xgb;
    const versions = [baselinePredictions, capacityPredictions, interestPredictions, segment.predictions.xgb];
    const values = [...forecasts.flat(), ...versions.slice(0, -1).flat()];
    const low = Math.min(...values) - 6, high = Math.max(...values) + 6;
    const x = i => left + i / baselinePredictions.length * (right - left);
    const y = value => bottom - (value - low) / (high - low) * (bottom - top);
    const treeForecast = baselinePredictions.slice();
    for (const [index, [, , , land]] of inputWindows.slice(2).entries()) {
      const progress = ease(time, land, land + 630);
      treeForecast.forEach((value, month) => {
        treeForecast[month] = value + (versions[index + 1][month] - value) * progress;
      });
    }
    forecasts[1] = [last, ...treeForecast];
    return forecasts.map(forecast => forecast.map((value, i) => [x(i), y(value)]));
  }

  function paintTrace(ctx, points, index) {
    ctx.strokeStyle = colors[index];
    ctx.lineWidth = 2.2;
    ctx.lineJoin = "round";
    ctx.setLineDash(dashes[index]);
    ctx.beginPath();
    points.forEach(([x, y], i) => {
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    ctx.stroke();
  }

  function drawPreview(time, handoff) {
    if (!context || !previewSize) return;
    const { width, height } = previewSize;
    context.clearRect(0, 0, width, height);
    context.strokeStyle = "#84addd55";
    context.lineWidth = 1;
    context.setLineDash([]);
    context.beginPath();
    for (const fraction of [0.2, 0.55, 0.9]) {
      context.moveTo(5, height * fraction);
      context.lineTo(width - 5, height * fraction);
    }
    context.stroke();
    if (handoff) return;

    previewCurves(time).forEach((line, index) => {
      if (modelButtons.get(models[index]).getAttribute("aria-pressed") !== "true") return;
      const progress = index === 1
        ? ease(time, inputWindows[1][3], inputWindows[2][3])
        : ease(time, previewStart + index * 190, previewFinish);
      if (!progress) return;
      context.save();
      context.beginPath();
      context.rect(0, 0, 5 + (width - 10) * progress + 2, height);
      context.clip();
      paintTrace(context, line, index);
      context.restore();
    });
  }

  function drawLab(time, alpha, motion, handoff) {
    if (!alpha) {
      packet.style.visibility = "hidden";
      return;
    }
    let moving = false;
    inputs.forEach((card, i) => {
      const [start, ready, launch, land] = inputWindows[i];
      card.dataset.state = time >= land ? "passed" : time >= start ? "active" : "next";
      const readyFraction = motion ? ease(time, start, ready) : Number(time >= start);
      inputItems[i].forEach((item, index) => {
        const step = motion ? ease(readyFraction, index / 14, (index + 2) / 14) : readyFraction;
        item.style.opacity = .22 + .78 * step;
        item.style.transform = "scaleY(" + (.18 + .82 * step) + ")";
      });

      if (!motion || time < launch || time >= land) return;
      moving = true;
      const progress = ease(time, launch, land);
      const bounds = lab.getBoundingClientRect();
      const a = card.getBoundingClientRect();
      const destination = i >= 2 ? modelTarget.querySelector('[data-fc-lab-model="xgb"]') : output;
      const b = destination.getBoundingClientRect();
      const ax = a.left + a.width * .55 - bounds.left;
      const ay = a.top + a.height * .76 - bounds.top;
      const bx = b.left + b.width * .49 - bounds.left;
      const by = b.top + (i >= 2 ? b.height / 2 : Math.min(42, b.height * .32)) - bounds.top;
      const x = ax + (bx - ax) * progress;
      const y = ay + (by - ay) * progress - Math.sin(Math.PI * progress) * 13;
      packet.dataset.kind = card.dataset.fcLabInput;
      writeText(packet, card.querySelector("strong").textContent);
      packet.style.visibility = "visible";
      packet.style.opacity = Math.min(1, progress * 9, (1 - progress) * 9).toFixed(3);
      packet.style.transform = "translate(" + x + "px," + y + "px) translate(-50%,-50%)";
    });
    if (!moving) packet.style.visibility = "hidden";

    output.dataset.state = time >= previewFinish ? "passed" : time >= inputWindows[1][3] ? "active" : "next";
    drawPreview(time, handoff);
  }

  function flyCurves(age, bounds) {
    if (!previewSize) return;
    const canvasBounds = canvas.getBoundingClientRect();
    const chartBounds = svg.getBoundingClientRect();
    const last = segment.actual[data.trainMonths - 1];
    const progress = ease(age, returnStart, storyTimes[3] - storyTimes[2]);
    previewCurves(previewFinish).forEach((curve, index) => {
      const id = models[index];
      if (modelButtons.get(id).getAttribute("aria-pressed") !== "true") return;
      const forecast = [last, ...segment.predictions[id]];
      const moving = curve.map(([x, y], i) => {
        const ax = canvasBounds.left - bounds.left + x;
        const ay = canvasBounds.top - bounds.top + y;
        const bx = chartBounds.left - bounds.left + staged.x(staged.offset - 1 + i);
        const by = chartBounds.top - bounds.top + staged.y(forecast[i]);
        return [ax + (bx - ax) * progress, ay + (by - ay) * progress];
      });
      paintTrace(transferContext, moving, index);
    });
  }

  function drawHeldout(time, visible, motion, bounds) {
    holdoutCard.dataset.state = time >= weightedDelay ? "scored" : time >= heldoutLaunch ? "open" : "sealed";
    let moving = false;
    for (const [i, month] of heldoutMonths.entries()) {
      const launch = heldoutLaunch + i * heldoutStep;
      const arrival = launch + heldoutFlight;
      month.style.opacity = visible && time >= launch ? "0" : "";
      if (!visible || !motion || !transferContext || time < launch || time >= arrival) continue;
      const rect = month.getBoundingClientRect();
      const p = ease(time, launch, arrival);
      const ax = rect.left - bounds.left + rect.width / 2;
      const ay = rect.top - bounds.top + rect.height / 2;
      const bx = staged.x(staged.offset + i);
      const by = staged.y(segment.actual[data.trainMonths + i]);
      const x = ax + (bx - ax) * p;
      const y = ay + (by - ay) * p - 14 * Math.sin(Math.PI * p);
      transferContext.fillStyle = "#e6f4ff";
      transferContext.beginPath();
      transferContext.ellipse(x, y, 4 - 1.4 * p, 3.2 - .6 * p, 0, 0, Math.PI * 2);
      transferContext.fill();
      moving = true;
    }
    return moving;
  }

  function testWidthAt(time) {
    const { markers, testWidth } = staged;
    if (time < heldoutArrival) return 0;
    const month = Math.min(markers.length - 1, Math.floor((time - heldoutArrival) / heldoutStep));
    const previous = month > 0 ? markers[month - 1].at + 4 : 0;
    const target = month === markers.length - 1 ? testWidth : markers[month].at + 4;
    const edge = heldoutArrival + month * heldoutStep;
    return previous + (target - previous) * ease(time, edge, edge + 175);
  }

  function setTraining(value) {
    trainingExpanded = value;
    root.dataset.fcTraining = String(value);
    trainToggle.setAttribute("aria-pressed", String(value));
    slider.disabled = value;
  }

  function draw(value) {
    const { guide, futureLabel, testLabel, past, future, heldout, focus, gaps, traces, markers,
      booking, historyWidth, testWidth } = staged;
    const [, learningStart, forecastStart, testStart] = storyTimes;
    const next = value < learningStart ? 0 : value < forecastStart ? 1 : value < testStart ? 2 : 3;
    const motion = !reducedMotion.matches;
    setChapter(next);
    drawStory(value, next, motion);
    const forecastTime = value - forecastStart;
    const testTime = value - testStart;
    const glow = next === 2 ? Math.sin(Math.PI * ratio(forecastTime, 0, 1100)) : 0;
    root.style.setProperty("--fc-forecast-glow", glow.toFixed(3));
    const labAlpha = motion
      ? ease(value, forecastStart - 120, forecastStart + 480) * (1 - ease(forecastTime, returnStart, testStart - forecastStart))
      : Number(next === 2);
    const drawerAlpha = motion ? ease(value, testStart - 110, testStart + 350) : Number(next === 3);
    const flying = motion && transferContext && transferSize && previewSize && next === 2 && forecastTime >= returnStart;
    paintPanel(lab, labAlpha, motion && forecastTime < returnStart ? 9 * (1 - labAlpha) : 0);
    paintPanel(svg, 1 - labAlpha);
    paintPanel(legend, 1 - labAlpha);
    svg.style.pointerEvents = labAlpha > .05 ? "none" : "";
    paintPanel(drawer, drawerAlpha, motion ? 5 * (1 - drawerAlpha) : 0);
    if (transferContext && transferSize) transferContext.clearRect(0, 0, transferSize.width, transferSize.height);
    drawLab(forecastTime, labAlpha, motion, flying);
    const bounds = plot.getBoundingClientRect();
    if (flying) flyCurves(forecastTime, bounds);
    const flyingMonths = drawHeldout(testTime, drawerAlpha > 0, motion, bounds);
    paintPanel(transfer, Number(flying || flyingMonths));
    const scoring = testTime >= weightedDelay;
    root.dataset.fcScoring = String(scoring);

    const travelers = motion ? 1 - ease(value, learningStart - 120, learningStart + 360) : Number(next === 0);
    if (next === 0 || travelers > 0) drawBookings(Math.min(value, learningStart), travelers);
    else {
      past.rect.setAttribute("width", historyWidth);
      booking.paint(1, 1, 0, 0, 0);
    }
    const flowExit = motion ? 1 - ease(value, forecastStart - 420, forecastStart - 175) : Number(next === 1);
    paintPanel(flow, flowExit, motion ? -5 * (1 - flowExit) : 0);
    flowNodes.forEach((node, index) => {
      const enter = motion ? ease(value, learningStart + 40 + index * 75, learningStart + 480 + index * 75) : Number(next > 0);
      paintPanel(node, enter, motion ? 8 * (1 - enter) : 0);
    });

    const labelOut = motion ? 1 - ease(value, testStart - 270, testStart - 80) : Number(next < 3);
    const labelIn = motion ? ease(value, testStart - 125, testStart) : Number(next === 3);
    futureLabel.setAttribute("opacity", labelOut);
    testLabel.setAttribute("opacity", labelIn);
    guide.setAttribute("opacity", ease(value, learningStart + 210, learningStart + 1020));
    future.rect.setAttribute("width", next === 3 ? testWidth : 0);
    const observedWidth = testWidthAt(testTime);
    heldout.rect.setAttribute("width", observedWidth);
    paintPanel(observedKey, motion ? ease(value, testStart + heldoutArrival, testStart + heldoutArrival + 450) : Number(next === 3));
    markers.forEach(({ node, at }) => node.setAttribute("opacity", ease(observedWidth, at - 2, at + 3)));
    const selectedPoint = markers[selectedMonth].at;
    const compare = Number(!trainingExpanded);
    gaps.setAttribute("opacity", compare * ease(observedWidth, selectedPoint - 2, selectedPoint + 3) *
      ease(value, testStart + heldoutArrival, testStart + heldoutArrival + 720));

    const reveal = motion ? ease(value, duration - 790, duration - 50) : Number(value >= duration - 420);
    const ready = reveal >= .97;
    results.style.setProperty("--fc-results-height", reveal + "fr");
    paintPanel(resultBody, reveal, motion ? 11 * (1 - reveal) : 0);
    resultBody.inert = !ready;
    results.toggleAttribute("data-fc-results-ready", ready);
    focus.setAttribute("opacity", compare * ease(observedWidth, selectedPoint - 2, selectedPoint + 3));
    progress.style.setProperty("--fc-progress", value / duration);
    transport?.update(value, duration, frame !== null);
  }

  function updateVisibility() {
    for (const id of models) {
      const visible = modelButtons.get(id).getAttribute("aria-pressed") === "true";
      staged.traces.get(id).setAttribute("visibility", visible ? "visible" : "hidden");
    }
  }

  function setPlayState(playing, label) {
    play.dataset.fcPlaying = String(playing);
    select("play-label").textContent = t(label);
    select("play-icon").setAttribute("d", playing ? "M8 5v14M16 5v14" : "M8 5v14l11-7z");
    transport?.update(elapsed, duration, playing);
  }

  function stopFrame() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    lastTime = null;
  }

  function pause() {
    stopFrame();
    setPlayState(false, "Continua");
  }

  function complete() {
    stopFrame();
    elapsed = duration;
    draw(elapsed);
    setPlayState(false, "Riproduci");
  }

  function tick(time) {
    const increment = lastTime === null ? 0 : time - lastTime;
    lastTime = time;
    elapsed = Math.min(duration, elapsed + increment);
    draw(elapsed);
    if (elapsed < duration) {
      frame = requestAnimationFrame(tick);
    } else {
      complete();
    }
  }

  function start() {
    if (elapsed === duration) {
      elapsed = 0;
      if (trainingExpanded) {
        setTraining(false);
        buildPlot();
      }
    }
    draw(elapsed);
    setPlayState(true, "Pausa");
    frame = requestAnimationFrame(tick);
  }

  function takePlaybackControl() {
    autoPlayed = true;
    resumeInView = false;
  }

  function seek(time) {
    takePlaybackControl();
    stopFrame();
    elapsed = Math.max(0, Math.min(time, duration));
    if (elapsed < storyTimes[3] && trainingExpanded) {
      setTraining(false);
      buildPlot();
    } else draw(elapsed);
    setPlayState(false, elapsed === duration ? "Riproduci" : "Continua");
  }

  play.addEventListener("click", () => {
    takePlaybackControl();
    if (frame !== null) pause();
    else start();
  });
  slider.addEventListener("input", () => {
    autoPlayed = true;
    resumeInView = false;
    selectedMonth = Number(slider.value);
    complete();
    updateFocus();
    updateReadings();
  });
  segmentPicker.addEventListener("change", () => {
    autoPlayed = true;
    resumeInView = false;
    segment = data.segments.find((candidate) => candidate.id === segmentPicker.value);
    complete();
    buildPlot();
    updateScores();
    updateReadings();
  });
  for (const [index, button] of chapterButtons.entries()) {
    button.addEventListener("click", () => {
      const settledEntrance = index === 2 && frame === null && !reducedMotion.matches ? 480 : 0;
      if (transport) transport.jumpTo(storyTimes[index] + settledEntrance);
      else seek(index === 3 ? duration : storyTimes[index + 1] - 1);
    });
  }
  for (const button of modelButtons.values()) {
    button.addEventListener("click", () => {
      autoPlayed = true;
      resumeInView = false;
      const isPressed = button.getAttribute("aria-pressed") === "true";
      button.setAttribute("aria-pressed", String(!isPressed));
      updateVisibility();
      updateFocus();
      draw(elapsed);
    });
    button.disabled = false;
  }
  play.disabled = false;
  trainToggle.addEventListener("click", () => {
    takePlaybackControl();
    if (frame !== null) pause();
    setTraining(!trainingExpanded);
    buildPlot();
  });
  slider.disabled = false;
  segmentPicker.disabled = false;
  story.hidden = false;
  flow.hidden = false;
  reducedMotion.addEventListener("change", () => draw(elapsed));
  select("phase").hidden = true;
  buildPlot();
  updateReadings();
  updateScores();
  transport = window.createProjectTimeline?.({
    root, after: plot, duration,
    isPlaying: () => frame !== null,
    pause: () => { takePlaybackControl(); pause(); },
    play: () => { takePlaybackControl(); start(); },
    seek,
  });
  if (transport) {
    play.hidden = true;
    progress.parentElement.hidden = true;
    transport.update(elapsed, duration, false);
  }
  const resizePlot = new ResizeObserver(buildPlot);
  resizePlot.observe(plot);
  resizePlot.observe(drawer);
  resizePlot.observe(canvas);

  window.observeProjectPlayback?.(plot, () => {
    if (autoPlayed && !resumeInView) return;
    autoPlayed = true;
    resumeInView = false;
    start();
  }, (reason) => {
    if (frame === null) return;
    resumeInView = reason !== "reduced-motion";
    pause();
  }, {startCoverage: .70});
})();
