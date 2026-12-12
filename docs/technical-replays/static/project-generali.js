(() => {
  "use strict";

  const root = document.querySelector("[data-gr]");
  if (!root) return;

  const get = (name) => root.querySelector("[data-gr-" + name + "]");
  const all = (name) => Array.from(root.querySelectorAll("[data-gr-" + name + "]"));
  const put = (element, value) => {
    if (element && element.textContent !== value) element.textContent = value;
  };
  const write = (name, value) => put(get(name), value);
  const writeAll = (name, value) => all(name).forEach(element => put(element, value));
  const assets = JSON.parse(get("assets").content.textContent);
  const days = JSON.parse(get("days").content.textContent);
  const t = window.InsightfullyI18n?.text ?? ((key, args = {}) => key.replace(/\{(\w+)\}/g, (_, field) => args[field]));
  const locale = window.InsightfullyI18n?.locale ?? "it-IT";
  const currency = new Intl.NumberFormat(locale, { style: "currency", currency: "EUR", maximumFractionDigits: 2 });
  const signedCurrency = new Intl.NumberFormat(locale, { style: "currency", currency: "EUR", signDisplay: "exceptZero" });
  const formatGain = (cents) => signedCurrency.format(cents / 100).replace("-", "−");
  const signedPercent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2, signDisplay: "exceptZero" });
  const date = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" });
  const dateLabels = days.map(day => date.format(new Date(day + "T00:00:00Z")));
  const starting = assets.reduce((sum, asset) => sum + asset.quantity * asset.prices[0], 0);
  const closing = assets.reduce((sum, asset) => sum + asset.quantity * asset.prices.at(-1), 0);
  const breaks = [0, 6500, 11100, 17800, 30600, 37100];
  const pricesPhase = 1;
  const sourcesPhase = 2;
  const draftPhase = 3;
  const emailPhase = 4;
  const manualEnd = .375;
  const aiStart = .4125;
  const transferTiming = {
    amount: [.465, .585],
    company: [.645, .77],
    sector: [.80, .914],
  };
  const draftReady = .958;
  const approvalCue = {review: .24, approach: .36, hover: .55, press: .60, send: .64, received: .68, settled: .76};
  const scenes = ["investor", "prices", "sources", "draft", "email"];
  const storyBeats = [
    [[0, "account"], [.12, "prices"], [.58, "weekly"], [.76, "question"]],
    [[0, "read"], [.22, "calculate"], [.63, "total"]],
    [[0, "sources"], [.27, "company"], [.58, "sector"], [.79, "gathered"]],
    [[0, "search"], [aiStart, "drafting"], [transferTiming.amount[0], "amount-in-flight"],
      [transferTiming.amount[1], "facts"], [transferTiming.company[0], "company-in-flight"],
      [transferTiming.company[1], "company-added"], [transferTiming.sector[0], "sector-in-flight"],
      [transferTiming.sector[1], "factors"], [draftReady, "ready"]],
    [[0, "drafting"], [approvalCue.review, "review"], [approvalCue.press, "confirm"],
      [approvalCue.send, "delivery"], [approvalCue.received, "received"]],
  ];
  const duration = breaks.at(-1);
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const sections = all("pane");
  const steps = all("step");
  const stocks = all("stock");
  const sources = all("source");
  const play = get("play");
  const approve = get("approve");
  const openReport = get("open-report");
  const report = get("report-card");
  const reportSlots = new Map(all("report-slot").map(slot => [slot.dataset.grReportSlot, slot]));
  const draftPane = sections[draftPhase];
  const emailPane = sections[emailPhase];
  const expansionEnd = .24;
  let paperLayout;
  const evidenceBundle = get("evidence-bundle");
  const evidenceSlots = new Map(all("evidence-slot").map(slot => [slot.dataset.grEvidenceSlot, slot]));
  const transferLayer = get("transfer-layer");
  const evidenceCopy = new Map(all("ai-copy").map(copy => [Number(copy.dataset.grAiCopy), copy]));
  const phraseTargets = new Map(all("ai-phrase").map(clause => [clause.dataset.grAiPhrase, clause]));
  const origins = new Map(Object.keys(transferTiming).map(kind => [kind, get("thread-" + kind)]));
  const flightChips = all("flight").map(chip => ({
    chip,
    kind: chip.dataset.grFlight,
    label: chip.querySelector("[data-gr-flight-text]"),
  }));
  const flightGeometry = new Map();
  let transport;
  let confirmation;
  const contributions = assets.map(({quantity, prices}) => quantity * (prices.at(-1) - prices[0]));
  const manualLetter = t("Buongiorno, ecco il riepilogo della settimana.");
  const manualLabel = root.querySelector(".gr-compare-manual-mail > strong").textContent;
  const storyManualValue = get("manual-value");
  const storyManualSheet = get("manual-sheet");
  const storyManualHoldings = get("manual-holdings");
  const storyManualMarket = get("manual-market");
  const manualCursor = get("manual-cursor");
  const manualDesk = manualCursor.closest(".gr-compare-before");
  const manualSentence = get("manual-sentence");
  const manualStops = [
    {target: root.querySelector('[data-gr-manual-window="portfolio"]'), depart: 0, arrive: 0},
    {target: root.querySelector('[data-gr-manual-window="market"]'), depart: .065, arrive: .135},
    {target: root.querySelector('[data-gr-manual-window="news"]'), depart: .175, arrive: .245},
    {target: root.querySelector('[data-gr-manual-window="sheet"]'), depart: .285, arrive: .355},
    {target: manualSentence, depart: .515, arrive: .605},
  ];
  const pressAt = .63, releaseAt = .715, typeAt = .75;
  let manualPoints;
  const manualHoldings = assets.map(asset => asset.quantity).join(" · ");
  const compareRows = all("compare-row");
  const compareContributions = all("compare-contribution");
  const stageLabels = [
    [t("Il cliente"), t("Il tuo portafoglio"), t("Il report del venerdì")],
    [t("Chiusure"), t("Lettura delle chiusure"), t("Variazione calcolata")],
    [t("Fonti"), t("Consultazione delle fonti"), t("Fonti raccolte")],
    [t("Bozza AI"), t("Sintesi in corso"), t("Bozza con riferimenti")],
    [steps[emailPhase].querySelector("strong").textContent, t("Report pronto"), t("Il report è arrivato al cliente.")],
  ];
  const sourceBeats = [0, 1800, 3900];
  const sourcesDuration = breaks[sourcesPhase + 1] - breaks[sourcesPhase];
  const revealStarts = [[0, 0, 0], [0, 0, 0], sourceBeats.map(at => .04 + at / sourcesDuration),
    [.22, .58, .86], [.05, .22, .38]];
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const tween = (x, start, end) => clamp((x - start) / (end - start));
  const ease = (x) => x * x * (3 - 2 * x);

  const evidence = [
    {
      companyExcerpt: "Annunciati due nuovi impianti eolici.",
      sectorExcerpt: "Il comparto eolico recupera.",
      company: "Il piano dimostrativo annuncia due nuovi impianti eolici. La nota descrive tempi e investimenti previsti.",
      sector: "La rassegna immaginaria segnala un recupero del comparto eolico nella stessa settimana.",
      reading: "L’annuncio sui nuovi impianti e il recupero del comparto sono possibili fattori del rialzo. Le fonti documentano gli eventi, ma non il loro peso sul prezzo.",
    },
    {
      companyExcerpt: "Più promozioni, margini compressi.",
      sectorExcerpt: "Il commercio al dettaglio rallenta.",
      company: "L’aggiornamento simulato indica margini sotto pressione per promozioni più frequenti.",
      sector: "La rassegna fittizia descrive una settimana fiacca per il commercio al dettaglio.",
      reading: "La pressione sui margini e la debolezza del comparto sono compatibili con il calo. Il contributo di ciascun fattore resta incerto.",
    },
    {
      companyExcerpt: "Accordo di licenza per software industriale.",
      sectorExcerpt: "Il settore della tecnologia industriale recupera.",
      company: "Il comunicato inventato annuncia un accordo di licenza per software industriale.",
      sector: "La rassegna simulata descrive un recupero delle aziende di tecnologia industriale.",
      reading: "L’accordo di licenza e il recupero del settore potrebbero aver contribuito al rialzo. La contemporaneità non dimostra un rapporto di causa.",
    },
  ];

  let stock = 1;
  let source = 0;
  const reviewTime = breaks[emailPhase] + (duration - breaks[emailPhase]) * approvalCue.approach;
  let elapsed = motion.matches || !window.observeProjectPlayback ? reviewTime : 0;
  let step = elapsed ? emailPhase : 0;
  let from = null;
  let frame = null;
  let visited = false;
  let viewportPaused = false;
  let chartMotion;
  let lastValue = -1;

  function svg(name, attributes, caption) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (caption !== undefined) node.textContent = caption;
    return node;
  }

  function setStoryValue(name, value) {
    root.style.setProperty("--gr-" + name, value.toFixed(3));
  }

  function storySpark(mount) {
    const index = Number(mount.dataset.grStorySpark);
    const change = root.querySelector('[data-gr-story-change="' + index + '"]');
    const prices = assets[index].prices;
    const min = Math.min(...prices) - 25;
    const range = Math.max(...prices) + 25 - min;
    const points = prices.map((price, i) => [5 + 110 * i / (prices.length - 1), 29 - 22 * (price - min) / range]);
    const graph = svg("svg", { viewBox: "0 0 120 34", class: "gr-story-spark-svg", "aria-hidden": "true", focusable: "false" });
    graph.append(svg("path", { class: "gr-story-spark-guide", d: "M5 " + points[0][1] + "H115",
      stroke: "currentColor", opacity: ".23" }));
    const trace = svg("path", { class: "gr-story-spark-line", fill: "none", stroke: "currentColor",
      "stroke-width": 2.4, "stroke-linecap": "round", "stroke-linejoin": "round" });
    const dot = svg("circle", { class: "gr-story-spark-dot", r: 2.6, fill: "currentColor" });
    graph.append(trace, dot);
    mount.replaceChildren(graph);
    return {mount, change, trace, dot, points, prices};
  }

  const storySparks = all("story-spark").map(storySpark);

  function renderStorySparks(fraction) {
    const position = fraction * (days.length - 1);
    const i = Math.min(days.length - 2, Math.floor(position));
    const weight = position - i;
    for (const {mount, change, trace, dot, points, prices} of storySparks) {
      const [x0, y0] = points[i];
      const [x1, y1] = points[i + 1];
      const x = (x0 + (x1 - x0) * weight).toFixed(2);
      const y = (y0 + (y1 - y0) * weight).toFixed(2);
      const d = points.slice(0, i + 1).map(([px, py], pos) => (pos ? "L" : "M") + px + " " + py).join(" ");
      trace.setAttribute("d", d + " L" + x + " " + y);
      dot.setAttribute("cx", x);
      dot.setAttribute("cy", y);
      const current = prices[i] + (prices[i + 1] - prices[i]) * weight;
      const delta = (current - prices[0]) / prices[0];
      mount.dataset.negative = String(delta < 0);
      if (change) change.dataset.negative = mount.dataset.negative;
      put(change, signedPercent.format(delta));
    }
  }

  function textBounds(element) {
    if (document.createRange) {
      const text = document.createRange();
      text.selectNodeContents(element);
      const bounds = text.getBoundingClientRect();
      if (bounds.width && bounds.height) return bounds;
    }
    return element.getBoundingClientRect();
  }

  function measureFlight(kind, origin) {
    if (!origin || !transferLayer) return null;
    const target = kind === "amount" ?
      compareContributions.find(cell => Number(cell.dataset.grCompareContribution) === stock) :
      phraseTargets.get(kind)?.querySelector("[data-gr-clause-text]");
    if (!target) return null;
    const layer = transferLayer.getBoundingClientRect();
    const from = textBounds(origin);
    const to = textBounds(target);
    if (!layer.width || !layer.height || !from.width || !from.height || !to.width || !to.height) return null;
    const scaleX = (transferLayer.clientWidth || layer.width) / layer.width;
    const scaleY = (transferLayer.clientHeight || layer.height) / layer.height;
    const center = bounds => [
      (bounds.left + bounds.width / 2 - layer.left) * scaleX,
      (bounds.top + bounds.height / 2 - layer.top) * scaleY,
    ];
    const start = center(from);
    const end = center(to);
    const movement = [end[0] - start[0], end[1] - start[1]];
    const arc = Math.min(18, Math.hypot(...movement) * .11);
    const towardCenter = (start[0] + end[0]) / 2 < transferLayer.clientWidth / 2 ? 1 : -1;
    const bend = Math.abs(movement[1]) >= Math.abs(movement[0]) ? [arc * towardCenter, 0] : [0, -arc];
    return {start, movement, bend};
  }

  function renderTransfers(local) {
    let active = "none";
    for (const {kind, chip, label} of flightChips) {
      const [launch, landing] = transferTiming[kind];
      const origin = origins.get(kind);
      let geometry;
      if (!motion.matches && local >= launch && local < landing && origin) {
        geometry = flightGeometry.get(kind) ?? measureFlight(kind, origin);
        if (geometry) flightGeometry.set(kind, geometry);
      }
      const visible = Boolean(geometry);
      if (chip.hidden !== !visible) chip.hidden = !visible;
      origin?.toggleAttribute("data-gr-in-flight", visible);
      if (!geometry) continue;

      active = kind;
      put(label, origin.textContent.trim());
      if (kind === "amount") chip.dataset.negative = origin.dataset.negative;
      const progress = ease(tween(local, launch, landing));
      const arc = Math.sin(progress * Math.PI);
      const {start, movement, bend} = geometry;
      const x = start[0] + movement[0] * progress + bend[0] * arc;
      const y = start[1] + movement[1] * progress + bend[1] * arc;
      chip.style.setProperty("--gr-flight-x", x.toFixed(2) + "px");
      chip.style.setProperty("--gr-flight-y", y.toFixed(2) + "px");
    }
    if (root.dataset.grActiveTransfer !== active) root.dataset.grActiveTransfer = active;
  }

  function drawManualCursor(progress) {
    if (motion.matches) return;
    if (!manualPoints) {
      const bounds = manualDesk.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const scaleX = manualDesk.offsetWidth / bounds.width;
      const scaleY = manualDesk.offsetHeight / bounds.height;
      manualPoints = manualStops.map(({target}) => {
        const box = target.getBoundingClientRect();
        const x = (box.left - bounds.left) * scaleX - manualDesk.clientLeft;
        const y = (box.top - bounds.top) * scaleY - manualDesk.clientTop;
        return target === manualSentence ? [x + 2, y + 7] :
          [x + box.width * scaleX * .54, y + box.height * scaleY * .54];
      });
    }
    let [x, y] = manualPoints[0];
    for (let i = 1; i < manualStops.length; i++) {
      const {depart, arrive} = manualStops[i];
      if (progress <= depart) break;
      const mix = ease(tween(progress, depart, arrive));
      x += (manualPoints[i][0] - x) * mix;
      y += (manualPoints[i][1] - y) * mix;
    }
    const click = tween(progress, pressAt, releaseAt);
    const squeeze = ease(tween(click, 0, .28)) * (1 - ease(tween(click, .28, .82)));
    manualCursor.style.transform = "translate(" + x.toFixed(2) + "px," + y.toFixed(2) + "px)";
    manualCursor.style.setProperty("--gr-pointer-scale", (1 - .22 * squeeze).toFixed(3));
    manualCursor.style.setProperty("--gr-click-scale", (.35 + .85 * ease(click)).toFixed(3));
    manualCursor.style.setProperty("--gr-click-opacity", (tween(click, 0, .13) * (1 - tween(click, .44, 1))).toFixed(3));
    manualCursor.style.setProperty("--gr-pointer-opacity", (1 - ease(tween(progress, releaseAt, typeAt))).toFixed(3));
  }

  function refreshTransfers() {
    flightGeometry.clear();
    manualPoints = null;
    if (step === draftPhase) {
      const local = tween(elapsed, breaks[step], breaks[step + 1]);
      renderTransfers(local);
      drawManualCursor(tween(local, 0, manualEnd));
    }
  }

  function renderComparison(local) {
    const progress = tween(local, 0, manualEnd);
    root.dataset.grCompareFocus = local < aiStart ? "manual" : "auto";
    const source = progress >= pressAt ? "mail" : progress >= manualStops[3].arrive ? "sheet" :
      progress >= manualStops[2].arrive ? "news" : progress >= manualStops[1].arrive ? "market" : "portfolio";
    const beat = source === "mail" ? "write" : source === "sheet" ? "tabulate" : "search";
    root.dataset.grCompareBeat = beat;
    root.dataset.grCompareWindow = source;
    root.dataset.grCompareClient = "1";
    root.dataset.grCompareReady = String(local >= draftReady);

    const row = progress >= .51 ? 3 : progress >= .46 ? 2 : progress >= .41 ? 1 : progress >= .355 ? 0 : -1;
    const gain = row >= 0 ? (row === 3 ? closing - starting : contributions[row]) : null;
    put(storyManualHoldings, manualHoldings);
    put(storyManualMarket, currency.format(assets[stock].prices.at(-1) / 100));
    put(storyManualSheet, gain === null ? "—" : formatGain(gain));
    put(storyManualValue, progress === 1 ? formatGain(closing - starting) : "—");
    const typing = tween(progress, typeAt, 1);
    root.dataset.grCompose = progress < pressAt ? "idle" : progress < typeAt ? "focused" : progress < 1 ? "typing" : "complete";
    put(manualSentence, manualLetter.slice(0, Math.floor(typing * manualLetter.length)));
    setStoryValue("compare-local", local);
    setStoryValue("compare-typing", typing);
    drawManualCursor(progress);
    setStoryValue("compare-paper", ease(tween(local, aiStart, aiStart + .04)));
    setStoryValue("selected-amount", Number(local >= transferTiming.amount[1]));
    setStoryValue("compare-total", ease(tween(local, .630, .678)));
    setStoryValue("compare-context", Number(local >= transferTiming.company[1]));
    for (const kind of ["company", "sector"]) {
      const landing = transferTiming[kind][1];
      setStoryValue("ai-" + kind, ease(tween(local, landing, landing + .037)));
    }
    for (const row of compareRows) {
      const index = Number(row.dataset.grCompareRow);
      const begin = index === stock ? aiStart + .0075 : transferTiming.amount[1] + .011 * index;
      const reveal = ease(tween(local, begin, begin + .045));
      row.style.setProperty("--gr-compare-reveal", reveal.toFixed(3));
    }
    renderTransfers(local);
  }

  function showApproval(state) {
    if (confirmation === state) return;
    confirmation = state;
    root.dataset.grConfirmation = state;
    const sent = state === "sent";
    if (!sent) setInboxOpen(false);
    openReport.disabled = !sent;
    root.dataset.grApproved = String(sent);
    write("approve-label", state === "pending" ? t("Conferma e invia") : t("Confermata"));
    write("approval-note", sent ? t("Il report è arrivato al cliente.") : state === "sending" ?
      t("Invio del report in corso.") : t("Il team controlla l’email. Basta una conferma."));
    if (sent && frame !== null) write("live", get("approval-note").textContent);
  }

  function setInboxOpen(open) {
    const inbox = reportSlots.get("phone");
    if (!inbox) return;
    inbox.hidden = !open;
    openReport.setAttribute("aria-expanded", String(open));
    write("open-label", open ? t("Richiudi il report") : t("Apri il report del venerdì"));
    if (open) inbox.append(report);
    else if (report.parentElement === inbox) reportSlots.get("email").append(report);
  }

  function renderApproval(local) {
    const c = approvalCue;
    const landed = ease(tween(local, c.approach, c.hover));
    const pressed = ease(tween(local, c.press, c.press + .019)) * (1 - ease(tween(local, c.send, c.send + .024)));
    const ripple = tween(local, c.press, c.received);
    setStoryValue("send-desk", ease(tween(local, c.review, c.approach)));
    setStoryValue("confirm-approach", landed);
    setStoryValue("confirm-pointer", ease(tween(local, c.approach, c.approach + .04)) * (1 - ease(tween(local, c.send, c.received))));
    setStoryValue("confirm-press", pressed);
    setStoryValue("confirm-ring", tween(ripple, 0, .13) * (1 - tween(ripple, .42, 1)));
    setStoryValue("confirm-spread", ease(ripple));
    setStoryValue("push", ease(tween(local, c.received, c.settled)));
    showApproval(local >= c.received ? "sent" : local >= c.send ? "sending" : "pending");
    approve.disabled = local < c.review || local >= c.press;
  }

  function renderStory(local) {
    if (step === emailPhase) renderApproval(local);
    else showApproval("pending");
    const beat = storyBeats[step].findLast(([start]) => local >= start)[1];
    if (root.dataset.grStoryBeat !== beat) root.dataset.grStoryBeat = beat;
    setStoryValue("story-local", local);
    if (step === 0) {
      const trace = ease(tween(local, .09, .53));
      const pulse = motion.matches ? 0 : tween(local, .54, .62) * (1 - tween(local, .62, .74));
      setStoryValue("story-trace", trace);
      setStoryValue("weekly-pulse", ease(pulse));
      setStoryValue("question", ease(tween(local, .75, .85)));
      renderStorySparks(trace);
      write("story-day", dateLabels[Math.round(trace * (days.length - 1))]);
    }
    if (step === pricesPhase) setStoryValue("price-result", ease(tween(local, .59, .68)));
    if (step === sourcesPhase) {
      setStoryValue("thread-company", ease(tween(local, .30, .42)));
      setStoryValue("thread-sector", ease(tween(local, .62, .74)));
    }
    if (step === draftPhase) {
      setStoryValue("thread-company", 1);
      setStoryValue("thread-sector", 1);
      renderComparison(local);
    }
  }

  function chart(asset, title) {
    const values = asset.prices;
    const min = Math.min(...values) - 25;
    const max = Math.max(...values) + 25;
    const x = (index) => 8 + 19.2 * index;
    const y = (price) => 39 - 34 * (price - min) / (max - min);
    const points = values.map((price, index) => [x(index), y(price)]);
    const line = points.map((point, index) => (index ? "L" : "M") + point.join(" ")).join(" ");
    const graph = svg("svg", {
      viewBox: "0 0 112 48", class: "gr-chart-svg", role: "img",
      "aria-label": t("Prezzo di {title} da {start} a {close}", {
        title, start: currency.format(values[0] / 100), close: currency.format(values.at(-1) / 100),
      }),
    });
    for (const side of [6, 14, 22, 30, 40]) {
      graph.append(svg("path", { d: "M6 " + side + "H106", class: "gr-chart-gridline" }));
    }
    graph.append(svg("path", { d: line + "V40H8Z", class: "gr-chart-fill" }));
    graph.append(svg("path", { d: line, class: "gr-chart-line", pathLength: 1 }));
    const dots = points.map(([cx, cy], index) => {
      const dot = svg("circle", { cx, cy, r: index === points.length - 1 ? 1.5 : .73, class: "gr-chart-dot" });
      graph.append(dot);
      graph.append(svg("text", { x: cx, y: 45.5, class: "gr-chart-date" }, dateLabels[index]));
      return dot;
    });
    const guide = svg("path", { class: "gr-chart-guide" });
    const marker = svg("circle", { cx: points[0][0], cy: points[0][1], r: 1.52, class: "gr-chart-tracker" });
    graph.append(guide, marker);
    const distances = [0];
    for (let index = 1; index < points.length; index += 1) {
      const [x0, y0] = points[index - 1];
      const [x1, y1] = points[index];
      distances.push(distances.at(-1) + Math.hypot(x1 - x0, y1 - y0));
    }
    chartMotion = {points, distances, dots, guide, marker};
    return graph;
  }

  function sourceDetail() {
    const asset = assets[stock];
    const titles = [
      t("Registro prezzi dimostrativo"),
      t("Pagina investitori simulata"),
      t("Rassegna stampa simulata"),
    ];
    const text = [
      t("Tra il {startDate} e il {endDate}, la chiusura di {code} passa da {start} a {close}.", {
        startDate: dateLabels[0], endDate: dateLabels.at(-1),
        code: asset.code, start: currency.format(asset.prices[0] / 100), close: currency.format(asset.prices.at(-1) / 100),
      }),
      t(evidence[stock].company),
      t(evidence[stock].sector),
    ];
    for (const [index, control] of sources.entries()) control.setAttribute("aria-pressed", String(source === index));
    write("source-heading", "[" + (source + 1) + "] " + titles[source]);
    write("source-body", text[source]);
  }

  function updateStock() {
    const asset = assets[stock];
    const first = asset.prices[0];
    const last = asset.prices.at(-1);
    const title = stocks[stock].querySelector("strong").textContent;
    const percent = signedPercent.format((last - first) / first);
    const amount = formatGain(contributions[stock]);
    const company = t(evidence[stock].companyExcerpt);
    const sector = t(evidence[stock].sectorExcerpt);
    const change = currency.format(last / 100) + " − " + currency.format(first / 100);
    write("story-holdings", t("{count} azioni", {count: asset.quantity}));
    write("story-prices", "(" + change + ")");
    write("story-result", amount);
    writeAll("thread-code", asset.code);
    writeAll("thread-amount", amount);
    writeAll("thread-company", company);
    writeAll("thread-sector", sector);
    const copy = evidenceCopy.get(stock);
    for (const [kind, phrase] of phraseTargets) {
      const text = copy?.querySelector('[data-gr-clause="' + kind + '"]')?.textContent.trim();
      if (text) put(phrase.querySelector("[data-gr-clause-text]"), text);
    }
    for (const element of [...all("thread-amount"), get("story-result")]) {
      if (element) element.dataset.negative = String(contributions[stock] < 0);
    }
    for (const cell of compareContributions) {
      const selected = Number(cell.dataset.grCompareContribution) === stock;
      cell.dataset.grSelected = String(selected);
      if (cell.parentElement) cell.parentElement.dataset.grSelected = String(selected);
    }
    root.dataset.grDown = String(last < first);
    stocks.forEach((button, index) => button.setAttribute("aria-pressed", String(index === stock)));
    write("chart-name", title);
    write("chart-gain", percent);
    write("start", t("Inizio {value}", {value: currency.format(first / 100)}));
    write("close", t("Chiusura {value}", {value: currency.format(last / 100)}));
    get("chart").replaceChildren(chart(asset, title));
    write("fact", t("{title} registra {percent} nella settimana. Il contributo al portafoglio è {amount}.", {
      title, percent, amount,
    }));
    write("reading", t(evidence[stock].reading));
    sourceDetail();
    flightGeometry.clear();
  }

  function drawChart(index, weight) {
    const {points, distances, dots, guide, marker} = chartMotion;
    const [x0, y0] = points[index];
    const [x1, y1] = points[index + 1];
    const x = (x0 + (x1 - x0) * weight).toFixed(2);
    const y = (y0 + (y1 - y0) * weight).toFixed(2);
    const distance = distances[index] + (distances[index + 1] - distances[index]) * weight;
    root.style.setProperty("--gr-trace", (distance / distances.at(-1)).toFixed(3));
    marker.setAttribute("cx", x);
    marker.setAttribute("cy", y);
    guide.setAttribute("d", "M" + x + " 5V40");
    dots.forEach((dot, i) => {
      const opacity = String(tween(index + weight - i + .16, 0, .16));
      if (dot.getAttribute("opacity") !== opacity) dot.setAttribute("opacity", opacity);
    });
  }

  function showPortfolio(fraction) {
    const position = fraction * (days.length - 1);
    const index = Math.min(days.length - 2, Math.floor(position));
    const weight = position - index;
    if (step === pricesPhase) {
      drawChart(index, weight);
      const {prices} = assets[stock];
      const price = prices[index] + (prices[index + 1] - prices[index]) * weight;
      const gain = signedPercent.format((price - prices[0]) / prices[0]);
      if (get("chart-gain").textContent !== gain) write("chart-gain", gain);
      root.dataset.grDown = String(price < prices[0]);
    }
    const value = Math.round(assets.reduce((sum, asset) => {
      const current = asset.prices[index] + (asset.prices[index + 1] - asset.prices[index]) * weight;
      return sum + asset.quantity * current;
    }, 0));
    if (value === lastValue) return;
    lastValue = value;
    write("value", currency.format(value / 100));
    write("story-closing", currency.format(value / 100));
    write("story-gain", formatGain(value - starting));
    get("story-gain").dataset.negative = String(value < starting);
    const delta = value - starting;
    write("total-gain", formatGain(delta) + " · " + signedPercent.format(delta / starting));
    get("total-gain").dataset.negative = String(delta < 0);
  }

  function finishPaperHandoff() {
    if (!root.hasAttribute("data-gr-handoff")) return;
    root.removeAttribute("data-gr-handoff");
    draftPane.inert = false;
    draftPane.hidden = step !== draftPhase;
    paperLayout = null;
  }

  function measurePaperHandoff() {
    const source = reportSlots.get("draft");
    const destination = reportSlots.get("email");
    const first = source.getBoundingClientRect();
    const last = destination.getBoundingClientRect();
    const unit = destination.offsetWidth / last.width;
    if (!first.width || !last.width || !unit) return null;
    const startWidth = first.width * unit;
    root.style.setProperty("--gr-handoff-width", startWidth + "px");
    root.style.setProperty("--gr-handoff-spacer", report.offsetHeight + "px");
    const startHeight = draftPane.offsetHeight;
    root.style.removeProperty("--gr-handoff-width");
    return {
      dx: (first.left - last.left) * unit, dy: (first.top - last.top) * unit,
      startWidth, endWidth: last.width * unit, startHeight, endHeight: emailPane.offsetHeight,
    };
  }

  function renderPaperHandoff(local) {
    if (step !== emailPhase || local >= expansionEnd || motion.matches) {
      finishPaperHandoff();
      return;
    }
    draftPane.hidden = false;
    if (!root.hasAttribute("data-gr-handoff")) {
      draftPane.inert = true;
      root.setAttribute("data-gr-handoff", "");
      evidenceSlots.get("draft").append(evidenceBundle);
      setStoryValue("thread-company", 1);
      setStoryValue("thread-sector", 1);
      renderComparison(1);
    }
    paperLayout ??= measurePaperHandoff();
    if (!paperLayout) return;
    const {dx, dy, startWidth, endWidth, startHeight, endHeight} = paperLayout;
    const progress = ease(tween(local, 0, expansionEnd));
    const remaining = 1 - progress;
    const px = (value) => value.toFixed(2) + "px";
    root.style.setProperty("--gr-handoff-x", px(dx * remaining));
    root.style.setProperty("--gr-handoff-y", px(dy * remaining));
    root.style.setProperty("--gr-handoff-width", px(startWidth + (endWidth - startWidth) * progress));
    root.style.setProperty("--gr-handoff-height", px(startHeight + (endHeight - startHeight) * progress));
    setStoryValue("handoff-backdrop", 1 - ease(tween(progress, 0, .66)));
    setStoryValue("handoff-caption", ease(tween(progress, .58, 1)));
  }

  function resizePaperHandoff() {
    if (!root.hasAttribute("data-gr-handoff")) return;
    paperLayout = null;
    renderPaperHandoff(tween(elapsed, breaks[emailPhase], duration));
  }

  function renderMoment(localProgress) {
    const phase = ease(tween(localProgress, 0, .13));
    const trace = ease(tween(localProgress, .12, .55));
    root.style.setProperty("--gr-scene", phase.toFixed(3));
    revealStarts[step].forEach((begin, index) => {
      const reveal = ease(tween(localProgress, begin, begin + .14));
      root.style.setProperty("--gr-reveal-" + (index + 1), reveal.toFixed(3));
    });
    if (step === sourcesPhase) {
      const sourceStart = sourceBeats[source] / (breaks[sourcesPhase + 1] - breaks[sourcesPhase]);
      root.style.setProperty("--gr-evidence", ease(tween(localProgress, sourceStart, sourceStart + .10)).toFixed(3));
    }
    const beat = localProgress < .24 ? 0 : localProgress < .50 ? 1 : localProgress < .76 ? 2 : 3;
    const settled = localProgress >= [.76, .68, .79, draftReady, approvalCue.received][step];
    if (root.dataset.grBeat !== String(beat)) root.dataset.grBeat = String(beat);
    const status = step === draftPhase && localProgress < aiStart ?
      manualLabel : stageLabels[step][settled ? 2 : 1];
    if (get("status").textContent !== status) write("status", status);
    renderStory(localProgress);
    renderPaperHandoff(localProgress);
    showPortfolio(step === 0 ? ease(tween(localProgress, .09, .53)) : step === pricesPhase ? trace : 1);
  }

  function updateProgress() {
    transport?.update(elapsed, duration, frame !== null);
    renderMoment(motion.matches && step !== emailPhase ? 1 :
      tween(elapsed, breaks[step], breaks[step + 1]));
  }

  function showStep(next) {
    if (next !== step) {
      manualPoints = null;
      flightGeometry.clear();
      if (step === draftPhase) renderTransfers(1);
    }
    step = next;
    root.dataset.grPhase = String(next);
    root.dataset.grScene = scenes[next];
    const inboxVisible = next === emailPhase && confirmation === "sent" && openReport.getAttribute("aria-expanded") === "true";
    const reportSlot = reportSlots.get(inboxVisible ? "phone" : scenes[next]);
    if (reportSlot && report && report.parentElement !== reportSlot) reportSlot.append(report);
    const evidenceSlot = evidenceSlots.get(scenes[next]);
    if (evidenceSlot && evidenceBundle && evidenceBundle.parentElement !== evidenceSlot) {
      evidenceSlot.append(evidenceBundle);
      flightGeometry.clear();
    }
    sections.forEach((pane, index) => { pane.hidden = index !== next; });
    steps.forEach((control, index) => control.setAttribute("aria-pressed", String(next === index)));
    write("chapter", (next + 1) + " / " + steps.length);
    write("chapter-name", stageLabels[next][0]);
  }

  function playUI(playing) {
    root.dataset.grPlaying = String(playing);
    transport?.update(elapsed, duration, playing);
    write("play-label", playing ? t("Metti in pausa il report") :
      elapsed > 0 && elapsed < duration ? t("Continua il report") : t("Riproduci il report"));
    play.querySelector("path").setAttribute("d", playing ? "M9 5v14m6-14v14" : "m8 5 11 7-11 7z");
  }

  function pause() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    from = null;
    playUI(false);
  }

  function tick(now) {
    if (from === null) from = now - elapsed;
    elapsed = Math.min(now - from, duration);
    const next = Math.min(emailPhase, breaks.findLastIndex(time => time <= elapsed));
    if (next !== step) {
      if (next === sourcesPhase) {
        source = 0;
        sourceDetail();
      }
      showStep(next);
    }
    if (step === sourcesPhase && !motion.matches) {
      const nextSource = sourceBeats.findLastIndex(beat => elapsed >= breaks[sourcesPhase] + beat);
      if (nextSource !== source) {
        source = nextSource;
        sourceDetail();
      }
    }
    updateProgress();
    if (elapsed < duration) frame = requestAnimationFrame(tick);
    else {
      viewportPaused = false;
      pause();
    }
  }

  function start() {
    if (frame !== null) return;
    if (elapsed >= duration) {
      elapsed = 0;
      showStep(0);
      updateProgress();
    }
    visited = true;
    viewportPaused = false;
    playUI(true);
    frame = requestAnimationFrame(tick);
  }

  function takeControl() {
    visited = true;
    viewportPaused = false;
    pause();
  }

  assetRows();
  showApproval("pending");
  openReport.addEventListener("click", () => {
    if (confirmation !== "sent") return;
    takeControl();
    setInboxOpen(openReport.getAttribute("aria-expanded") !== "true");
  });
  approve.addEventListener("click", () => {
    if (step !== emailPhase || approve.disabled || confirmation !== "pending") return;
    if (motion.matches) {
      seekTo(duration);
      write("live", get("approval-note").textContent);
    } else {
      seekTo(breaks[emailPhase] + (duration - breaks[emailPhase]) * approvalCue.press);
      start();
    }
  });
  write("compare-total", formatGain(closing - starting));
  updateStock();
  showStep(step);
  updateProgress();
  all("interactive").forEach((section) => { section.hidden = false; });
  play.hidden = false;

  function assetRows() {
    assets.forEach((asset, index) => {
      const first = asset.prices[0];
      const last = asset.prices.at(-1);
      const delta = Number((last - first) / first);
      root.querySelector('[data-gr-stock-quantity="' + index + '"]').textContent = t("{count} azioni", {count: asset.quantity});
      const value = root.querySelector('[data-gr-stock-value="' + index + '"]');
      value.textContent = signedPercent.format(delta);
      value.dataset.negative = String(delta < 0);
      const amount = root.querySelector('[data-gr-mail-contribution="' + index + '"]');
      put(amount, formatGain(contributions[index]));
      if (amount) amount.dataset.negative = String(contributions[index] < 0);
      const mailValue = root.querySelector('[data-gr-mail-change="' + index + '"]');
      mailValue.textContent = value.textContent;
      mailValue.dataset.negative = value.dataset.negative;
    });
    ["2026-12-04T17:45Z", "2026-12-03T09:00Z", "2026-12-04T12:15Z"].forEach((timestamp, index) => {
      const sourceDate = new Date(timestamp);
      root.querySelector('[data-gr-source-time="' + index + '"]').textContent =
        date.format(sourceDate) + " · " + time.format(sourceDate);
    });
  }

  play.addEventListener("click", () => {
    if (frame !== null) takeControl();
    else start();
  });
  stocks.forEach((button, index) => button.addEventListener("click", () => {
    takeControl();
    stock = index;
    updateStock();
    updateProgress();
    write("live", get("fact").textContent);
  }));
  function inspectSource(index) {
    seekTo(breaks[sourcesPhase] + sourceBeats[index] + 950);
    write("live", get("source-heading").textContent);
  }
  sources.forEach((button, index) => button.addEventListener("click", () => inspectSource(index)));
  for (const [index, citation] of all("mail-source").entries()) {
    citation.disabled = false;
    citation.addEventListener("click", () => {
      inspectSource(index);
      sources[index].focus();
    });
  }
  steps.forEach((button, index) => button.addEventListener("click", () => {
    if (index === 0) {
      seekTo(0);
      if (!motion.matches) start();
      return;
    }
    if (index === emailPhase) {
      if (motion.matches) seekTo(reviewTime);
      else {
        seekTo(breaks[emailPhase]);
        start();
      }
      return;
    }
    if (transport) {
      transport.jumpTo(breaks[index]);
      return;
    }
    seekTo(breaks[index + 1] - 1);
  }));

  function seekTo(time) {
    takeControl();
    elapsed = clamp(time / duration) * duration;
    showStep(Math.min(emailPhase, breaks.findLastIndex(at => at <= elapsed)));
    if (step === sourcesPhase) {
      source = sourceBeats.findLastIndex(at => elapsed >= breaks[sourcesPhase] + at);
      sourceDetail();
    }
    updateProgress();
    playUI(false);
  }

  transport = window.createProjectTimeline?.({
    root, after: root.querySelector(".gr-workspace"), duration,
    isPlaying: () => frame !== null, pause: takeControl, play: start, seek: seekTo,
  });
  if (transport) {
    play.hidden = true;
    transport.update(elapsed, duration, false);
  }

  if (transferLayer) {
    window.addEventListener("resize", refreshTransfers);
    if ("ResizeObserver" in window) {
      const layout = new ResizeObserver(refreshTransfers);
      for (const element of [transferLayer, evidenceBundle, report, manualDesk, ...manualStops.map(stop => stop.target)]) {
        if (element) layout.observe(element);
      }
    }
    document.fonts?.ready.then(refreshTransfers);
  }

  window.addEventListener("resize", resizePaperHandoff);
  document.fonts?.ready.then(resizePaperHandoff);

  window.observeProjectPlayback?.(get("area"), () => {
    if (!visited || viewportPaused) start();
  }, (reason) => {
    if (frame === null) return;
    viewportPaused = reason !== "reduced-motion";
    pause();
  }, { startCoverage: .76 });
})();
