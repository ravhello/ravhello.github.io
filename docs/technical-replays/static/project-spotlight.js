(() => {
  "use strict";

  const duration = 8200;
  const phaseTimes = [0, 1800, 3450, 5600];
  const t = (key, values = {}) =>
    window.InsightfullyI18n?.text(key, values) ??
    key.replace(/\{(\w+)\}/g, (part, name) => values[name] ?? part);

  function keywordScore(query, asset) {
    return query.tokens.reduce((score, token) => score + Number(asset.tokens.includes(token)), 0);
  }

  function orderAssets(catalog, query, useContext) {
    return [...catalog].sort((a, b) => score(b) - score(a) || a.index - b.index);

    function score(asset) {
      const keywords = keywordScore(query, asset);
      if (!useContext) return keywords;
      return keywords + 5 * Number(asset.context === query.context) +
        3 * Number(asset.subject === query.subject) + 2 * Number(asset.tone === query.tone);
    }
  }

  function getLane(container) {
    const gallery = container.querySelector("[data-sp-gallery]");
    const cards = new Map([...gallery.querySelectorAll("[data-sp-card]")].map(element => {
      const {spCard, spIndex, spTokens, spContext, spSubject, spTone} = element.dataset;
      return [spCard, {
        element, id: spCard, index: Number(spIndex), tokens: spTokens.split(" "),
        context: spContext, subject: spSubject, tone: spTone,
        control: element.querySelector("[data-sp-asset]"),
        label: field => element.querySelector("[data-sp-card-" + field + "]").textContent.trim(),
        rank: element.querySelector("[data-sp-rank]"),
        relevance: element.querySelector("[data-sp-relevance]"),
      }];
    }));
    return {
      container, gallery, cards, score: container.querySelector("[data-sp-score]"),
      typed: container.querySelector("[data-sp-typed]"), querySr: container.querySelector("[data-sp-query-sr]"),
      wait: container.querySelector("[data-sp-wait]"),
    };
  }

  function startSpotlight(root) {
    const destination = field => root.querySelector("[data-sp-" + field + "]");
    const viewport = destination("viewport");
    const playButton = destination("play");
    const playLabel = destination("play-label");
    const scrub = destination("scrub");
    const more = destination("more");
    const steps = [...root.querySelectorAll("[data-sp-step]")];
    const queries = [...root.querySelectorAll("[data-sp-query]")];
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const before = getLane(root.querySelector('[data-sp-lane="before"]'));
    const after = getLane(root.querySelector('[data-sp-lane="after"]'));
    const catalog = [...before.cards.values()];

    let query;
    let baseline;
    let ranked;
    let selected;
    let elapsed = 0;
    let phase = -1;
    let playback = "ready";
    let expanded = false;
    let lastTimestamp = null;
    let frame = 0;
    let transport;

    function useQuery(button) {
      const { spTokens, spContext, spSubject, spTone, spRelevant } = button.dataset;
      query = {
        caption: Array.from(button.textContent.trim()), tokens: spTokens.split(" "),
        context: spContext, subject: spSubject, tone: spTone, relevant: new Set(spRelevant.split(" ")),
      };
      baseline = orderAssets(catalog, query, false);
      ranked = orderAssets(catalog, query, true);
      before.querySr.textContent = button.textContent.trim();
      after.querySr.textContent = button.textContent.trim();
      queries.forEach(choice => choice.setAttribute("aria-pressed", String(choice === button)));
    }

    function placeCards(lane, order, count, animate) {
      const oldPositions = new Map();
      if (animate && !motion.matches) {
        for (const card of lane.cards.values()) {
          if (!card.element.hidden) oldPositions.set(card.id, card.element.getBoundingClientRect());
        }
      }
      const active = lane.gallery.contains(document.activeElement) ? document.activeElement : null;
      order.forEach((asset, index) => {
        const card = lane.cards.get(asset.id);
        if (lane.gallery.children[index] !== card.element) {
          lane.gallery.insertBefore(card.element, lane.gallery.children[index] ?? null);
        }
        card.element.hidden = index >= count;
        card.rank.textContent = String(index + 1).padStart(2, "0");
        const match = query.relevant.has(asset.id);
        card.relevance.dataset.spMatch = String(match);
        card.relevance.textContent = match ? t("Pertinente") : t("Solo il cappello");
      });
      if (active && document.activeElement !== active && !active.closest("[hidden]")) {
        active.focus({ preventScroll: true });
      }
      if (!animate || motion.matches) return;
      for (const card of lane.cards.values()) {
        if (card.element.hidden) continue;
        const old = oldPositions.get(card.id);
        const box = card.element.getBoundingClientRect();
        const transform = old
          ? "translate(" + (old.left - box.left) + "px, " + (old.top - box.top) + "px)"
          : "translateY(12px)";
        card.element.animate?.(
          [{ transform, opacity: old ? 1 : .15 }, { transform: "none", opacity: 1 }],
          { duration: 390, easing: "cubic-bezier(.22,.75,.22,1)" },
        );
      }
    }

    function showResults(lane, order, revealed) {
      lane.container.dataset.spRevealed = String(revealed);
      lane.gallery.setAttribute("aria-hidden", String(!revealed));
      lane.wait.hidden = revealed;
      const hits = order.slice(0, 2).filter(asset => query.relevant.has(asset.id)).length;
      lane.container.dataset.spHits = revealed ? String(hits) : "";
      lane.score.textContent = revealed ? hits + " / 2" : "—";
    }

    function describe(asset) {
      for (const lane of [before, after]) {
        for (const card of lane.cards.values()) card.control.setAttribute("aria-pressed", String(card.id === asset.id));
      }
      destination("title").textContent = asset.label("title");
      for (const field of ["context", "subject", "tone"]) {
        const fact = destination("fact-" + field);
        fact.textContent = asset.label(field);
        fact.dataset.match = String(asset[field] === query[field]);
      }
      const oldRank = baseline.indexOf(asset) + 1;
      const newRank = ranked.indexOf(asset) + 1;
      destination("position").textContent = phase < 3 || oldRank === newRank
        ? t("Posizione {rank}", { rank: phase < 3 ? oldRank : newRank })
        : t("Posizione {before} → {after}", { before: oldRank, after: newRank });

      destination("reason").textContent = query.relevant.has(asset.id)
        ? t("La foto mostra una persona che indossa un cappello rosso.")
        : t("I tag «cappello» e «rosso» corrispondono. Il cappello è fotografato da solo.");
    }

    function draw(nextPhase, { promote = false, animate = false } = {}) {
      phase = nextPhase;
      root.dataset.spPhase = String(phase);
      placeCards(before, baseline, 2, false);
      placeCards(after, phase === 3 ? ranked : baseline, expanded ? catalog.length : 2, animate && phase === 3);
      showResults(before, baseline, phase > 0);
      showResults(after, ranked, phase === 3);
      before.container.dataset.spTyping = String(phase === 0);
      after.container.dataset.spTyping = String(phase === 2);
      more.hidden = phase !== 3;
      more.textContent = expanded ? t("Mostra solo i primi due") : t("Mostra tutte le immagini");
      more.setAttribute("aria-expanded", String(expanded));
      const notes = [
        t("In entrambe le barre compare la stessa ricerca."),
        t("Le parole «cappello» e «rosso» portano in cima due foto del cappello da solo."),
        t("La seconda ricerca considera anche la persona che indossa il cappello."),
        t("Le prime due foto mostrano persone che indossano un cappello rosso."),
      ];
      destination("note").textContent = notes[phase];
      steps.forEach((button, index) => button.setAttribute("aria-pressed", String(index === phase)));
      if (promote || !selected) selected = phase === 3 ? ranked[0] : baseline[0];
      describe(selected);
    }

    function syncProgress() {
      scrub.value = String(Math.round(elapsed / 100) * 100);
      scrub.setAttribute("aria-valuetext", steps[phase].textContent);
      updateTyping(before, 120, 1520);
      updateTyping(after, 3580, 5280);
      transport?.update(elapsed, duration, playback === "running");
    }

    function updateTyping(lane, start, end) {
      const fraction = Math.max(0, Math.min(1, (elapsed - start) / (end - start)));
      const characters = Math.floor(query.caption.length * fraction);
      const typed = query.caption.slice(0, characters).join("");
      if (typed !== lane.typed.textContent) lane.typed.textContent = typed;
    }

    function setPlayback(state) {
      playback = state;
      root.dataset.spPlaying = String(state === "running");
      playLabel.textContent = state === "running" ? t("Metti in pausa")
        : (state === "viewport" || state === "paused") && elapsed > 0 ? t("Riprendi replay")
          : t("Avvia replay");
      transport?.update(elapsed, duration, state === "running");
    }

    function halt(state) {
      if (frame) window.cancelAnimationFrame(frame);
      frame = 0;
      lastTimestamp = null;
      setPlayback(state);
    }

    function phaseFor(time) {
      if (time >= phaseTimes[3]) return 3;
      if (time >= phaseTimes[2]) return 2;
      if (time >= phaseTimes[1]) return 1;
      return 0;
    }

    function tick(now) {
      if (playback !== "running") return;
      if (lastTimestamp !== null) elapsed = Math.min(duration, elapsed + now - lastTimestamp);
      lastTimestamp = now;
      const next = phaseFor(elapsed);
      if (next !== phase) draw(next, { promote: true, animate: true });
      syncProgress();
      if (elapsed < duration) frame = window.requestAnimationFrame(tick);
      else halt("finished");
    }

    function play() {
      if (playback === "running") {
        halt("paused");
        return;
      }
      if (motion.matches) {
        seek(duration);
        return;
      }
      if (elapsed >= duration || (playback === "manual" && !transport)) {
        elapsed = 0;
        expanded = false;
        draw(0, { promote: true });
        syncProgress();
      }
      setPlayback("running");
      lastTimestamp = null;
      frame = window.requestAnimationFrame(tick);
    }

    function seek(time, preserveSelection = false) {
      elapsed = Math.max(0, Math.min(time, duration));
      halt(preserveSelection ? "paused" : "manual");
      const next = phaseFor(elapsed);
      if (!preserveSelection && next < 3) expanded = false;
      draw(next, { promote: !preserveSelection });
      syncProgress();
    }

    playButton.disabled = false;
    scrub.disabled = false;
    playButton.addEventListener("click", play);
    scrub.addEventListener("input", () => seek(Number(scrub.value)));
    more.addEventListener("click", () => {
      halt("manual");
      expanded = !expanded;
      draw(3);
    });

    queries.forEach(button => {
      button.disabled = false;
      button.addEventListener("click", () => {
        useQuery(button);
        seek(motion.matches ? duration : 0);
        if (!motion.matches) play();
      });
    });
    steps.forEach((button, index) => {
      button.disabled = false;
      button.addEventListener("click", () => {
        if (transport) transport.jumpTo(phaseTimes[index]);
        else seek(phaseTimes[index]);
      });
    });
    for (const lane of [before, after]) {
      for (const card of lane.cards.values()) {
        card.control.disabled = false;
        card.control.addEventListener("click", () => {
          halt("manual");
          selected = before.cards.get(card.id);
          describe(selected);
        });
      }
    }

    transport = window.createProjectTimeline?.({
      root, after: viewport, duration,
      isPlaying: () => playback === "running",
      pause: () => halt("paused"),
      play: () => { if (playback !== "running") play(); },
      seek: (time) => seek(time, true),
    });
    if (transport) {
      playButton.hidden = true;
      scrub.closest(".sp-scrub").hidden = true;
    }
    useQuery(queries[0]);
    if (motion.matches) elapsed = duration;
    draw(phaseFor(elapsed), { promote: true });
    syncProgress();
    window.observeProjectPlayback?.(viewport, () => {
      if (playback === "ready" || playback === "viewport") play();
    }, reason => {
      if (playback === "running") halt(reason === "reduced-motion" ? "paused" : "viewport");
    });
  }

  for (const demo of document.querySelectorAll("[data-spotlight-demo]")) startSpotlight(demo);
})();
