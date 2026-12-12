(() => {
  "use strict";

  const root = document.querySelector("[data-selfplay]");
  if (!root) return;

  const select = (name) => root.querySelector("[data-sl-" + name + "]");
  const data = JSON.parse(select("data").content.textContent);
  const t = window.InsightfullyI18n?.text ?? ((text, values = {}) =>
    text.replace(/\{(\w+)\}/g, (placeholder, key) => values[key] ?? placeholder));
  const locale = window.InsightfullyI18n?.locale ?? "it-IT";
  const decimal = new Intl.NumberFormat(locale);
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
  const wholePercent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 });
  const svgNamespace = "http://www.w3.org/2000/svg";
  const suits = [
    { name: t("Coppe nel mazzo italiano"), mark: "∪" },
    { name: t("Denari nel mazzo italiano"), mark: "✧" },
    { name: t("Spade nel mazzo italiano"), mark: "↟" },
    { name: t("Bastoni nel mazzo italiano"), mark: "✣" },
  ];
  const firstMoveAt = 4400;
  const moveDuration = 1250;
  const zoomStart = firstMoveAt + moveDuration * data.opening.length;
  const zoomDuration = 1050;
  const zoomEnd = zoomStart + zoomDuration;
  const interval = 1130;
  const curveReveal = 610;
  const last = data.rounds.length - 1;
  const gameDuration = zoomEnd + interval * last + 1280;
  const transitionStart = gameDuration + 1100;
  const entranceFade = 1050;
  const factoryFade = 950;
  const presentation = select("view");
  const gameView = select("game");
  const gameNote = select("game-note");
  const transitionView = select("transition");
  const factoryView = select("factory");
  const factory = window.InsightfullyScoponeFactory?.(factoryView, t);
  const transition = factory && window.InsightfullyScoponeTransition?.(transitionView, t);
  const factoryStart = transitionStart + (transition ? transition.duration - factoryFade : 0);
  const duration = factory ? factoryStart + factory.duration : gameDuration;
  const applicationGate = select("application-gate");
  const continueApplication = select("application-continue");
  const isApplicationGate = (time) => Boolean(factory && time >= gameDuration && time < transitionStart);
  const legacyPlay = select("play");
  const scrubber = select("scrub");
  const scrubTime = select("count");
  const previous = select("prev");
  const next = select("next");
  const skip = 5000;
  scrubber.max = String(duration);
  scrubber.style.setProperty("--sl-factory-at", `${factory ? 100 * factoryStart / duration : 100}%`);
  const chapterActions = select("epilogue-actions");
  const factoryJump = select("factory-jump");
  const bridgeJump = select("bridge-jump");
  const seats = [...root.querySelectorAll("[data-sl-seat]")];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const camera = select("camera");
  const mainTable = select("main");
  const openingView = select("opening");
  const fleet = select("fleet");
  const tables = window.InsightfullyScoponeTables?.(fleet);
  const zoomOptions = { duration: zoomDuration, easing: "cubic-bezier(.22,.7,.25,1)", fill: "both" };
  const zoomMotions = typeof mainTable.animate === "function" ? [
    mainTable.animate([
      { transform: "translate(-50%,-50%) scale(1)", opacity: 1 },
      { transform: "translate(-50%,-50%) scale(.36)", opacity: 1, offset: .56 },
      { transform: "translate(-50%,-50%) scale(.25)", opacity: 0 },
    ], zoomOptions),
    fleet.animate([
      { opacity: 0, transform: "scale(1.38)" },
      { opacity: 1, transform: "scale(1)" },
    ], zoomOptions),
  ] : [];
  for (const motion of zoomMotions) {
    motion.pause();
    motion.currentTime = 0;
  }
  let index = 0;
  let frame = null;
  let startedAt;
  let elapsed = 0;
  let playUntil = gameDuration;
  let applicationUnlocked = false;
  let started = false;
  let resumeWhenVisible = false;
  let scene = "";
  let visiblePanel = "";
  let visibleBlend = "";
  let skipBlend = false;
  let stageHeights = [];
  let scrubbedPointer = null;
  let resumeAfterScrub = false;
  let timelineCopy = "";
  let transport;

  function svg(name, attributes, caption) {
    const element = document.createElementNS(svgNamespace, name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    if (caption !== undefined) element.textContent = caption;
    return element;
  }

  function chartLabel(position) {
    return t("Dopo {games} mani, il rendimento simulato contro giocatori umani è {score}.", {
      games: decimal.format(data.rounds[position].games),
      score: percent.format(exampleScores[position]),
    });
  }

  // Authored example values for the nine checkpoints in this replay.
  const exampleScores = [.5, .638, .707, .762, .796, .828, .849, .876, .892];
  const totalGames = data.rounds[last].games;
  const x = games => 37 + (games / totalGames) * 367;
  const y = value => 93 - ((value - .4) / .6) * 76;
  const rate = select("rate");

  function buildChart() {
    const points = data.rounds.map(({games}, i) => [x(games), exampleScores[i]]);
    const slopes = points.slice(1).map(([cx, value], i) =>
      (value - points[i][1]) / (cx - points[i][0]));
    // A shared tangent at each checkpoint keeps the path smooth and monotone.
    const tangents = points.map((_, i) => {
      if (i === 0) return slopes[0];
      if (i === last) return slopes[last - 1];
      const before = slopes[i - 1];
      const after = slopes[i];
      return 2 * before * after / (before + after);
    });
    const describe = ([cx, value]) => cx + " " + y(value);
    const segments = points.slice(1).map((end, i) => {
      const start = points[i];
      const third = (end[0] - start[0]) / 3;
      return [
        [start[0] + third, start[1] + third * tangents[i]],
        [end[0] - third, end[1] - third * tangents[i + 1]],
        end,
      ];
    });
    const curve = "M" + describe(points[0]) + segments.map(segment =>
      " C" + segment.map(describe).join(" ")).join("");
    const chart = svg("svg", {
      viewBox: "0 0 425 105", role: "img", "aria-label": chartLabel(0),
    });
    const clip = svg("clipPath", { id: "sl-trend-clip" });
    const revealRect = svg("rect", { x: 30, y: 0, width: 7, height: 105 });
    clip.append(revealRect);
    const defs = svg("defs", {});
    defs.append(clip);
    chart.append(defs);
    for (const value of [.5, .75, 1]) {
      chart.append(svg("line", { x1: 37, x2: 404, y1: y(value), y2: y(value), class: "sl-axis" }));
      chart.append(svg("text", { x: 8, y: y(value) + 3, class: "sl-axis-label" }, wholePercent.format(value)));
    }
    const trace = svg("g", { "clip-path": "url(#sl-trend-clip)" });
    trace.append(
      svg("path", { d: curve + " L404 93 H37 Z", class: "sl-series-area" }),
      svg("path", { d: curve, class: "sl-series" }),
    );
    const dots = points.map(([cx, value]) => svg("circle", {
      cx, cy: y(value), r: 2.8, class: "sl-point", visibility: "hidden",
    }));
    const marker = svg("circle", { cx: points[0][0], cy: y(points[0][1]), r: 4.5, class: "sl-now" });
    chart.append(trace, ...dots, marker);
    select("graph").replaceChildren(chart);
    return {chart, points, segments, dots, revealRect, marker, active: 0, announced: 0, clipWidth: ""};
  }

  function drawChart(position, progress) {
    const [startX, start] = graph.points[Math.max(0, position - 1)];
    const [endX, end] = graph.points[position];
    const cx = startX + (endX - startX) * progress;
    let value = end;
    if (position > 0 && progress < 1) {
      // The X controls are evenly spaced, so the reveal and marker share one parameter.
      const [[, control1], [, control2]] = graph.segments[position - 1];
      const remaining = 1 - progress;
      value = remaining ** 3 * start + 3 * remaining ** 2 * progress * control1 +
        3 * remaining * progress ** 2 * control2 + progress ** 3 * end;
    }
    const width = (cx - 30 + (position === last && progress === 1 ? 4 : 0)).toFixed(3);
    if (width !== graph.clipWidth) {
      graph.clipWidth = width;
      graph.revealRect.setAttribute("width", width);
      graph.marker.setAttribute("cx", cx);
      graph.marker.setAttribute("cy", y(value));
      const formatted = percent.format(value);
      if (rate.textContent !== formatted) rate.textContent = formatted;
    }
    if (position !== graph.active) {
      graph.active = position;
      graph.dots.forEach((dot, i) => dot.setAttribute("visibility", i < position ? "visible" : "hidden"));
    }
    if (progress === 1 && position !== graph.announced) {
      graph.announced = position;
      graph.chart.setAttribute("aria-label", chartLabel(position));
    }
  }

  const graph = buildChart();

  function cardFace(card, action) {
    const number = card % 10 + 1;
    const suit = Math.floor(card / 10);
    const face = document.createElement("span");
    face.classList.add("sl-card", "sl-card--suit-" + suit);
    if (action) face.classList.add("sl-card--" + action);
    face.setAttribute("role", "img");
    face.setAttribute("aria-label", t("{value}, seme {suit}", { value: decimal.format(number), suit: suits[suit].name }));
    const rank = document.createElement("strong");
    rank.setAttribute("aria-hidden", "true");
    rank.textContent = decimal.format(number);
    const mark = document.createElement("span");
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = suits[suit].mark;
    face.append(rank, mark);
    return face;
  }

  function paintRound(position) {
    const round = data.rounds[position];
    const visible = round.match;
    index = position;
    select("total").textContent = decimal.format(round.games);
    select("home").textContent = visible ? decimal.format(visible.score[0]) : "—";
    select("away").textContent = visible ? decimal.format(visible.score[1]) : "—";
    for (const [n, probability] of round.prob.entries()) {
      root.querySelector('[data-sl-mix="' + n + '"]').value = probability;
      root.querySelector('[data-sl-prob="' + n + '"]').textContent = wholePercent.format(probability);
    }
  }

  function highlightSeat(seat) {
    for (const [position, element] of seats.entries()) {
      element.toggleAttribute("data-active", position === seat);
    }
    if (seat === null) mainTable.removeAttribute("data-active-seat");
    else mainTable.dataset.activeSeat = String(seat);
  }

  function paintTable(move, seat) {
    opening.turn = null;
    highlightSeat(seat);
    select("cards").replaceChildren(...(move ? [
      ...move.table.map((card) => cardFace(card, move.take.includes(card) ? "take" : "")),
      cardFace(move.card, "played"),
    ] : []));
  }

  const openingHands = [[50, 24], [79, 50], [50, 76], [21, 50]];
  const openingPiles = [[61, 24], [79, 66], [39, 76], [21, 34]];
  const boardSlots = [[40, 49], [60, 49], [50, 57], [50, 37]];
  const handSize = 4;
  const playingEnds = .33;
  const pickupStarts = .55;
  const pickupEnds = .87;
  const openingRange = (progress, from, to) => Math.min(1, Math.max(0, (progress - from) / (to - from)));
  const openingEase = (p) => p * p * (3 - 2 * p);

  function setupOpening(view) {
    const hands = [];
    const piles = [];
    const captured = [0, 0, 0, 0];
    const played = [0, 0, 0, 0];
    const positions = new Map();
    for (const [seat, direction] of ["n", "e", "s", "w"].entries()) {
      const hand = document.createElement("div");
      hand.className = `sl-opening-hand sl-opening-hand--${direction}`;
      hand.dataset.slOpeningHand = String(seat);
      const backs = Array.from({length: handSize}, () => {
        const back = document.createElement("i");
        back.className = "sl-opening-back";
        return back;
      });
      hand.append(...backs);
      hands.push(backs);
      const pile = document.createElement("div");
      pile.className = `sl-opening-pile sl-opening-pile--${direction}`;
      pile.dataset.slOpeningPile = String(seat);
      piles.push(pile);
      view.append(hand, pile);
    }
    const layer = document.createElement("div");
    layer.className = "sl-opening-layer";
    view.append(layer);

    const moves = data.opening.map(({seat, card, take, table}) => {
      const occupied = new Set(table.map(value => positions.get(value)));
      const target = boardSlots.find(slot => !occupied.has(slot));
      positions.set(card, target);
      const board = [...table, card].map((value) => ({
        value,
        slot: positions.get(value),
        taken: take.includes(value) || (value === card && take.length > 0),
        enters: value === card,
      }));
      const move = {seat, board, played: [...played], captured: [...captured], takeCount: take.length ? take.length + 1 : 0};
      played[seat] += 1;
      captured[seat] += move.takeCount;
      return move;
    });
    return {hands, piles, layer, moves, nodes: [], turn: null};
  }

  const opening = setupOpening(openingView);

  function placeOpeningCard(card, from, to, phase, angle, scale) {
    const mix = (a, b) => a + (b - a) * phase;
    card.style.setProperty("--sl-x", `${mix(from[0], to[0])}%`);
    card.style.setProperty("--sl-y", `${mix(from[1], to[1])}%`);
    card.style.setProperty("--sl-rot", `${angle}deg`);
    card.style.setProperty("--sl-scale", String(scale));
  }

  function paintOpening(turn, progress) {
    const move = opening.moves[turn];
    const seat = move?.seat;
    const taking = Boolean(move?.takeCount && progress >= pickupStarts);
    const settled = progress >= pickupEnds;
    if (opening.turn !== turn) {
      opening.turn = turn;
      opening.nodes = (move?.board ?? []).map(({value}) => {
        const card = cardFace(value);
        card.classList.add("sl-opening-flight");
        card.dataset.slFlight = String(value);
        return card;
      });
      opening.layer.replaceChildren(...opening.nodes);
      highlightSeat(seat ?? null);
    }
    const phase = !move ? "ready" : progress < playingEnds ? "play" : !taking ? "table" : settled ? "settled" : "capture";
    if (openingView.dataset.slOpeningPhase !== phase) openingView.dataset.slOpeningPhase = phase;
    for (const [index, backs] of opening.hands.entries()) {
      const remaining = handSize - (move?.played[index] ?? 0) - Number(index === seat);
      for (const [backIndex, back] of backs.entries()) back.hidden = backIndex >= remaining;
      const count = (move?.captured[index] ?? 0) + (index === seat && settled ? move.takeCount : 0);
      if (opening.piles[index].dataset.count !== String(count)) opening.piles[index].dataset.count = String(count);
    }
    (move?.board ?? []).forEach(({slot, taken, enters}, i) => {
      const card = opening.nodes[i];
      card.hidden = taken && taking && settled;
      card.classList.toggle("sl-card--played", enters);
      card.classList.toggle("sl-card--take", taken && taking);
      if (card.hidden) return;
      if (taking && taken) {
        const p = openingEase(openingRange(progress, pickupStarts + (enters ? .035 : 0), pickupEnds));
        placeOpeningCard(card, slot, openingPiles[seat], p, (seat % 2 ? 17 : -14) * p, 1 - .5 * p);
      } else if (enters) {
        const p = openingEase(openingRange(progress, 0, playingEnds));
        placeOpeningCard(card, openingHands[seat], slot, p, (seat % 2 ? 20 : -12) * (1 - p), .52 + .48 * p);
      } else {
        placeOpeningCard(card, slot, slot, 1, 0, 1);
      }
    });
  }

  function showStory(title, caption) {
    select("match").textContent = title;
    select("move").textContent = caption;
  }

  function paintScene(time) {
    const zoomElapsed = Math.min(zoomDuration, Math.max(0, time - zoomStart));
    const cameraTime = reduceMotion.matches && zoomElapsed > 0 ? zoomDuration : zoomElapsed;
    for (const motion of zoomMotions) motion.currentTime = cameraTime;
    camera.toggleAttribute("data-remote", cameraTime >= zoomDuration * .34);
    camera.toggleAttribute("data-fleet-settled", Boolean(tables && cameraTime === zoomDuration));
    if (tables && time >= zoomStart) tables.render(time - zoomStart);

    const closeUp = time < zoomEnd;
    const turn = Math.max(-1, Math.min(data.opening.length - 1, Math.floor((time - firstMoveAt) / moveDuration)));
    const movingOut = closeUp && time >= zoomStart;
    openingView.hidden = !closeUp;
    if (closeUp) {
      const progress = movingOut || reduceMotion.matches ? 1 : openingRange(time, firstMoveAt + turn * moveDuration, firstMoveAt + (turn + 1) * moveDuration);
      paintOpening(turn, progress);
    }
    const position = closeUp ? 0 : Math.min(last, Math.floor((time - zoomEnd) / interval));
    const finished = time >= gameDuration;
    const progress = closeUp || finished || reduceMotion.matches ? 1 :
      Math.min(1, (time - zoomEnd - position * interval) / curveReveal);
    drawChart(position, progress);
    const state = finished ? "finish" : movingOut ? "zoom" : closeUp ? "turn-" + turn : "round-" + position;
    if (state === scene) return;

    const previousScene = scene;
    scene = state;
    root.dataset.slScene = state;
    root.toggleAttribute("data-sl-silent-moves", closeUp && !movingOut && turn >= 0);
    if (position !== index || !previousScene) paintRound(position);
    select("counter").hidden = !movingOut && closeUp;

    if (movingOut) {
      showStory(t("Sedici partite in parallelo"), t("Quattro giocatori per tavolo, con mani e mosse diverse."));
    } else if (closeUp) {
      select("cards").replaceChildren();
      showStory(t("Due squadre, quattro giocatori"), t("AI 1 e AI 3 (verdi) si allenano contro la versione precedente (AI 2 e AI 4)."));
    } else {
      const round = data.rounds[position];
      const move = round.match;
      if (move && (!finished || previousScene !== "round-" + last)) {
        // Rotate the example to keep the learning team in the AI 1 and AI 3 seats.
        const learner = (move.id - 1) % 2;
        paintTable(move, (move.turn - 1 - learner + 4) % 4);
      }
      if (finished) {
        showStory(t("Verso un bot imbattibile"), t("Il traguardo del progetto. Il grafico illustra la crescita possibile con l’allenamento."));
      } else {
        showStory(t("Sedici partite in parallelo"), t("I risultati delle partite cambiano la strategia. Ogni blocco aggiunge una tappa al grafico."));
      }
    }
  }

  function timecode(ms) {
    const seconds = Math.floor(ms / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  }

  function paintTimeline(time, panel) {
    if (transport) transport.update(time, duration, frame !== null);
    else {
      const address = String(Math.round(time));
      if (scrubber.value !== address) scrubber.value = address;
      scrubber.style.setProperty("--sl-progress", `${100 * time / duration}%`);
      previous.disabled = time <= 0;
      next.disabled = time >= duration;
    }
    const chapter = panel === "factory" ? "factory" : panel !== "game" ? "bridge" : time >= zoomStart ? "training" : "game";
    if (root.dataset.slChapter !== chapter) root.dataset.slChapter = chapter;
    const current = timecode(time);
    const total = timecode(duration);
    const key = `${current}/${chapter}`;
    if (!transport && key === timelineCopy) return;
    timelineCopy = key;
    const name = chapter === "factory" ? t("Gemello digitale") : chapter === "bridge" ? t("Dallo Scopone alla fabbrica") :
      chapter === "training" ? t("Partite in parallelo") : t("Partita di Scopone");
    const display = t("{elapsed} di {total} · {chapter}", {elapsed: current, total, chapter: name});
    if (transport) {
      const range = transport.range;
      if (range.getAttribute("aria-valuetext") !== display) range.setAttribute("aria-valuetext", display);
    } else {
      scrubTime.textContent = current + " / " + total;
      scrubber.setAttribute("aria-valuetext", display);
    }
  }

  function paintPlayback(time) {
    const panel = factory && time >= factoryStart ? "factory" :
      transition && time >= transitionStart ? "transition" : "game";
    const showGate = isApplicationGate(time);
    const transitionAge = time - transitionStart;
    const factoryAge = time - factoryStart;
    let blend = "";
    if (transition && !reduceMotion.matches) {
      if (panel === "transition" && transitionAge < entranceFade) blend = "enter";
      if (panel === "factory" && factoryAge < factoryFade) blend = "exit";
    }
    if (!blend) skipBlend = false;
    if (skipBlend) blend = "";
    const changedPanel = panel !== visiblePanel;
    const changedBlend = blend !== visibleBlend;
    if (changedPanel || changedBlend) {
      if (changedPanel && visiblePanel === "factory") factory.render(0);
      visiblePanel = panel;
      visibleBlend = blend;
      gameView.hidden = panel !== "game" && blend !== "enter";
      gameNote.hidden = gameView.hidden;
      transitionView.hidden = panel !== "transition" && blend !== "exit";
      transitionView.inert = panel !== "transition";
      factoryView.hidden = panel !== "factory";
      bridgeJump.hidden = panel === "game" || (!transition && panel === "factory");
      if (panel === "factory") {
        factoryJump.textContent = t("Torna alle partite");
        bridgeJump.textContent = t("Rivedi il collegamento");
      } else if (panel === "transition") {
        factoryJump.textContent = t("Vai al gemello digitale");
        bridgeJump.textContent = t("Torna alle partite");
      } else {
        scene = "";
      }
      if (blend) presentation.dataset.slBlend = blend;
      else {
        delete presentation.dataset.slBlend;
        presentation.style.removeProperty("--sl-blend");
        presentation.style.removeProperty("block-size");
      }
    }
    if (applicationGate.hidden === showGate) {
      applicationGate.hidden = !showGate;
      root.toggleAttribute("data-sl-application-paused", showGate);
    }
    const inertGame = panel !== "game" || showGate;
    if (gameView.inert !== inertGame) gameView.inert = inertGame;
    const hideActions = panel === "game";
    if (chapterActions.hidden !== hideActions) chapterActions.hidden = hideActions;
    if (panel === "game" || blend === "enter") paintScene(Math.min(time, gameDuration));
    if (panel === "transition" || blend === "exit") transition.render(transitionAge);
    if (panel === "factory") factory.render(factoryAge);
    if (panel !== "game") {
      root.removeAttribute("data-sl-silent-moves");
      if (root.dataset.slScene !== panel) root.dataset.slScene = panel;
    }
    if (blend) {
      const progress = openingEase(blend === "enter" ? transitionAge / entranceFade : factoryAge / factoryFade);
      if (changedBlend) stageHeights = blend === "enter"
        ? [gameView.offsetHeight, transitionView.offsetHeight] : [transitionView.offsetHeight, factoryView.offsetHeight];
      presentation.style.setProperty("--sl-blend", String(progress));
      presentation.style.blockSize = `${stageHeights[0] + (stageHeights[1] - stageHeights[0]) * progress}px`;
    }
    paintTimeline(time, panel);
  }

  function buttonState() {
    const playing = frame !== null;
    root.toggleAttribute("data-playing", playing);
    legacyPlay.setAttribute("aria-pressed", String(playing));
    select("label").textContent = playing
      ? t("Pausa video")
      : isApplicationGate(elapsed) ? t("Rivedi le partite")
        : elapsed > 0 && elapsed < duration
        ? t("Riprendi video")
        : t("Riproduci video");
    select("icon").setAttribute("d", playing ? "M9 5v14m6-14v14" : "M8 5v14l11-7z");
    transport?.update(elapsed, duration, playing);
  }

  function pause(resume = false) {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    resumeWhenVisible = resume;
    buttonState();
  }

  function tick(now) {
    elapsed = Math.min(playUntil, now - startedAt);
    paintPlayback(elapsed);
    if (elapsed < playUntil) frame = requestAnimationFrame(tick);
    else pause();
  }

  function play() {
    if (frame !== null) return;
    started = true;
    resumeWhenVisible = false;
    if (elapsed >= duration || isApplicationGate(elapsed)) {
      applicationUnlocked = false;
      elapsed = 0;
      paintPlayback(0);
    }
    playUntil = elapsed >= transitionStart ? duration : gameDuration;
    startedAt = performance.now() - elapsed;
    frame = requestAnimationFrame(tick);
    buttonState();
  }

  function canResume() {
    return elapsed < duration && !isApplicationGate(elapsed);
  }

  function seek(time, keepPlaying = false) {
    started = true;
    const legacyFocused = !transport && (scrubbedPointer !== null || document.activeElement === scrubber);
    const top = legacyFocused ? scrubber.getBoundingClientRect().top : null;
    const limit = factory && !applicationUnlocked ? gameDuration : duration;
    elapsed = Math.min(limit, Math.max(0, time));
    if (keepPlaying && frame !== null && canResume()) {
      playUntil = elapsed >= transitionStart ? duration : gameDuration;
      startedAt = performance.now() - elapsed;
    } else pause();
    skipBlend = true;
    paintPlayback(elapsed);
    if (top !== null) {
      const shift = scrubber.getBoundingClientRect().top - top;
      if (Math.abs(shift) > 1) window.scrollBy({top: shift, behavior: "instant"});
    }
  }

  legacyPlay.addEventListener("click", () => frame === null ? play() : pause());
  function jumpToChapter(time) {
    if (transport?.jumpTo) transport.jumpTo(time);
    else seek(time, true);
    root.scrollIntoView({block: "start", behavior: "instant"});
    const focus = transport?.element.querySelector("button") ?? legacyPlay;
    focus.focus({preventScroll: true});
  }

  continueApplication.addEventListener("click", () => {
    if (!isApplicationGate(elapsed)) return;
    applicationUnlocked = true;
    jumpToChapter(transitionStart);
    play();
  });
  factoryJump.addEventListener("click", () => {
    if (visiblePanel === "factory") jumpToChapter(0);
    else if (visiblePanel === "transition") jumpToChapter(factoryStart);
  });
  bridgeJump.addEventListener("click", () => {
    if (visiblePanel === "transition") jumpToChapter(0);
    else if (visiblePanel === "factory" && transition) jumpToChapter(transitionStart);
  });
  function setupLegacyTimeline() {
    scrubber.addEventListener("pointerdown", (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      scrubbedPointer = event.pointerId;
      resumeAfterScrub = frame !== null;
      pause();
    });
    function finishScrub(event) {
      if (event.pointerId !== scrubbedPointer) return;
      scrubbedPointer = null;
      if (event.type === "pointerup" && resumeAfterScrub && canResume()) {
        requestAnimationFrame(() => { if (!document.hidden && scrubbedPointer === null) play(); });
      }
      resumeAfterScrub = false;
    }
    window.addEventListener("pointerup", finishScrub);
    window.addEventListener("pointercancel", finishScrub);
    scrubber.addEventListener("input", () => seek(Number(scrubber.value), scrubbedPointer === null));
    const keyboardOffsets = {ArrowLeft: -1000, ArrowDown: -1000, ArrowRight: 1000, ArrowUp: 1000, PageDown: -skip, PageUp: skip};
    scrubber.addEventListener("keydown", (event) => {
      const offset = keyboardOffsets[event.key];
      if (offset === undefined) return;
      event.preventDefault();
      seek(elapsed + offset, true);
    });
    previous.addEventListener("click", () => seek(elapsed - skip, true));
    next.addEventListener("click", () => seek(elapsed + skip, true));

    scrubber.disabled = false;
  }

  transport = window.createProjectTimeline?.({
    root, after: presentation, duration, segmentAt: factory ? factoryStart : undefined,
    isPlaying: () => frame !== null,
    canResume,
    pause: () => pause(), play, seek,
  });
  if (transport) {
    legacyPlay.hidden = true;
    scrubber.closest(".sl-range-track").hidden = true;
    root.querySelector('label[for="scopone-tempo"]').hidden = true;
    scrubTime.hidden = true;
    previous.hidden = true;
    next.hidden = true;
    chapterActions.closest(".sl-controls").setAttribute("data-sl-chapter-controls", "");
  } else setupLegacyTimeline();

  legacyPlay.disabled = false;
  paintPlayback(0);
  buttonState();
  window.observeProjectPlayback?.(presentation, () => {
    if (!started || (resumeWhenVisible && elapsed < duration)) play();
  }, (reason) => {
    if (frame !== null) pause(reason !== "reduced-motion");
    else if (reason === "reduced-motion") resumeWhenVisible = false;
  });
})();
