(() => {
  "use strict";

  const root = document.querySelector("[data-vtd]");
  if (!root) return;
  const workflow = root.closest("[data-vtd-workflows]");

  const select = (name) => root.querySelector("[data-vtd-" + name + "]");
  const t = window.InsightfullyI18n?.text ?? ((key, args = {}) => key.replace(/\{(\w+)\}/g, (_, field) => args[field]));
  const locale = window.InsightfullyI18n?.locale ?? "it-IT";
  const price = new Intl.NumberFormat(locale, {
    style: "currency", currency: "EUR", maximumFractionDigits: 2, minimumFractionDigits: 0,
  });
  const percent = new Intl.NumberFormat(locale, {
    style: "percent", maximumFractionDigits: 0,
  });
  const signed = new Intl.NumberFormat(locale, {
    style: "percent", maximumFractionDigits: 0, signDisplay: "exceptZero",
  });
  const phases = ["query", "compare", "checkout"];
  const searchIntroDuration = 2700;
  const radarTurnDuration = 4800;
  const chapterTimes = [0, 10000, 22400, 37100];
  const duration = chapterTimes.at(-1);
  const dissolveDuration = 720;
  const photoDissolveDuration = 1060;
  const revealDuration = 650;
  const revealStarts = [
    [520, 2080, 4500], [1100, 2850, 5200], [650, 1820, 3010, 4210],
  ];
  const handoffText = [
    t("Il totale entra nel confronto"),
    t("Il confronto guida l’acquisto"),
  ];
  const reviews = {pack: 38, audio: 12, shoe: 0};
  const indicators = [...root.querySelectorAll("[data-vtd-stage]")];
  const chapters = [...root.querySelectorAll("[data-vtd-chapter]")];
  const choices = [...root.querySelectorAll("[data-vtd-item]")];
  const pictures = [...root.querySelectorAll("[data-vtd-picture]")];
  const gates = [...root.querySelectorAll("[data-vtd-gate]")];
  const purchase = select("purchase");
  const receipt = select("receipt");
  const purchaseLinks = select("purchase-links");
  const purchasePort = select("purchase-port");
  const automaticParts = purchase.querySelectorAll("[data-vtd-auto-only]");
  const purchaseRoutes = [...purchaseLinks.querySelectorAll("[data-vtd-purchase-route]")].map(group => ({
    path: group.querySelector("path"), pulse: group.querySelector("circle"), length: 0, progress: null,
  }));
  const budget = select("budget");
  const auto = select("auto");
  const play = select("play");
  const meter = select("progress");
  const playbackArea = select("playback-area");
  const canvas = select("canvas");
  const radarPhoto = select("radar-photo");
  const comparePhoto = select("compare-photo");
  const flightPhoto = select("flight-photo");
  const thread = select("thread");
  const queryName = select("query-name");
  const queryTyped = select("query-typed");
  const queryPlaceholder = select("query-placeholder");
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const smooth = (x) => x * x * (3 - 2 * x);
  let scenario = choices[0];
  let elapsed = 0;
  let startTime = null;
  let timer = null;
  let introductionSeen = false;
  let resumeInView = false;
  let stage = 0;
  let dissolve = null;
  let transport;

  function put(name, value) {
    const node = select(name);
    if (node.textContent !== String(value)) node.textContent = String(value);
  }

  function svg(tag, attrs, value) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, content] of Object.entries(attrs)) node.setAttribute(name, content);
    if (value !== undefined) node.textContent = value;
    return node;
  }

  function plot(candidate, comparables, median) {
    const lower = Math.max(0, Math.floor((Math.min(candidate, ...comparables) - 5) / 5) * 5);
    const upper = Math.ceil((Math.max(candidate, ...comparables) + 5) / 5) * 5;
    const minX = 36;
    const maxX = 564;
    const x = (n) => minX + (n - lower) * (maxX - minX) / (upper - lower);
    const caption = median === null ?
      t("Annuncio a {total}. Riferimenti insufficienti.", {total: price.format(candidate)}) :
      t("Annuncio a {total}. Mediana delle richieste simili {median}.", {
        total: price.format(candidate), median: price.format(median),
      });
    const plotSvg = svg("svg", {
      class: "vtd-plot", viewBox: "0 0 600 156", role: "img", "aria-label": caption,
    });
    plotSvg.append(svg("path", {d: "M36 116H564", class: "vtd-axis"}));
    const distance = upper - lower;
    const step = distance > 29 ? 10 : 5;
    const first = Math.ceil(lower / step) * step;
    for (let tick = first; tick <= upper; tick += step) {
      const px = x(tick);
      plotSvg.append(svg("path", {d: "M" + px + " 116v6", class: "vtd-tick"}));
      plotSvg.append(svg("text", {x: px, y: 145}, price.format(tick)));
    }
    for (const amount of comparables) {
      plotSvg.append(svg("circle", {cx: x(amount), cy: 58, r: 7, class: "vtd-dot", "data-vtd-reveal": 2}));
    }
    if (median !== null) {
      plotSvg.append(svg("path", {d: "M" + x(median) + " 21v95", class: "vtd-median-line", "data-vtd-reveal": 2}));
      plotSvg.append(svg("path", {d: "M" + x(candidate) + " 91H" + x(median), class: "vtd-connector", "data-vtd-reveal": 3}));
    }
    plotSvg.append(svg("circle", {cx: x(candidate), cy: 91, r: 10, class: "vtd-candidate-halo", "data-vtd-reveal": 1}));
    plotSvg.append(svg("circle", {cx: x(candidate), cy: 91, r: 8, class: "vtd-candidate", "data-vtd-reveal": 1}));
    return plotSvg;
  }

  function evaluate(candidate, limit, comparables) {
    const count = comparables.length;
    const middle = Math.floor(count / 2);
    const median = count < 3 ? null :
      (count % 2 ? comparables[middle] : (comparables[middle - 1] + comparables[middle]) / 2);
    const adjustment = median !== null ? (candidate - median) / median : null;

    let title;
    let reason;
    let tone;
    if (candidate > limit) {
      title = t("Fuori budget");
      reason = t("Il totale di {total} supera il limite di {budget}.", {
        total: price.format(candidate), budget: price.format(limit),
      });
      tone = "blocked";
    } else if (median === null) {
      title = t("Dati insufficienti");
      reason = t("Solo {count} annunci simili. Ne servono almeno 3 per confrontare il prezzo.", {count});
      tone = "unknown";
    } else if (adjustment <= -0.12) {
      title = t("Da valutare");
      reason = t("{total} è il {difference} sotto la mediana delle richieste simili e rientra nel budget.", {
        total: price.format(candidate), difference: percent.format(-adjustment),
      });
      tone = "positive";
    } else {
      title = t("Da monitorare");
      reason = t("{total} è vicino alla mediana di {median}. Lo scarto è troppo piccolo per segnalare l’annuncio.", {
        total: price.format(candidate), median: price.format(median),
      });
      tone = "watch";
    }
    return {median, adjustment, title, reason, tone};
  }

  function renderCheckout({title, asking, total, limit, assessment, feedback}) {
    const permitted = auto.checked;
    const inBudget = total <= limit;
    const hasReferences = assessment.median !== null;
    const deal = assessment.adjustment !== null && assessment.adjustment <= -.12;
    const knownSeller = feedback >= 5;
    const ready = permitted && inBudget && deal && knownSeller;
    const check = [
      [permitted ? "pass" : "hold", permitted ? t("Attivo") : t("Su conferma")],
      [inBudget ? "pass" : "fail", price.format(total) + " / " + price.format(limit)],
      [deal ? "pass" : "hold", hasReferences ? signed.format(assessment.adjustment) : t("Pochi riferimenti")],
      [knownSeller ? "pass" : "hold", knownSeller ? t("{count} feedback", {count: feedback}) : t("Da verificare")],
    ];
    gates.forEach((element, index) => {
      element.dataset.state = check[index][0];
      put("check-" + element.dataset.vtdGate, check[index][1]);
    });

    let orderTitle;
    let orderNote;
    let amount = price.format(total);
    let result = "review";
    if (ready) {
      orderTitle = t("Acquisto eseguito");
      orderNote = t("Il tracker completa il checkout simulato con le regole già autorizzate.");
      result = "buy";
    } else if (!inBudget) {
      orderTitle = t("Acquisto fermato");
      orderNote = assessment.reason;
      result = "skip";
    } else if (!hasReferences || !knownSeller) {
      orderTitle = t("Verifica prima di comprare");
      orderNote = t("L’assistente chiede una verifica dei comparabili o del venditore prima di proseguire.");
    } else if (deal) {
      const offer = price.format(Math.round(asking * .9));
      orderTitle = t("Offerta suggerita");
      orderNote = t("L’AI propone un’offerta di {offer} per l’articolo, prima dei costi di consegna. A te la decisione.", {offer});
      amount = offer;
    } else {
      orderTitle = t("Tieni d’occhio il prezzo");
      orderNote = t("Il prezzo è vicino al mercato. Il tracker continua a monitorare l’annuncio.");
    }
    receipt.dataset.vtdResult = result;
    purchase.dataset.vtdPurchaseResult = result;
    for (const part of automaticParts) part.toggleAttribute("hidden", result !== "buy");
    put("cart-item", title);
    put("order-title", orderTitle);
    put("order-note", orderNote);
    put("order-item", title);
    put("order-total", amount);
    if (stage === 2) layoutPurchaseLinks();
  }

  function drawPurchaseRoute(route, progress) {
    if (!route.length || route.progress === progress) return;
    route.progress = progress;
    const distance = route.length * progress;
    route.path.style.strokeDashoffset = String(route.length - distance);
    const moving = progress > 0 && progress < 1;
    route.pulse.toggleAttribute("hidden", !moving);
    if (moving) {
      const position = route.path.getPointAtLength(distance);
      route.pulse.setAttribute("cx", position.x);
      route.pulse.setAttribute("cy", position.y);
    }
  }

  function layoutPurchaseLinks() {
    if (purchase.dataset.vtdPurchaseResult !== "buy") return;
    const panel = purchase.getBoundingClientRect();
    if (!panel.width) return;
    const port = purchasePort.getBoundingClientRect();
    const endX = port.left + port.width / 2 - panel.left;
    const endY = port.top + port.height / 2 - panel.top;
    const stacked = port.top > gates.at(-1).getBoundingClientRect().bottom;
    purchaseLinks.setAttribute("viewBox", "0 0 " + panel.width + " " + panel.height);
    gates.forEach((gate, index) => {
      const box = gate.getBoundingClientRect();
      const x = box.right - panel.left;
      const y = box.top + box.height / 2 - panel.top;
      const bend = (x + endX) / 2;
      const rail = panel.width - 3 - index * 3;
      const d = stacked ?
        `M${x} ${y} Q${rail} ${y} ${rail} ${y + 11} V${endY - 11} Q${rail} ${endY} ${endX} ${endY}` :
        `M${x} ${y} C${bend} ${y} ${bend} ${endY} ${endX} ${endY}`;
      const route = purchaseRoutes[index];
      route.path.setAttribute("d", d);
      route.length = route.path.getTotalLength();
      route.path.style.strokeDasharray = String(route.length);
      const progress = route.progress ?? 0;
      route.progress = null;
      drawPurchaseRoute(route, progress);
    });
  }

  function renderPurchaseMoment(sceneTime, settled) {
    const ready = purchase.dataset.vtdPurchaseResult === "buy";
    const enter = at => settled ? 1 : smooth(clamp((sceneTime - at) / 510));
    purchase.style.setProperty("--vtd-purchase-panel", enter(ready ? 6380 : 5680));
    purchase.style.setProperty("--vtd-purchase-port", ready ? enter(4800) : 0);
    purchase.style.setProperty("--vtd-purchase-cart", ready ? enter(7270) : 0);
    purchase.style.setProperty("--vtd-purchase-send", ready ? enter(8260) : 0);
    purchase.style.setProperty("--vtd-purchase-outcome", ready ? enter(9230) : 1);
    if (ready) {
      purchaseRoutes.forEach((route, index) => {
        const progress = settled ? 1 : smooth(clamp((sceneTime - 4900 - 140 * index) / 950));
        drawPurchaseRoute(route, progress);
      });
    }
  }

  function render(announce = false) {
    const {vtdItem, vtdAsking, vtdDelivery, vtdPeers, vtdPeerExclusions} = scenario.dataset;
    const asking = Number(vtdAsking);
    const delivery = Number(vtdDelivery);
    const total = asking + delivery;
    const limit = Number(budget.value);
    const comparables = vtdPeers.split(",").map(Number).sort((a, b) => a - b);
    const excluded = vtdPeerExclusions.split(",").filter(Boolean).length;
    const assessment = evaluate(total, limit, comparables);
    const title = scenario.querySelector("[data-vtd-item-title]").textContent;

    for (const button of choices) button.setAttribute("aria-pressed", String(button === scenario));
    for (const picture of pictures) picture.hidden = picture.dataset.vtdPicture !== vtdItem;
    put("budget-label", price.format(limit));
    budget.setAttribute("aria-valuetext", price.format(limit));
    put("name", title);
    thread.dataset.vtdThreadItem = vtdItem;
    purchase.dataset.vtdThreadItem = vtdItem;
    put("thread-name", title);
    put("thread-total", price.format(total));
    put("query-name", title);
    put("query-result", title);
    put("query-price", price.format(total));
    put("total", price.format(total));
    put("price-breakdown", t("{asking} + {delivery} di consegna", {
      asking: price.format(asking), delivery: price.format(delivery),
    }));
    put("median", assessment.median === null ? "—" : price.format(assessment.median));
    put("peer-count", t("{count} annunci confrontati", {count: comparables.length}));
    put("excluded", excluded === 1 ?
      t("1 annuncio escluso per condizioni o categoria diverse.") :
      t("{count} annunci esclusi per condizioni o categoria diverse.", {count: excluded}));
    const evidence = comparables.map((value) => {
      const li = document.createElement("li");
      li.textContent = price.format(value);
      return li;
    });
    select("evidence").replaceChildren(...evidence);
    select("plot").replaceChildren(plot(total, comparables, assessment.median));
    root.dataset.vtdTone = assessment.tone;
    put("verdict", assessment.title);
    put("reason", assessment.reason);
    put("delta", assessment.adjustment === null ? "—" : signed.format(assessment.adjustment));
    renderCheckout({title, asking, total, limit, assessment, feedback: reviews[vtdItem]});
    if (announce) put("announcement", assessment.title + ". " + assessment.reason);
  }

  function clearDissolve() {
    if (!dissolve) return;
    dissolve.pane.hidden = true;
    dissolve.pane.inert = false;
    dissolve.pane.classList.remove("vtd-leaving");
    delete canvas.dataset.vtdDissolving;
    canvas.style.removeProperty("height");
    canvas.style.removeProperty("--vtd-dissolve");
    if (dissolve.photo) {
      delete playbackArea.dataset.vtdPhotoHandoff;
      flightPhoto.hidden = true;
      flightPhoto.removeAttribute("style");
    }
    dissolve = null;
  }

  function photoBounds(photo) {
    const area = playbackArea.getBoundingClientRect();
    const box = photo.getBoundingClientRect();
    return {x: box.left - area.left, y: box.top - area.top, width: box.width, height: box.height};
  }

  function showStage(next, natural = false) {
    clearDissolve();
    const previous = chapters[stage];
    const canDissolve = natural && next === stage + 1 && !motion.matches;
    const from = canDissolve ? canvas.offsetHeight : 0;
    const photoOrigin = canDissolve && stage === 0 ? photoBounds(radarPhoto) : null;
    stage = next;
    const chapter = phases[next];
    root.dataset.vtdActiveStage = chapter;
    for (const button of indicators) button.setAttribute("aria-pressed", String(button.dataset.vtdStage === chapter));
    for (const pane of chapters) pane.hidden = pane.dataset.vtdChapter !== chapter;
    if (chapter === "checkout") layoutPurchaseLinks();
    if (canDissolve) {
      const photoDestination = photoOrigin?.width ? photoBounds(comparePhoto) : null;
      dissolve = {pane: previous, from, to: canvas.offsetHeight};
      if (photoDestination?.width) {
        dissolve.photo = {from: photoOrigin, to: photoDestination, areaWidth: playbackArea.clientWidth};
        playbackArea.dataset.vtdPhotoHandoff = "";
        flightPhoto.hidden = false;
      }
      previous.classList.add("vtd-leaving");
      previous.inert = true;
      previous.hidden = false;
      canvas.dataset.vtdDissolving = "";
    }
  }

  function renderDissolve() {
    if (!dissolve) return;
    const progress = clamp((elapsed - chapterTimes[stage]) / (dissolve.photo ? photoDissolveDuration : dissolveDuration));
    if (progress === 1 || motion.matches) {
      clearDissolve();
      return;
    }
    const mix = smooth(progress);
    canvas.style.setProperty("--vtd-dissolve", mix.toFixed(3));
    canvas.style.height = (dissolve.from + (dissolve.to - dissolve.from) * mix) + "px";
    if (dissolve.photo) {
      const {from, to} = dissolve.photo;
      const travel = field => from[field] + (to[field] - from[field]) * mix;
      flightPhoto.style.transform = "translate(" + travel("x") + "px, " + travel("y") + "px)";
      flightPhoto.style.width = travel("width") + "px";
      flightPhoto.style.height = travel("height") + "px";
      flightPhoto.style.borderRadius = (8 * (1 - mix)) + "px";
    }
  }

  function renderThread(settled) {
    const itemSeen = searchIntroDuration + revealStarts[0][1] + revealDuration;
    const amountProgress = settled ? 1 : smooth(clamp((elapsed - itemSeen) / 430));
    const remaining = chapterTimes[stage + 1] - elapsed;
    const sinceStart = elapsed - chapterTimes[stage];
    const cueLead = 2150;
    const cueTail = 1120;
    const next = handoffText[stage] && remaining < cueLead ? stage :
      stage > 0 && sinceStart < cueTail ? stage - 1 : -1;
    const cueProgress = next < 0 || settled ? 0 : next === stage ?
      smooth(clamp((cueLead - remaining) / 480)) : smooth(clamp((cueTail - sinceStart) / 430));
    put("thread-next", handoffText[next] ?? "");
    thread.style.setProperty("--vtd-thread-item", amountProgress.toFixed(3));
    thread.style.setProperty("--vtd-thread-next", cueProgress.toFixed(3));
  }

  function renderQueryMoment(settled) {
    const completed = settled || elapsed >= searchIntroDuration;
    const entered = elapsed >= 2300;
    const state = completed ? "searching" : entered ? "enter" : "typing";
    if (root.dataset.vtdQueryState !== state) root.dataset.vtdQueryState = state;
    const title = queryName.textContent;
    const progress = completed ? 1 : clamp((elapsed - 240) / 1840);
    const typed = title.slice(0, Math.floor(title.length * progress));
    if (queryTyped.textContent !== typed) {
      queryTyped.textContent = typed;
      queryPlaceholder.hidden = typed.length > 0;
    }
  }

  function renderMoment(settled = false) {
    const fullyRevealed = settled || motion.matches;
    renderQueryMoment(settled);
    if (stage === 0 || dissolve?.pane.dataset.vtdChapter === "query") {
      const radarTime = settled ? chapterTimes[1] : elapsed;
      const scanTime = Math.max(0, radarTime - searchIntroDuration);
      root.style.setProperty("--vtd-radar-angle", (-55 + 360 * scanTime / radarTurnDuration) + "deg");
    }
    const sceneTime = elapsed - (stage === 0 ? searchIntroDuration : chapterTimes[stage]);
    const local = fullyRevealed ? 1 :
      clamp((elapsed - chapterTimes[stage]) / (chapterTimes[stage + 1] - chapterTimes[stage]));
    meter.style.transform = "scaleX(" + (elapsed / duration) + ")";
    root.style.setProperty("--vtd-scene", local.toFixed(3));
    revealStarts[stage].forEach((begin, index) => {
      const progress = fullyRevealed ? 1 : smooth(clamp((sceneTime - begin) / revealDuration));
      root.style.setProperty("--vtd-reveal-" + (index + 1), progress.toFixed(3));
    });
    if (stage === 2) renderPurchaseMoment(sceneTime, fullyRevealed);
    workflow.toggleAttribute("data-vtd-buy-ending", elapsed >= duration - 2400);
    renderThread(settled);
    renderDissolve();
    transport?.update(elapsed, duration, timer !== null);
  }

  function chapterAt(time) {
    return chapterTimes.findLastIndex((begin, index) => index < phases.length && time >= begin);
  }

  function tick(now) {
    if (startTime === null) startTime = now - elapsed;
    elapsed = Math.min(now - startTime, duration);
    const next = chapterAt(elapsed);
    if (next !== stage) showStage(next, true);
    renderMoment();
    if (elapsed < duration) {
      timer = requestAnimationFrame(tick);
    } else {
      stop();
      workflow.dispatchEvent(new CustomEvent("vinted:purchase-finished"));
    }
  }

  function start() {
    if (timer !== null) return;
    if (elapsed >= duration) {
      elapsed = 0;
      showStage(0);
    }
    renderMoment();
    root.classList.add("vtd-playing");
    put("play-label", t("Metti in pausa la demo"));
    play.querySelector("path").setAttribute("d", "M9 5v14m6-14v14");
    timer = requestAnimationFrame(tick);
    transport?.update(elapsed, duration, true);
  }

  function stop() {
    if (timer !== null) cancelAnimationFrame(timer);
    timer = null;
    startTime = null;
    root.classList.remove("vtd-playing");
    put("play-label", elapsed > 0 && elapsed < duration ? t("Continua la demo") : t("Riproduci demo"));
    play.querySelector("path").setAttribute("d", "m8 5 12 7-12 7z");
    transport?.update(elapsed, duration, false);
  }

  function pauseManually() {
    introductionSeen = true;
    resumeInView = false;
    stop();
  }

  function playFromViewer() {
    if (!introductionSeen) {
      elapsed = 0;
      showStage(0);
    }
    introductionSeen = true;
    resumeInView = false;
    start();
  }

  function seek(time) {
    elapsed = Math.max(0, Math.min(time, duration));
    pauseManually();
    showStage(chapterAt(elapsed));
    renderMoment();
  }

  function takeControl() {
    pauseManually();
    clearDissolve();
    renderMoment(true);
  }

  for (const button of choices) {
    button.addEventListener("click", () => {
      scenario = button;
      render(true);
      takeControl();
    });
  }
  for (const [index, button] of indicators.entries()) {
    button.addEventListener("click", () => {
      const wasPlaying = timer !== null;
      if (transport) {
        transport.jumpTo(chapterTimes[index]);
        if (!wasPlaying && index > 0) renderMoment(true);
        return;
      }
      seek(chapterTimes[index]);
      if (wasPlaying) start();
      else if (index > 0) renderMoment(true);
    });
  }
  budget.addEventListener("input", () => {
    render();
    takeControl();
  });
  budget.addEventListener("change", () => render(true));
  auto.addEventListener("change", () => {
    render();
    takeControl();
  });
  play.addEventListener("click", () => {
    if (timer !== null) pauseManually();
    else playFromViewer();
  });

  render();
  new ResizeObserver(layoutPurchaseLinks).observe(purchase);
  play.hidden = false;
  for (const section of root.querySelectorAll("[data-vtd-interactive]")) section.hidden = false;
  transport = window.createProjectTimeline?.({
    root, after: playbackArea, duration,
    isPlaying: () => timer !== null, pause: pauseManually, play: playFromViewer, seek,
  });
  if (transport) {
    transport.element.setAttribute("aria-label", t("Riproduzione dell’acquisto"));
    play.hidden = true;
    meter.parentElement.hidden = true;
  }
  renderMoment();
  workflow.addEventListener("vinted:pause-purchase", () => {
    pauseManually();
    clearDissolve();
  });
  window.addEventListener("resize", () => {
    if (dissolve?.photo && playbackArea.clientWidth !== dissolve.photo.areaWidth) clearDissolve();
  });

  window.observeProjectPlayback?.(playbackArea, () => {
    if (workflow.dataset.vtdActiveFlow !== "buy") return;
    if (introductionSeen && !resumeInView) return;
    playFromViewer();
  }, (reason) => {
    if (timer === null) return;
    resumeInView = reason !== "reduced-motion";
    stop();
    if (reason === "reduced-motion") renderMoment(true);
  }, {startCoverage: .72});
})();
