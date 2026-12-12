(() => {
  "use strict";

  const namespace = "http://www.w3.org/2000/svg";
  const plan = window.InsightfullyScoponeFactoryPlan?.();
  if (!plan) return;
  const {runs, rounds, count, horizon, tested} = plan;
  const lineLength = 5700;
  const searchLength = 5450;
  const winnerLength = 5350;
  const testX = 315;
  const yMain = 57;
  const packX = 510;
  const choices = [
    {label: "Ordine di partenza", detail: "I pezzi A e B si alternano. Il banco si ferma a ogni cambio di tipo."},
    {label: "Prime correzioni", detail: "L’AI prova a riordinare i pezzi per ridurre i cambi."},
    {label: "Sequenza appresa", detail: "Con i pezzi dello stesso tipo vicini, il banco passa più tempo a collaudare."},
  ];
  const svgPaths = {
    plant: "M3 21V10l6 3V9l6 4V3h4l2 18ZM7 17h1m4 0h1m4 0h1",
    twin: "m12 2 9 5v10l-9 5-9-5V7zm-9 5 9 5 9-5m-9 5v10m-5-7 5 3 5-3",
    arrow: "M3 12h17m-5-5 5 5-5 5",
    queue: "M3 14h5v5H3zm6-5h5v10H9zm6-4h5v14h-5z",
    parcel: "m3 7 9-4 9 4v10l-9 4-9-4zm0 0 9 4 9-4m-9 4v10m-4-16 9 4",
    setup: "M5 8h13l-3-3m4 11H6l3 3M5 8a7 7 0 0 0 0 8m14 0a7 7 0 0 0 0-8",
  };
  const bestTrial = runs.length - 1;
  const project = ([x, y, z = 0]) => [108 + x - y * .50, 154 + x * .147 + y * .48 - z];
  const projectPoint = (point) => project(point).map(value => value.toFixed(2)).join(",");
  const clamp = (value) => Math.min(1, Math.max(0, value));
  const mix = (a, b, ratio) => a + (b - a) * ratio;
  const ratio = (value, from, to) => clamp((value - from) / (to - from));
  const eased = (value) => clamp(value) ** 2 * (3 - 2 * clamp(value));

  function node(tag, className, value) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (value !== undefined) element.textContent = value;
    return element;
  }

  function svg(tag, attributes = {}) {
    const element = document.createElementNS(namespace, tag);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    return element;
  }

  function icon(name) {
    const glyph = svg("svg", {viewBox: "0 0 24 24", "aria-hidden": "true", fill: "none", stroke: "currentColor", "stroke-width": "1.7", "stroke-linecap": "round", "stroke-linejoin": "round"});
    glyph.append(svg("path", {d: svgPaths[name]}));
    return glyph;
  }

  function label(name, value, className) {
    const element = node("span", className);
    element.append(icon(name), value);
    return element;
  }

  function polyline(points, className) {
    return svg("polyline", {points: points.map(projectPoint).join(" "), class: className});
  }

  function polygon(points, className) {
    return svg("polygon", {points: points.map(projectPoint).join(" "), class: className});
  }

  function cuboid(host, x, y, z, width, depth, height, style) {
    const right = x + width;
    const front = y + depth;
    const upper = z + height;
    const base = svg("g", {class: style});
    base.append(
      polygon([[x, y, upper], [right, y, upper], [right, front, upper], [x, front, upper]], "sf-top"),
      polygon([[x, front, upper], [right, front, upper], [right, front, z], [x, front, z]], "sf-front"),
      polygon([[right, y, upper], [right, front, upper], [right, front, z], [right, y, z]], "sf-end"),
    );
    host.append(base);
    return base;
  }

  function belt(host, x, end, y) {
    for (let peg = x + 7; peg < end; peg += 42) {
      cuboid(host, peg, y + 9, 0, 5, 6, 12, "sf-steel");
    }
    cuboid(host, x, y - 10, 11, end - x, 20, 7, "sf-belt");
    for (let roller = x + 6; roller < end; roller += 10) {
      host.append(polyline([[roller, y - 8, 18.1], [roller, y + 8, 18.1]], "sf-roller"));
    }
    host.append(polyline([[x, y + 10, 20], [end, y + 10, 20]], "sf-rail"));
  }

  function station(rear, face, x, y, type) {
    const housing = svg("g", {class: `sf-station sf-${type}`});
    cuboid(housing, x - 25, y - 27, 0, 49, 18, 19, "sf-steel");
    cuboid(housing, x - 22, y - 20, 19, 10, 10, 57, "sf-housing");
    cuboid(housing, x + 16, y - 20, 19, 10, 10, 57, "sf-housing");
    rear.append(housing);

    const group = svg("g", {class: `sf-station sf-${type} sf-station-face`});
    const [cx, cy] = project([x + 17, y - 4, 88]);
    const action = svg("g", {class: "sf-tool"});
    cuboid(action, x - 3, y - 5, 38, 6, 7, 29, "sf-steel");
    cuboid(action, x - 7, y - 8, 36, 14, 14, 6, "sf-toolhead");
    const [gx, gy] = project([x + 1, y + 1, 33]);
    group.append(svg("ellipse", {cx: gx, cy: gy + 12, rx: 12, ry: 5, class: "sf-beam"}), action);
    cuboid(group, x - 23, y - 24, 76, 51, 35, 11, "sf-housing");
    cuboid(group, x - 8, y + 1, 69, 19, 8, 7, "sf-console");
    group.append(svg("circle", {cx, cy, r: 3, class: "sf-status-light"}));
    face.append(group);
    return {group, action};
  }

  const productLayers = new WeakMap();

  function createLine(reference) {
    const picture = svg("svg", {viewBox: "0 64 730 273", "aria-hidden": "true", class: reference ? "sf-reference-art" : "sf-line-art"});
    const floor = svg("g", {class: "sf-floor-art"});
    cuboid(floor, -12, -9, -9, 605, 174, 9, "sf-ground");
    for (let row = 10; row < 160; row += 20) {
      floor.append(polyline([[-10, row, .1], [590, row, .1]], "sf-gridline"));
    }
    for (let col = 10; col < 590; col += 29) {
      floor.append(polyline([[col, -9, .1], [col, 164, .1]], "sf-gridline"));
    }
    floor.append(polyline([[0, 107, .3], [227, 107, .3]], "sf-floor-mark"), polyline([[431, 107, .3], [575, 107, .3]], "sf-floor-mark"));
    for (const post of [11, 94, 177, 260, 343, 426, 509, 587]) {
      cuboid(floor, post, -2, 0, 4, 4, 21, "sf-post");
    }
    floor.append(polyline([[11, 0, 18], [591, 0, 18]], "sf-safety"), polyline([[11, 0, 8], [591, 0, 8]], "sf-safety"));
    cuboid(floor, 8, yMain - 17, 0, 39, 38, 8, "sf-pad");
    cuboid(floor, 558, yMain - 16, 0, 26, 91, 8, "sf-pad");
    picture.append(floor);

    const machines = svg("g", {class: "sf-machine-art"});
    const parts = svg("g", {class: "sf-parts sf-parts-main"});
    const faces = svg("g", {class: "sf-station-faces"});
    belt(machines, 25, 571, yMain);
    const assembly = station(machines, faces, 112, yMain, "assembly");
    const testing = station(machines, faces, testX, yMain, "testing");
    const packing = station(machines, faces, packX, yMain, "packing");
    const mainTrace = svg("g", {class: "sf-trace sf-trace-rear"});
    mainTrace.append(polyline([[20, yMain, 24], [583, yMain, 24]], "sf-trace-main"),
      polygon([[205, 43, 18], [305, 43, 18], [305, 72, 18], [205, 72, 18]], "sf-queue-area"));
    const [queueX, queueY] = project([250, yMain + 13, 30]);
    const queueMark = svg("g", {class: "sf-queue-mark", transform: `translate(${queueX.toFixed(2)} ${queueY.toFixed(2)})`});
    queueMark.append(svg("path", {d: "M0-15 9-2H-9ZM0-11v4m0 2v1"}));
    mainTrace.append(queueMark);
    picture.append(machines, mainTrace, parts, faces);

    const outboundParts = svg("g", {class: "sf-parts sf-parts-outbound"});
    picture.append(outboundParts);

    const products = Array.from({length: count}, (_, index) => {
      const part = svg("g", {class: "sf-part", "data-sf-kind": index % 2 ? "b" : "a", visibility: "hidden"});
      cuboid(part, -7, -6, 0, 14, 12, 12, "sf-product");
      part.append(polyline([[-2, 6.1, 1], [-2, 6.1, 12.2], [-2, -6, 12.2]], "sf-seal"));
      part.append(polyline([[1.2, 6.15, 2.4], [4.1, 6.15, 2.4], [4.1, 6.15, 6.9], [1.2, 6.15, 6.9], [1.2, 6.15, 2.4]], "sf-part-a-mark"),
        polyline([[.8, 6.15, 3.2], [4.45, 6.15, 6.45]], "sf-part-b-mark"));
      parts.append(part);
      productLayers.set(part, {main: parts, outbound: outboundParts});
      return part;
    });
    return {picture, assembly, testing, packing, products};
  }

  function queueRank(job, jobs, clock) {
    const isAhead = (other) => other.testStart < job.testStart && other.arrival <= clock;
    const rank = jobs.filter(other => isAhead(other) && other.testStart > clock).length;
    const lastDeparture = jobs.findLast(other => isAhead(other) && other.testStart <= clock && other.testStart > clock - .27);
    return lastDeparture ? rank + 1 - eased((clock - lastDeparture.testStart) / .27) : rank;
  }

  function location(job, run, clock) {
    if (clock < job.release) return null;
    if (clock < job.release + .36) return [mix(27, 112, ratio(clock, job.release, job.release + .36)), yMain, 19];
    if (clock < job.release + .98) return [112, yMain, 19];
    if (clock < job.arrival) {
      const next = testX - 18 * (queueRank(job, run.jobs, job.arrival) + 1);
      const target = job.testStart > job.arrival ? next : testX;
      const x = mix(112, target, ratio(clock, job.release + .98, job.arrival));
      return [x, yMain, 19];
    }
    if (clock < job.testStart) {
      const rank = queueRank(job, run.jobs, clock);
      return [testX - 18 * (rank + 1), yMain, 19];
    }
    if (clock < job.testEnd) {
      const arrival = job.testStart > job.arrival ? eased((clock - job.testStart) / .20) : 1;
      return [mix(testX - 18, testX, arrival), yMain, 19];
    }
    if (clock < job.packArrival) {
      const outgoing = ratio(clock, job.testEnd, job.packArrival);
      const target = job.packStart > job.packArrival ? packX - 22 : packX;
      const x = mix(testX, target, outgoing);
      return [x, yMain, 19];
    }
    if (clock < job.packStart) return [packX - 22, yMain, 19];
    if (clock < job.packEnd) return [mix(packX - 22, packX, job.packStart > job.packArrival ? eased((clock - job.packStart) / .17) : 1), yMain, 19];
    const outlet = ratio(clock, job.packEnd, job.delivered);
    const dest = [560 + (job.deliveryIndex % 2) * 18, yMain + Math.floor(job.deliveryIndex / 2) * 17, 8];
    return [mix(packX, dest[0], outlet), mix(yMain, dest[1], eased(outlet)), mix(19, dest[2], outlet)];
  }

  function setText(element, value) {
    if (element.textContent !== value) element.textContent = value;
  }

  function runStation(station, active, clock) {
    station.group.toggleAttribute("data-sf-working", active);
    const stroke = active ? 9 * (1 - Math.cos(clock * 10)) / 2 : 0;
    station.action.setAttribute("transform", `translate(0 ${stroke.toFixed(2)})`);
  }

  function moveProduct(element, coordinates, kind) {
    element.setAttribute("visibility", coordinates ? "visible" : "hidden");
    if (!coordinates) return;
    const [worldX] = coordinates;
    if (kind && element.getAttribute("data-sf-kind") !== kind) element.setAttribute("data-sf-kind", kind);
    const layers = productLayers.get(element);
    const layer = worldX > packX + 1 ? layers.outbound : layers.main;
    if (element.parentNode !== layer) layer.append(element);
    const [x, y] = project(coordinates);
    const [originX, originY] = project([0, 0, 0]);
    element.setAttribute("transform", `translate(${(x - originX).toFixed(2)} ${(y - originY).toFixed(2)})`);
  }

  function makeTimeline() {
    let start = 0;
    const beats = [];
    const append = (kind, position, length, round) => {
      beats.push({kind, position, start, length, round});
      start += length;
    };
    append("line", -1, 2350);
    let roundIndex = 0;
    for (const [position, run] of runs.entries()) {
      if (position > 0) {
        while (roundIndex < rounds.length) {
          const round = rounds[roundIndex++];
          append("search", position - 1, searchLength, round);
          if (round.winner.sequence === run.sequence) break;
        }
      }
      append("line", position, lineLength);
    }
    append("winner", bestTrial, winnerLength);
    return {beats, duration: start};
  }

  const {beats, duration} = makeTimeline();
  const locale = window.InsightfullyI18n?.locale;
  const seconds = new Intl.NumberFormat(locale, {maximumFractionDigits: 2});
  const percent = new Intl.NumberFormat(locale, {style: "percent", maximumFractionDigits: 1});

  function sequenceChips(sequence, className) {
    const list = node("ol", className);
    for (const kind of sequence) {
      const chip = node("li", "sf-opt-piece", kind.toUpperCase());
      chip.dataset.sfKind = kind;
      list.append(chip);
    }
    return list;
  }

  function searchPanel(t) {
    const section = node("section", "sf-optimization");
    const header = node("header", "sf-opt-header");
    const index = node("span", "sf-opt-kicker");
    header.append(index, node("h5", "", t("L’AI confronta le sequenze")),
      node("p", "", t("Stesse macchine e stessi {seconds} secondi simulati. Conta quanti pezzi sono pronti.", {seconds: horizon})));
    header.append(label("setup", t("Tempo perso nei cambi"), "sf-opt-legend"));
    const options = node("div", "sf-opt-options");
    const feedback = node("div", "sf-opt-feedback");
    const rule = node("span", "sf-opt-rule");
    const follow = node("strong", "", t("Usa la sequenza migliore per la prova successiva"));
    feedback.append(icon("setup"), rule, follow);
    section.append(header, options, feedback);
    let activeRound;
    let rows = [];

    function render(round, age, reduced) {
      if (round !== activeRound) {
        activeRound = round;
        setText(index, t("Ricerca {number}", {number: round.iteration}));
        rows = [round.incumbent, ...round.candidates].map((run, position) => {
          const card = node("article", "sf-opt-option");
          const head = node("div", "sf-opt-row-head");
          const title = position ? `${t("Sequenza candidata")} ${position}` : t("Sequenza di partenza");
          const score = node("strong", "sf-opt-score");
          score.title = t("Pezzi pronti in {seconds} s", {seconds: horizon});
          head.append(node("span", "", title), score);
          const meta = node("div", "sf-opt-row-foot");
          const verdict = node("span", "sf-opt-verdict");
          const setupLabel = node("span", "sf-opt-setup");
          setupLabel.title = t("Tempo perso nei cambi");
          const setup = node("span");
          setupLabel.append(icon("setup"), setup);
          meta.append(verdict, setupLabel);
          const order = sequenceChips(run.sequence, "sf-opt-sequence");
          card.append(head, order, meta);
          return {card, run, score, verdict, setup, chips: [...order.children]};
        });
        options.replaceChildren(...rows.map(({card}) => card));
      }
      const decided = reduced || age >= 3550;
      follow.hidden = !decided;
      const sameOutput = decided && round.incumbent.output === round.winner.output;
      setText(rule, decided ? (sameOutput ? t("Stessi pezzi pronti, meno tempo fermo al banco") :
        `${round.incumbent.output}/${count} → ${round.winner.output}/${count}`) : t("Confronto delle sequenze"));
      section.toggleAttribute("data-sf-decided", decided);
      for (const [position, {card, run, score, verdict, setup, chips}] of rows.entries()) {
        const starts = 280 + (position - 1) * 920;
        const progress = decided || position === 0 ? 1 : ratio(age, starts, starts + 820);
        const measured = progress === 1;
        const state = position === 0 ? "reference" : decided ? (run.sequence === round.winner.sequence ? "retained" : "discarded") :
          measured ? "measured" : age >= starts ? "running" : "pending";
        if (card.dataset.sfOptState !== state) card.dataset.sfOptState = state;
        if (state === "running") {
          const completed = run.deliveredAt.filter((time) => time <= horizon * progress).length;
          setText(score, `${completed}/${count}`);
        } else setText(score, measured ? `${run.output}/${count}` : "—");
        card.style.setProperty("--sf-opt-progress", String(progress));
        chips.forEach((chip, piece) => chip.toggleAttribute("data-sf-opt-done", run.deliveredAt[piece] <= horizon * progress));
        setText(setup, measured ? `${seconds.format(run.visibleSetupSeconds)} s` : "");
        setup.parentElement.hidden = !measured;
        setText(verdict, state === "retained" ? t("Sequenza tenuta") : state === "discarded" ? t("Sequenza scartata") :
          state === "running" ? t("Confronto delle sequenze") : "");
      }
    }
    return {section, render};
  }

  function winnerPanel(t) {
    const section = node("section", "sf-win");
    const inner = node("div", "sf-win-content");
    const base = runs[0];
    const best = runs[bestTrial];
    const saving = (base.completionTime - best.completionTime) / base.completionTime;
    const kicker = node("div", "sf-win-kicker");
    kicker.append(node("span", "", t("Strategia vincente")), node("span", "", t("{count} strategie valutate", {count: tested})));
    const headline = node("h5", "", t("Raggruppa i pezzi per tipo"));
    const output = node("div", "sf-win-output");
    output.append(node("strong", "", `${base.output} → ${best.output}`), node("span", "", t("Pezzi pronti in {seconds} s", {seconds: horizon})));
    const time = node("div", "sf-win-time");
    time.setAttribute("role", "group");
    time.setAttribute("aria-label", t("Tempo per completare tutti i pezzi"));
    time.append(node("strong", "sf-win-pct", percent.format(-saving)), node("b", "", t("Meno tempo per completare il lotto")),
      node("span", "", t("{before} s → {after} s", {before: seconds.format(base.completionTime), after: seconds.format(best.completionTime)})),
      node("span", "", t("Tempo simulato")));
    inner.append(kicker, headline, sequenceChips(best.sequence, "sf-win-sequence"), time, output);
    section.append(inner);
    return section;
  }

  window.InsightfullyScoponeFactory = (host, t) => {
    const scene = node("section", "sf-factory");
    scene.setAttribute("aria-label", t("Gemello digitale"));
    const header = node("header", "sf-header");
    const heading = node("div", "sf-heading");
    const headline = node("h4", "sf-headline", t("Più pezzi con la stessa linea"));
    heading.append(headline, node("p", "sf-subtitle", t("Stessa linea e stesso lotto. L’AI simula sequenze diverse per completare più pezzi.")));
    const qualifier = node("p", "sf-qualifier", t("{count} pezzi · {seconds} s simulati per prova", {count, seconds: horizon}));
    header.append(heading, qualifier);

    const space = node("div", "sf-space");
    const source = node("div", "sf-source");
    const sourceLabel = label("plant", t("Linea di partenza"), "sf-source-label");
    const preview = createLine(true);
    preview.products.slice(0, 4).forEach((part, index) => moveProduct(part, [112 + index * 110, yMain, 19], runs[0].jobs[index].kind));
    source.append(sourceLabel, preview.picture);
    const transfer = node("div", "sf-transfer");
    transfer.append(icon("arrow"));
    const dashboard = node("div", "sf-dashboard");
    const twinHeader = node("div", "sf-twin-head");
    const clock = node("span", "sf-clock");
    const clockFace = node("strong");
    clock.append(node("span", "", t("Tempo simulato")), clockFace);
    const current = node("div", "sf-current");
    const currentLabel = node("strong", "sf-current-title");
    const currentDetail = node("p", "sf-current-detail");
    current.append(currentLabel, currentDetail);
    twinHeader.append(label("twin", t("Gemello digitale"), "sf-twin-label"), clock);
    const line = createLine(false);
    const canvas = node("div", "sf-canvas");
    canvas.append(line.picture);
    const sequence = node("div", "sf-sequence");
    const sequenceHead = node("div", "sf-sequence-head");
    const orderCaption = node("strong", "", t("Ordine di ingresso"));
    const searchProgress = node("span", "sf-search-progress");
    sequenceHead.append(orderCaption, searchProgress);
    const order = node("ol", "sf-order");
    order.setAttribute("aria-label", t("Ordine di ingresso"));
    const chips = Array.from({length: count}, () => {
      const chip = node("li", "sf-order-chip");
      order.append(chip);
      return chip;
    });
    const sequenceKey = node("div", "sf-sequence-key");
    sequenceKey.append(node("span", "sf-kind-key sf-kind-key-a", t("Tipo A")), node("span", "sf-kind-key sf-kind-key-b", t("Tipo B")),
      node("span", "sf-setup-key", t("Cambio impostazione")));
    sequence.append(sequenceHead, order, sequenceKey);
    const setupNotice = node("span", "sf-setup-notice", t("Cambio impostazione"));
    canvas.append(setupNotice);
    const stations = node("ul", "sf-stations");
    for (const [kind, title] of [["assembly", "Assemblaggio"], ["testing", "Collaudo"], ["packing", "Imballaggio"]]) {
      stations.append(node("li", `sf-key-${kind}`, t(title)));
    }
    dashboard.append(twinHeader, current, sequence, canvas, stations);
    const stats = node("div", "sf-stats");
    const output = node("strong");
    const waiting = node("strong");
    const setupTime = node("strong");
    for (const [name, title, value] of [["parcel", "Pezzi pronti", output], ["queue", "In attesa di collaudo", waiting], ["setup", "Tempo perso nei cambi", setupTime]]) {
      const stat = node("div", "sf-stat");
      stat.append(label(name, t(title), "sf-stat-name"), value);
      stats.append(stat);
    }
    const readout = node("span", "sl-sr");
    readout.setAttribute("role", "status");
    const trials = node("div", "sf-trials");
    trials.setAttribute("role", "group");
    trials.setAttribute("aria-label", t("Risultati della simulazione"));
    const cards = choices.map((choice, index) => {
      const button = node("button", "sf-trial");
      button.type = "button";
      const caption = node("span", "sf-trial-name");
      caption.append(node("b", "", t("Prova {number}", {number: index + 1})), node("span", "", t(choice.label)));
      const countBadge = node("span", "sf-trial-result");
      countBadge.title = t("Pezzi pronti");
      countBadge.append(icon("parcel"));
      const value = node("strong");
      countBadge.append(value);
      const setupBadge = node("span", "sf-trial-result sf-trial-queue");
      setupBadge.title = t("Tempo perso nei cambi");
      setupBadge.append(icon("setup"));
      const setup = node("strong");
      setupBadge.append(setup);
      const results = node("span", "sf-trial-results");
      results.append(countBadge, setupBadge);
      button.append(caption, results);
      trials.append(button);
      return {button, value, setup};
    });
    const meter = node("div", "sf-meter");
    meter.setAttribute("aria-hidden", "true");
    meter.append(node("i"));
    const sidebar = node("div", "sf-sidebar");
    sidebar.append(source, transfer, stats);
    space.append(sidebar, dashboard);

    const comparison = node("section", "sf-comparison");
    const comparisonHead = node("div", "sf-comparison-head");
    const comparisonLabel = node("h5", "", t("Confronto con la linea di partenza"));
    comparisonHead.append(comparisonLabel, node("span", "", t("Stesse macchine, stesso tempo simulato")));
    const comparisonStats = node("div", "sf-comparison-stats");
    const comparisonOutput = node("strong");
    const comparisonSetup = node("strong");
    for (const [glyph, caption, element] of [["parcel", "Pezzi pronti", comparisonOutput], ["setup", "Tempo perso nei cambi", comparisonSetup]]) {
      const card = node("div", "sf-comparison-stat");
      card.append(icon(glyph), node("span", "", t(caption)), element);
      comparisonStats.append(card);
    }
    comparison.append(comparisonHead, comparisonStats);
    const factoryView = node("div", "sf-factory-view");
    factoryView.append(space, meter, comparison);
    const training = searchPanel(t);
    const winner = winnerPanel(t);
    const reviewHeading = node("p", "sf-review-heading", t("Rivedi una prova"));
    scene.append(header, factoryView, training.section, winner, reviewHeading, trials, readout);
    host.replaceChildren(scene);

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let selected = null;
    let elapsed = 0;
    let last = -2;

    function paintTrials(position, completedThrough, reviewing) {
      cards.forEach(({button, value, setup}, index) => {
        const evaluated = index <= completedThrough;
        button.disabled = !reviewing;
        button.setAttribute("aria-pressed", String(index === position));
        button.toggleAttribute("data-sf-current", index === position);
        button.toggleAttribute("data-sf-improved", evaluated && index === bestTrial && index > 0);
        setText(value, evaluated ? `${runs[index].output}/${count}` : "—");
        setText(setup, evaluated ? `${seconds.format(runs[index].visibleSetupSeconds)} s` : "—");
      });
    }

    function render(ms) {
      elapsed = Math.min(duration, Math.max(0, ms));
      const complete = elapsed === duration;
      const beat = beats.findLast(({start}) => elapsed >= start);
      const reviewing = beat.kind === "winner";
      if (!reviewing) selected = null;
      const showSearch = beat.kind === "search";
      const showWinner = reviewing && selected === null;
      const position = selected ?? beat.position;
      const run = runs[position];
      const age = elapsed - beat.start;
      scene.toggleAttribute("data-sf-complete", complete);
      scene.toggleAttribute("data-sf-search", showSearch);
      scene.toggleAttribute("data-sf-win", showWinner);
      factoryView.hidden = showSearch || showWinner;
      training.section.hidden = !showSearch;
      winner.hidden = !showWinner;
      reviewHeading.hidden = !reviewing;
      if (showSearch || showWinner) {
        scene.dataset.sfPhase = beat.kind;
        scene.removeAttribute("data-sf-setup");
        scene.removeAttribute("data-sf-queued");
        if (showSearch) training.render(beat.round, age, reduced.matches);
        paintTrials(position, position, reviewing);
        return;
      }
      const clock = reviewing || (reduced.matches && run) ? horizon : horizon * ratio(age, 150, lineLength - 1250);
      const settled = clock === horizon;
      const active = position >= 0;
      const wait = run?.jobs.filter(job => job.arrival <= clock && clock < job.testStart).length ?? 0;
      const done = run?.jobs.filter(job => job.delivered <= clock).length ?? 0;
      const setup = run?.jobs.find(job => job.setupChanged && clock >= job.setupStart && clock < job.setupEnd);
      const lost = run?.jobs.reduce((sum, job) => {
        return job.setupChanged ? sum + Math.max(0, Math.min(clock, job.setupEnd) - job.setupStart) : sum;
      }, 0) ?? 0;
      const tracing = reduced.matches || active ? 1 : eased(age / beat.length);
      scene.dataset.sfPhase = active ? String(position + 1) : "trace";
      scene.toggleAttribute("data-sf-queued", wait >= 3);
      scene.toggleAttribute("data-sf-setup", Boolean(setup));
      line.testing.group.toggleAttribute("data-sf-setup", Boolean(setup));
      scene.style.setProperty("--sf-tracing", String(tracing));
      scene.style.setProperty("--sf-meter", String(clock / horizon));
      if (position !== last) {
        last = position;
        setText(currentLabel, active ? t("Prova {number}", {number: position + 1}) + " · " + t(choices[position].label) : t("Linea di partenza"));
        setText(currentDetail, active ? t(choices[position].detail) : t("Ogni volta che cambia il tipo di pezzo, il banco deve cambiare impostazione."));
      }
      setText(clockFace, `00:${String(Math.floor(clock)).padStart(2, "0")}`);
      setText(output, active ? `${done}/${count}` : "—");
      setText(waiting, active ? String(wait) : "—");
      setText(setupTime, active ? `${seconds.format(lost)} s` : "—");
      const evaluated = reviewing ? tested : run?.evaluated;
      setText(searchProgress, evaluated > 1 ? t("{count} strategie valutate", {count: evaluated}) : "");
      for (const [index, job] of (run ?? runs[0]).jobs.entries()) {
        const chip = chips[index];
        const kind = job.kind;
        if (chip.dataset.sfKind !== kind) chip.dataset.sfKind = kind;
        chip.toggleAttribute("data-sf-switch", job.setupChanged);
        chip.toggleAttribute("data-sf-done", clock >= job.delivered);
        chip.toggleAttribute("data-sf-changing", setup === job);
        setText(chip, kind.toUpperCase());
      }
      const baselineReady = position > 0 || (position === 0 && settled);
      const trialReady = active && settled;
      const baseline = runs[0];
      const preferred = reviewing && position === bestTrial && position > 0;
      setText(comparisonLabel, preferred ? t("Migliore sequenza") : t("Confronto con la linea di partenza"));
      comparison.toggleAttribute("data-sf-preferred", preferred);
      const beforeAfter = (key, format = String) => baselineReady ? `${format(baseline[key])} → ${trialReady ? format(run[key]) : "—"}` : "—";
      setText(comparisonOutput, beforeAfter("output"));
      setText(comparisonSetup, beforeAfter("visibleSetupSeconds", (value) => `${seconds.format(value)} s`));
      line.products.forEach((element, index) => {
        const job = run?.jobs[index];
        const coordinates = job && location(job, run, clock);
        moveProduct(element, coordinates, job?.kind);
        if (!coordinates) return;
        element.toggleAttribute("data-sf-packed", clock >= job.packEnd);
      });
      const interval = (from, to, matches = () => true) => !reduced.matches && Boolean(run?.jobs.some(job => matches(job) && from(job) <= clock && clock < to(job)));
      runStation(line.assembly, interval(job => job.release + .36, job => job.release + .98), clock);
      runStation(line.testing, interval(job => job.testStart, job => job.testEnd), clock);
      runStation(line.packing, interval(job => job.packStart, job => job.packEnd), clock);
      paintTrials(position, reviewing ? bestTrial : position - Number(!settled), reviewing);
    }

    cards.forEach(({button}, position) => {
      button.addEventListener("click", () => {
        if (elapsed < beats.at(-1).start) return;
        selected = selected === position ? null : position;
        render(elapsed);
        setText(readout, selected === null ? t("Strategia vincente") : `${t(choices[position].label)}. ${t("Pezzi pronti")} ${runs[position].output}/${count}. ${t("Tempo perso nei cambi")} ${seconds.format(runs[position].visibleSetupSeconds)} s.`);
      });
    });
    render(0);
    return {render, duration, opening: 0};
  };
})();
