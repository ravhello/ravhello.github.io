(() => {
  "use strict";

  const workflow = document.querySelector("[data-vtd-workflows]");
  const sale = workflow?.querySelector("[data-vts]");
  if (!sale) return;

  const t = window.InsightfullyI18n?.text ?? (key => key);
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = value => Math.max(0, Math.min(1, value));
  const ease = value => value * value * (3 - 2 * value);
  const flowButtons = [...workflow.querySelectorAll("[data-vtd-flow-choice]")];
  const flowDeck = workflow.querySelector("[data-vtd-flow-deck]");
  const views = Object.fromEntries([...flowDeck.children].map(element => [element.dataset.vtdFlowPanel, element]));
  const workspace = sale.querySelector("[data-vts-workspace]");
  const sceneDeck = sale.querySelector("[data-vts-scene-deck]");
  const scenes = [...sceneDeck.children];
  const chapters = [...sale.querySelectorAll("[data-vts-stage]")];
  const starts = [0, 9000, 18100, 29300, 37700, 52600, 59000];
  const duration = starts.at(-1);
  const receipts = [...sale.querySelectorAll("[data-vts-status]")];
  const camera = sale.querySelector("[data-vts-camera]");
  const title = sale.querySelector("[data-vts-title]");
  const description = sale.querySelector("[data-vts-description]");
  const price = sale.querySelector("[data-vts-price-destination]");
  const soldLabel = receipts.find(receipt => receipt.dataset.vtsStatus === "sold");
  const listedPrice = price.textContent.trim();
  const settledPrice = soldLabel.textContent.split("·").at(-1).trim();
  const animated = [...sale.querySelectorAll("[data-vts-at]")].map(node => ({
    node, at: Number(node.dataset.vtsAt), arrival: node.matches("[data-vts-destination], [data-vts-price-destination]"),
    rendered: null,
  }));
  const typing = [
    {node: title, text: title.textContent.trim(), start: 9900, length: 1550},
    {node: description, text: description.textContent.trim(), start: 11800, length: 2700},
  ];
  const photoViews = ["front", "back", "detail"];
  const shutters = [1300, 2800, 4300];
  const flights = photoViews.map((view, index) => {
    const tile = document.createElement("span");
    tile.className = "vts-flight vts-photo";
    tile.dataset.vtsView = view;
    return {
      tile,
      from: sale.querySelector(`[data-vts-source="${view}"]`),
      to: sale.querySelector(`[data-vts-destination="${view}"]`),
      start: 5900 + 530 * index,
      end: 6680 + 530 * index,
      photo: true,
    };
  });
  const priceFlight = document.createElement("span");
  priceFlight.className = "vts-flight vts-flight-price";
  priceFlight.textContent = listedPrice;
  flights.push({tile: priceFlight, from: sale.querySelector("[data-vts-price-source] strong"),
    to: price, start: 26100, end: 27180, photo: false, hideSource: true});
  const publishedPhoto = document.createElement("span");
  publishedPhoto.className = "vts-flight vts-photo";
  publishedPhoto.dataset.vtsView = "front";
  flights.push({tile: publishedPhoto, from: sale.querySelector('[data-vts-destination="front"]'),
    to: sale.querySelector("[data-vts-publish-photo]"), start: 33150, end: 34400, photo: false});
  for (const {tile} of flights) {
    tile.hidden = true;
    tile.setAttribute("aria-hidden", "true");
    workspace.append(tile);
  }

  let activeFlow = "buy";
  let flowBlend = null;
  let flowFrame = null;
  let followFrame = null;
  let elapsed = 0;
  let scene = 0;
  let sceneBlend = null;
  let timer = null;
  let startTime = null;
  let saleViewed = false;
  let resumeWhenVisible = false;
  let transport;

  function boxWithin(node, parent) {
    const box = node.getBoundingClientRect();
    return {x: box.left - parent.left, y: box.top - parent.top, width: box.width, height: box.height};
  }

  function renderFlights() {
    const parent = workspace.getBoundingClientRect();
    for (const flight of flights) {
      const {tile, from, to, start, end, photo} = flight;
      const inFlight = elapsed >= start && elapsed < end && !motion.matches && parent.width > 0;
      tile.hidden = !inFlight;
      if (photo) from.toggleAttribute("data-vts-sent", elapsed >= start);
      if (flight.hideSource) from.toggleAttribute("data-vts-sent", inFlight);
      if (!inFlight) {
        flight.bounds = null;
        continue;
      }
      if (!flight.bounds || flight.bounds.width !== parent.width) {
        flight.bounds = {from: boxWithin(from, parent), to: boxWithin(to, parent), width: parent.width};
      }
      const mix = ease(clamp((elapsed - start) / (end - start)));
      const point = name => flight.bounds.from[name] + (flight.bounds.to[name] - flight.bounds.from[name]) * mix;
      tile.style.transform = "translate(" + point("x") + "px, " + point("y") + "px)";
      tile.style.width = point("width") + "px";
      tile.style.height = point("height") + "px";
    }
  }

  function clearSceneBlend() {
    if (!sceneBlend) return;
    sceneBlend.outgoing.classList.remove("vts-scene-outgoing");
    sceneBlend.outgoing.hidden = true;
    sceneBlend.outgoing.inert = false;
    delete sceneDeck.dataset.vtsSceneSwitching;
    sceneDeck.style.removeProperty("height");
    sceneDeck.style.removeProperty("--vts-scene-mix");
    sceneBlend = null;
  }

  function showScene(next, natural) {
    clearSceneBlend();
    const outgoing = scenes[scene];
    const fade = natural && next === scene + 1 && !motion.matches;
    const from = fade ? sceneDeck.offsetHeight : 0;
    scene = next;
    scenes.forEach((element, index) => { element.hidden = index !== scene; });
    chapters.forEach((button, index) => button.setAttribute("aria-pressed", String(index === scene)));
    if (fade) {
      sceneBlend = {outgoing, from, to: sceneDeck.offsetHeight};
      outgoing.classList.add("vts-scene-outgoing");
      outgoing.inert = true;
      outgoing.hidden = false;
      sceneDeck.dataset.vtsSceneSwitching = "";
    }
  }

  function render() {
    for (const entry of animated) {
      const progress = motion.matches || entry.arrival ?
        Number(elapsed >= entry.at) : ease(clamp((elapsed - entry.at) / 490));
      const alpha = progress.toFixed(3);
      if (alpha !== entry.rendered) {
        entry.node.style.setProperty("--vts-entry", alpha);
        entry.node.toggleAttribute("data-vts-pending", progress === 0);
        entry.rendered = alpha;
      }
    }
    for (const {node, text, start, length} of typing) {
      const part = motion.matches ? Number(elapsed >= start) : clamp((elapsed - start) / length);
      const value = text.slice(0, Math.floor(part * text.length));
      if (node.textContent !== value) node.textContent = value;
    }
    const previousShot = shutters.findLastIndex(time => elapsed >= time);
    const flash = previousShot < 0 || motion.matches ? 0 : clamp(1 - (elapsed - shutters[previousShot]) / 185);
    camera.dataset.vtsView = photoViews[elapsed < 2280 ? 0 : elapsed < 3780 ? 1 : 2];
    workspace.style.setProperty("--vts-camera-flash", flash);
    workspace.style.setProperty("--vts-radar-angle", Math.max(0, elapsed - starts[2]) * .095 + "deg");
    const listingStatus = elapsed >= 52900 ? "sold" : elapsed >= 34400 ? "live" : elapsed >= 14800 ? "draft" : "";
    for (const receipt of receipts) {
      receipt.toggleAttribute("data-vts-current-status", receipt.dataset.vtsStatus === listingStatus);
    }
    const currentPrice = listingStatus === "sold" ? settledPrice : listedPrice;
    if (price.textContent !== currentPrice) price.textContent = currentPrice;
    renderFlights();
    if (sceneBlend) {
      const part = clamp((elapsed - starts[scene]) / 620);
      if (part === 1 || motion.matches) clearSceneBlend();
      else {
        const mix = ease(part);
        sceneDeck.style.setProperty("--vts-scene-mix", mix);
        sceneDeck.style.height = (sceneBlend.from + (sceneBlend.to - sceneBlend.from) * mix) + "px";
      }
    }
    transport?.update(elapsed, duration, timer !== null);
  }

  function stopSale() {
    if (timer !== null) cancelAnimationFrame(timer);
    timer = null;
    startTime = null;
    transport?.update(elapsed, duration, false);
  }

  function pauseSale() {
    cancelAnimationFrame(followFrame);
    followFrame = null;
    resumeWhenVisible = false;
    stopSale();
  }

  function frame(now) {
    if (startTime === null) startTime = now - elapsed;
    elapsed = Math.min(now - startTime, duration);
    const next = starts.findLastIndex((time, index) => index < scenes.length && time <= elapsed);
    if (next !== scene) showScene(next, true);
    render();
    if (elapsed < duration) timer = requestAnimationFrame(frame);
    else stopSale();
  }

  function playSale() {
    if (activeFlow !== "sell" || timer !== null) return;
    cancelAnimationFrame(followFrame);
    followFrame = null;
    saleViewed = true;
    resumeWhenVisible = false;
    if (elapsed >= duration) {
      elapsed = 0;
      showScene(0, false);
    }
    timer = requestAnimationFrame(frame);
    render();
  }

  function seek(time) {
    pauseSale();
    saleViewed = true;
    elapsed = Math.max(0, Math.min(time, duration));
    showScene(starts.findLastIndex((value, index) => index < scenes.length && value <= elapsed), false);
    render();
  }

  function clearFlowBlend() {
    if (!flowBlend) return;
    cancelAnimationFrame(flowFrame);
    flowBlend.outgoing.classList.remove("vtd-flow-outgoing");
    flowBlend.outgoing.hidden = true;
    flowBlend.outgoing.inert = false;
    delete flowDeck.dataset.vtdFlowSwitching;
    flowDeck.style.removeProperty("height");
    flowDeck.style.removeProperty("--vtd-flow-mix");
    flowBlend = null;
  }

  function startSaleInView() {
    if (activeFlow !== "sell" || motion.matches || document.hidden) return false;
    const area = (scene === 0 ? camera : workspace).getBoundingClientRect();
    const top = 60;
    const available = Math.min(window.innerHeight - top, area.height);
    const visible = Math.max(0, Math.min(window.innerHeight, area.bottom) - Math.max(top, area.top));
    if (available <= 0 || visible < available * .55) return false;
    playSale();
    return true;
  }

  function followSaleOpening() {
    if (startSaleInView()) return;
    workspace.scrollIntoView({block: "start", behavior: "smooth"});
    let startedAt;
    function waitForOpening(now) {
      followFrame = null;
      if (activeFlow !== "sell" || document.hidden || motion.matches || startSaleInView()) return;
      startedAt ??= now;
      if (now - startedAt < 1200) followFrame = requestAnimationFrame(waitForOpening);
    }
    followFrame = requestAnimationFrame(waitForOpening);
  }

  function switchFlow(next, followReplay = false) {
    if (next === activeFlow) return;
    clearFlowBlend();
    const outgoing = views[activeFlow];
    const focusWasInside = outgoing.contains(document.activeElement);
    const from = flowDeck.offsetHeight;
    if (activeFlow === "buy") workflow.dispatchEvent(new CustomEvent("vinted:pause-purchase"));
    else {
      pauseSale();
      clearSceneBlend();
    }
    outgoing.hidden = true;
    views[next].hidden = false;
    activeFlow = next;
    workflow.dataset.vtdActiveFlow = next;
    for (const button of flowButtons) {
      const selected = button.dataset.vtdFlowChoice === next;
      button.setAttribute("aria-pressed", String(selected));
      if (selected && focusWasInside) button.focus({preventScroll: true});
    }
    if (next === "sell") render();
    if (motion.matches) return;
    flowBlend = {outgoing, from, to: flowDeck.offsetHeight, start: null};
    outgoing.classList.add("vtd-flow-outgoing");
    outgoing.hidden = false;
    outgoing.inert = true;
    flowDeck.dataset.vtdFlowSwitching = "";
    flowDeck.style.height = from + "px";
    flowDeck.style.setProperty("--vtd-flow-mix", "0");
    function transition(now) {
      if (flowBlend.start === null) flowBlend.start = now;
      const part = clamp((now - flowBlend.start) / 860);
      const mix = ease(part);
      flowDeck.style.height = (flowBlend.from + (flowBlend.to - flowBlend.from) * mix) + "px";
      flowDeck.style.setProperty("--vtd-flow-mix", mix);
      if (part < 1 && !motion.matches) flowFrame = requestAnimationFrame(transition);
      else {
        clearFlowBlend();
        if (next === "sell" && elapsed < duration) {
          if (followReplay && elapsed === 0 && !motion.matches) followSaleOpening();
          else startSaleInView();
        }
      }
    }
    flowFrame = requestAnimationFrame(transition);
  }

  for (const button of flowButtons) {
    button.addEventListener("click", () => switchFlow(button.dataset.vtdFlowChoice));
  }
  workflow.addEventListener("vinted:purchase-finished", () => {
    if (activeFlow === "buy" && !document.hidden && !motion.matches) switchFlow("sell", true);
  });
  chapters.forEach((button, index) => button.addEventListener("click", () => transport?.jumpTo(starts[index])));
  transport = window.createProjectTimeline?.({
    root: sale, after: workspace, duration, isPlaying: () => timer !== null,
    pause: pauseSale, play: playSale, seek, canResume: () => activeFlow === "sell",
  });
  transport?.element.setAttribute("aria-label", t("Riproduzione della vendita"));
  render();
  window.observeProjectPlayback?.(workspace, () => {
    if (activeFlow === "sell" && !flowBlend && !followFrame && (!saleViewed || resumeWhenVisible)) startSaleInView();
  }, reason => {
    if (timer === null) return;
    resumeWhenVisible = reason !== "reduced-motion";
    stopSale();
    if (motion.matches) render();
  }, {startCoverage: .58});
})();
