(() => {
  "use strict";

  const feedsStage = 0;
  const matchStage = 1;
  const introStage = 2;
  const compareStage = 3;
  const stakesStage = 4;
  const finalStage = 5;
  const marketMatchBridgeTiming = Object.freeze({
    detachAt: 180,
    unfoldAt: 540,
    courtRevealAt: 2020,
    duration: 2720,
  });
  const archiveGroupLandings = Object.freeze([1470, 2470, 3470, 4470]);
  const marketArchiveBridgeDuration = 4750;
  const compareArrival = 1850;
  const handoffDuration = 1420;
  const alertDeliveryTiming = { duration: 2460, receivedAt: 940, leavesInboxAt: 1410, attachedAt: 2050 };
  const arrivals = [0, marketArchiveBridgeDuration, marketMatchBridgeTiming.duration, compareArrival, handoffDuration, alertDeliveryTiming.duration];
  const durations = [5800, 5600, 7000, 4150, 8750, 7100].map((time, index) => time + arrivals[index]);
  const starts = [0];
  for (const duration of durations) starts.push(starts.at(-1) + duration);
  const replayDuration = starts.pop();
  const scanStartsAt = 380;
  const scanInterval = 620;
  const scanReadTime = 180;
  const comparisonReveals = [0, 220, 440, 960];
  const splitStart = 650;
  const splitEnd = 2260;
  const blueWinsAt = 4300;
  const orangeWinsAt = 6500;
  const alertReadyAt = 7520;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const flightTime = 850;
  const matchLaunches = { "a-event": 1050, "b-event": 1340, "a-time": 1860, "b-time": 2220 };
  const matchReadyAt = matchLaunches["b-time"] + flightTime + 160;
  const fields = [...Object.keys(matchLaunches), "a-price", "b-price"];
  const reviewAt = 1100;
  const updateSeenAt = 2450;
  const updateLaunchAt = 2750;
  const updateTravel = 730;
  const updatedAt = updateLaunchAt + updateTravel;
  const recalculatedAt = updatedAt + 820;

  function setData(element, key, value) {
    if (element.dataset[key] !== value) element.dataset[key] = value;
  }

  function createMarketArchiveBridge(root, reducedMotion) {
    const document = root.ownerDocument;
    const view = document.defaultView;
    const easing = "cubic-bezier(.36, 0, .24, 1)";
    const duration = marketArchiveBridgeDuration;
    const stripTravel = 460;
    const storage = () => root.querySelector(".market-scan-storage");
    let captured = null;
    let active = null;

    function cancel() {
      captured = null;
      const run = active;
      active = null;
      run?.animations.forEach((animation) => animation.cancel());
      run?.layer.remove();
      delete root.dataset.marketArchiveBridge;
    }

    function center(element) {
      if (!element) return null;
      const { left, top, width, height } = element.getBoundingClientRect();
      return [left, top, width, height].every(Number.isFinite) && width > 0 && height > 0
        ? { x: left + width / 2, y: top + height / 2 }
        : null;
    }

    function inView() {
      const { top, bottom, left, right } = root.getBoundingClientRect();
      return bottom > 4 && top < view.innerHeight - 4 && right > 4 && left < view.innerWidth - 4;
    }

    function visibleCenter(element) {
      return element && view.getComputedStyle(element).visibility === "visible" ? center(element) : null;
    }

    function capture() {
      cancel();
      if (reducedMotion.matches || typeof view.Element.prototype.animate !== "function" || !inView()) return false;
      const slots = new Map([...root.querySelectorAll("[data-market-scan-slot]")].map((slot) => [
        slot.dataset.marketScanSlot, { name: slot.textContent.trim(), point: visibleCenter(slot) },
      ]));
      const aliases = [...root.querySelectorAll("[data-market-scan-source]")].flatMap((source) => {
        const key = source.dataset.marketScanSource;
        return [...source.querySelectorAll("[data-market-scan-event]")].map((row) => ({
          key,
          event: row.dataset.marketScanEvent,
          label: row.querySelector(".market-scan-event-label")?.textContent.trim(),
          slot: slots.get(key),
        }));
      });
      if (aliases.length !== archiveGroupLandings.length * 3 ||
          aliases.some(({ label, event, slot }) => !label || !event || !slot?.name)) return false;
      captured = { aliases, strip: visibleCenter(storage()), scrollX: view.scrollX, scrollY: view.scrollY };
      root.dataset.marketArchiveBridge = "true";
      return true;
    }

    function play() {
      const data = captured;
      captured = null;
      if (!data) return Promise.resolve(false);
      if (reducedMotion.matches || !inView()) {
        cancel();
        return Promise.resolve(false);
      }

      const shift = (point) => point && {
        x: point.x + data.scrollX - view.scrollX,
        y: point.y + data.scrollY - view.scrollY,
      };
      const currentSlots = new Map([...root.querySelectorAll("[data-market-scan-slot]")].map((slot) => [
        slot.dataset.marketScanSlot, slot,
      ]));
      const groups = [...root.querySelectorAll("[data-market-catalogue-match][data-market-event-id]")].map((row) => {
        const name = row.querySelector(".market-catalogue-event");
        const parts = data.aliases.filter(({ event }) => event === row.dataset.marketEventId).map((alias) => {
          const badge = row.querySelector(`[data-market-group-source="${alias.key}"]`);
          const sourceSlot = currentSlots.get(alias.key);
          return { ...alias, sourceSlot, badge, target: center(badge),
            departure: visibleCenter(sourceSlot) ?? shift(alias.slot.point) };
        });
        // These destination labels can be visibility:hidden until the catalogue clock lands.
        return { name, target: center(name), parts };
      });
      if (groups.length !== archiveGroupLandings.length || groups.some(({ target, parts }) =>
        !target || parts.length !== 3 || parts.some(({ departure, target: badge }) => !departure || !badge))) {
        cancel();
        return Promise.resolve(false);
      }

      const layer = document.createElement("div");
      layer.className = "market-archive-transfer";
      layer.setAttribute("aria-hidden", "true");
      root.append(layer);
      const run = { layer, animations: [], settlements: [] };
      active = run;
      const bounds = layer.getBoundingClientRect();
      const strip = storage();
      const oldStrip = shift(data.strip);
      const newStrip = visibleCenter(strip);
      const movingStrip = oldStrip && newStrip && oldStrip.y > 0 && oldStrip.y < view.innerHeight &&
        oldStrip.x > 0 && oldStrip.x < view.innerWidth &&
        (Math.abs(oldStrip.x - newStrip.x) > 1 || Math.abs(oldStrip.y - newStrip.y) > 1);
      const compact = bounds.width < 525 || view.innerWidth < 570;
      const edge = 81;
      const left = Math.max(bounds.left, 0) + edge;
      const right = Math.max(left, Math.min(bounds.right, view.innerWidth) - edge);
      const clampX = (x) => Math.min(Math.max(x, left), right);
      const clampY = (y) => Math.min(Math.max(y, bounds.top + 15), bounds.bottom - 15);
      const pulseTimes = new Map();

      function frame(at, opacity, point, scale = 1) {
        const keyframe = { offset: at / duration, opacity, easing };
        if (point) keyframe.transform = `translate(${point.x - bounds.left}px, ${point.y - bounds.top}px) translate(-50%, -50%) scale(${scale})`;
        return keyframe;
      }

      function animate(element, frames) {
        const animation = element.animate(frames, { duration, fill: "both" });
        run.animations.push(animation);
        run.settlements.push(animation.finished.then(() => true, () => false));
      }

      function makeToken({ key, label, slot }) {
        const token = document.createElement("span");
        token.className = "market-archive-token";
        token.dataset.marketArchiveSource = key;
        const site = document.createElement("b");
        site.textContent = slot.name;
        const text = document.createElement("span");
        text.textContent = label;
        token.append(site, text);
        layer.append(token);
        return token;
      }

      function reveal(element, land) {
        animate(element, [frame(0, 0), frame(land - 27, 0),
          frame(land + 135, 1), frame(duration, 1)]);
      }

      try {
        if (movingStrip) {
          animate(strip, [
            { offset: 0, easing, transform: `translate(${oldStrip.x - newStrip.x}px, ${oldStrip.y - newStrip.y}px)` },
            { offset: stripTravel / duration, transform: "none" },
            { offset: 1, transform: "none" },
          ]);
        }

        groups.forEach(({ name, target, parts }, groupIndex) => {
          const land = archiveGroupLandings[groupIndex];
          const start = groupIndex ? archiveGroupLandings[groupIndex - 1] + 85 : stripTravel + 65;
          const archive = {
            x: parts.reduce((sum, item) => sum + item.departure.x, 0) / parts.length,
            y: parts.reduce((sum, item) => sum + item.departure.y, 0) / parts.length,
          };
          const columnGap = Math.min(168, (right - left) / 2);
          const centerX = Math.min(Math.max(archive.x, left + columnGap), right - columnGap);
          const stackTop = Math.min(archive.y + 38, view.innerHeight - 97);
          parts.forEach((part, index) => {
            const begin = start + index * 36;
            const travel = land - begin;
            const offset = index - 1;
            const origin = part.departure;
            const spread = {
              x: compact ? clampX(archive.x) : centerX + offset * columnGap,
              y: clampY(compact ? stackTop + index * 26 : archive.y + 70),
            };
            const fold = { x: clampX(target.x + offset * 37), y: clampY(target.y + offset * 13) };
            const token = makeToken(part);
            animate(token, [
              frame(0, 0, origin, .58), frame(begin, 0, origin, .58),
              frame(begin + travel * .17, .9, { x: origin.x, y: origin.y + 17 }, .82),
              frame(begin + travel * .36, 1, spread), frame(begin + travel * .64, 1, spread),
              frame(begin + travel * .89, .93, fold, .85), frame(land + 72, 0, part.target, .4),
              frame(duration, 0, part.target, .4),
            ]);
            if (part.sourceSlot) {
              const timings = pulseTimes.get(part.sourceSlot) ?? [];
              timings.push(begin);
              pulseTimes.set(part.sourceSlot, timings);
            }
            reveal(part.badge, land);
          });
          reveal(name, land);
        });
        for (const [slot, starts] of pulseTimes) {
          const light = (at, brightness) => ({ offset: at / duration, filter: `brightness(${brightness})` });
          animate(slot, [light(0, 1), ...starts.flatMap((at) => [
            light(at - 45, 1), light(at + 85, 1.48), light(at + 320, 1),
          ]), light(duration, 1)]);
        }
      } catch {
        cancel();
        return Promise.resolve(false);
      }

      return Promise.all(run.settlements).then((finished) => {
        if (active !== run) return false;
        cancel();
        return finished.every(Boolean);
      });
    }

    return { capture, play, cancel };
  }

  function createMarketMatchBridge(root, reducedMotion) {
    const document = root.ownerDocument;
    const view = document.defaultView;
    const { detachAt, unfoldAt, courtRevealAt, duration } = marketMatchBridgeTiming;
    const tones = ["blue", "orange"];
    const easing = "cubic-bezier(.36, 0, .24, 1)";
    const paintKeys = ["backgroundColor", "backgroundImage", "borderColor", "borderRadius",
      "borderStyle", "borderWidth", "boxShadow"];
    const typeKeys = ["color", "fontFamily", "fontSize", "fontWeight", "lineHeight"];
    let captured = null;
    let active = null;

    function cancel() {
      captured = null;
      const run = active;
      active = null;
      run?.animations.forEach((animation) => animation.cancel());
      run?.layer.remove();
      delete root.dataset.marketMatchBridge;
    }

    function snapshot(element, keys, text = null) {
      if (!element) return null;
      const css = view.getComputedStyle(element);
      if (css.visibility !== "visible") return null;
      const { left, top, width, height } = element.getBoundingClientRect();
      if (![left, top, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return null;
      return {
        rect: { left, top, width, height },
        style: Object.fromEntries(keys.map((key) => [key, css[key]])),
        text,
      };
    }

    function label(element, badge = false) {
      const text = element?.textContent.trim();
      if (!text) return null;
      return snapshot(element, badge ? [...typeKeys, ...paintKeys] : typeKeys, text);
    }

    function inView() {
      const { top, bottom, left, right } = root.getBoundingClientRect();
      return bottom > 4 && top < view.innerHeight - 4 && right > 4 && left < view.innerWidth - 4;
    }

    function capture() {
      cancel();
      if (reducedMotion.matches || typeof view.Element.prototype.animate !== "function" || !inView()) return false;
      const row = root.querySelector('[data-market-catalogue-match][data-market-event-id="marta-sofia"]');
      const original = snapshot(row, paintKeys);
      const names = tones.map((tone) => label(row?.querySelector(`.market-catalogue-player-${tone}`)));
      if (!original || names.some((name) => !name)) return false;

      const catalogue = row.closest("[data-market-catalogue]");
      const badgeSelector = "[data-market-group-source] .market-catalogue-source-name";
      const badges = [...row.querySelectorAll(badgeSelector)].map((badge) => label(badge, true)).filter(Boolean);
      const event = row.querySelector(".market-catalogue-event");
      const separator = label(event?.querySelector(".market-catalogue-player-separator, [aria-hidden='true']"));
      const settledRows = [...catalogue?.querySelectorAll('[data-market-catalogue-match][data-market-matched="true"]') ?? []]
        .filter((other) => other !== row);
      const context = [
        snapshot(catalogue?.querySelector(":scope > .market-inner"), paintKeys),
        label(catalogue?.querySelector(".market-catalogue-label-matches")),
        label(catalogue?.querySelector("[data-market-catalogue-matched]")),
        ...settledRows.flatMap((other) => [
          snapshot(other, paintKeys),
          label(other.querySelector(".market-catalogue-event")),
          ...[...other.querySelectorAll(badgeSelector)].map((badge) => label(badge, true)),
        ]),
      ].filter(Boolean);
      captured = { original, names, badges, separator, context, scrollX: view.scrollX, scrollY: view.scrollY };
      root.dataset.marketMatchBridge = "true";
      return true;
    }

    function play() {
      const data = captured;
      captured = null;
      if (!data) return Promise.resolve(false);
      const opening = root.querySelector(".market-opening");
      const court = opening?.querySelector(".market-court");
      const destination = snapshot(court, paintKeys);
      const players = tones.map((tone) => court?.querySelector(`.market-player-${tone} > span`));
      const landing = players.map((player) => label(player));
      if (reducedMotion.matches || !inView() || !destination ||
          landing.some((name, index) => !name || name.text !== data.names[index].text)) {
        cancel();
        return Promise.resolve(false);
      }

      const layer = document.createElement("div");
      layer.className = "market-row-court-bridge";
      layer.setAttribute("aria-hidden", "true");
      root.append(layer);
      const run = { layer, animations: [], settlements: [] };
      active = run;
      const origin = layer.getBoundingClientRect();
      const shift = (rect) => ({ ...rect, left: rect.left + data.scrollX - view.scrollX,
        top: rect.top + data.scrollY - view.scrollY });
      const start = shift(data.original.rect);
      const finish = destination.rect;
      const formerBottom = Math.max(start.top + start.height, ...data.context.map((piece) => {
        const rect = shift(piece.rect);
        return rect.top + rect.height;
      }));
      layer.style.setProperty("--market-row-court-overhang", `${Math.max(0, Math.ceil(formerBottom - origin.bottom))}px`);
      const approach = (before, after) => ({
        left: before.left + .17 * (after.left - before.left),
        top: before.top + .17 * (after.top - before.top),
        width: before.width + .17 * (after.width - before.width),
        height: before.height + .17 * (after.height - before.height),
      });

      function place(rect) {
        return {
          transform: `translate(${rect.left - origin.left}px, ${rect.top - origin.top}px)`,
          width: `${rect.width}px`, height: `${rect.height}px`,
        };
      }

      function create(parent, className, piece = null, fixed = null) {
        const element = document.createElement("span");
        element.className = className;
        if (piece?.text) element.textContent = piece.text;
        if (piece) Object.assign(element.style, piece.style);
        if (fixed) Object.assign(element.style, place(fixed));
        parent.append(element);
        return element;
      }

      function frame(at, values) {
        return { offset: at / duration, easing, ...values };
      }

      function animate(element, frames) {
        const animation = element.animate(frames, { duration, fill: "both" });
        run.animations.push(animation);
        run.settlements.push(animation.finished.then(() => true, () => false));
      }

      function fade(element, first, last, before, after) {
        animate(element, [frame(0, { opacity: before }), frame(first, { opacity: before }),
          frame(last, { opacity: after }), frame(duration, { opacity: after })]);
      }

      try {
        const ghost = create(layer, "market-row-court-ghost");
        data.context.forEach((piece) => create(ghost,
          piece.text ? `market-row-court-glyph${piece.style.borderStyle ? " market-row-court-badge" : ""}` : "market-row-court-shape",
          piece, shift(piece.rect)));
        fade(ghost, unfoldAt, 1100, 1, 0);

        const panel = create(layer, "market-row-court-panel");
        const rowSurface = create(panel, "market-row-court-surface", data.original);
        const courtSurface = create(panel, "market-row-court-surface market-row-court-field", destination);
        animate(panel, [
          frame(0, { ...place(start), opacity: 1 }), frame(detachAt, { ...place(start), opacity: 1 }),
          frame(unfoldAt, { ...place(approach(start, finish)), opacity: 1 }),
          frame(courtRevealAt, { ...place(finish), opacity: 1 }),
          frame(2480, { ...place(finish), opacity: 0 }), frame(duration, { ...place(finish), opacity: 0 }),
        ]);
        fade(rowSurface, unfoldAt, 1230, 1, 0);
        fade(courtSurface, unfoldAt, 1230, 0, 1);
        fade(opening, courtRevealAt, 2480, 0, 1);

        const annotations = create(layer, "market-row-court-ghost");
        [...data.badges, data.separator].filter(Boolean).forEach((piece) =>
          create(annotations, "market-row-court-glyph market-row-court-badge", piece, shift(piece.rect)));
        const away = approach(start, finish);
        animate(annotations, [
          frame(0, { opacity: 1, transform: "none" }), frame(detachAt, { opacity: 1, transform: "none" }),
          frame(unfoldAt, { opacity: 0, transform: `translate(${away.left - start.left}px, ${away.top - start.top}px)` }),
          frame(duration, { opacity: 0 }),
        ]);

        tones.forEach((tone, index) => {
          const from = data.names[index];
          const to = landing[index];
          const name = create(layer, `market-row-court-glyph market-row-court-player market-row-court-player-${tone}`, from);
          const first = place(shift(from.rect));
          const rest = { ...place(to.rect), fontSize: to.style.fontSize, fontWeight: to.style.fontWeight };
          animate(name, [
            frame(0, { ...first, fontSize: from.style.fontSize, fontWeight: from.style.fontWeight, opacity: 1 }),
            frame(detachAt, { ...first, fontSize: from.style.fontSize, fontWeight: from.style.fontWeight, opacity: 1 }),
            frame(unfoldAt, { ...place(approach(shift(from.rect), to.rect)), fontSize: from.style.fontSize, fontWeight: from.style.fontWeight, opacity: 1 }),
            frame(2200, { ...rest, opacity: 1 }), frame(2540, { ...rest, opacity: 0 }),
            frame(duration, { ...rest, opacity: 0 }),
          ]);
          fade(players[index], 2200, 2540, 0, 1);
        });
      } catch {
        cancel();
        return Promise.resolve(false);
      }

      return Promise.all(run.settlements).then((finished) => {
        if (active !== run) return false;
        cancel();
        return finished.every(Boolean);
      });
    }

    return { capture, play, cancel };
  }

  function createMarketHandoff(root, reducedMotion, duration) {
    const view = root.ownerDocument.defaultView;
    const easing = "cubic-bezier(.32, 0, .24, 1)";
    const openingCourt = ".market-opening .market-court";
    const stakesCourt = ".market-intro .market-court";
    const winner = ".market-intro .market-player-";
    const outcome = (side) => `[data-market-outcome-odds="${side}"]`;
    const ticket = (player) => `[data-market-ticket="${player}"] .market-ticket-label`;
    const stakes = [
      { from: ".market-forecast-a .market-forecast-marta .market-forecast-odds",
        to: [outcome("a"), ticket("blue")], via: ticket("blue"), tone: "blue" },
      { from: ".market-forecast-b .market-forecast-sofia .market-forecast-odds",
        to: [outcome("b"), ticket("orange")], via: ticket("orange"), tone: "orange" },
    ];
    const correction = [
      { from: [outcome("b"), ticket("orange")], value: outcome("b"),
        to: [".market-ops-before"], tone: "orange" },
      { from: ".market-signal-open .market-margin", to: [".market-ops-previous-margin"], tone: "margin" },
      { from: winner + "blue", value: winner + "blue > span", to: [".market-ops-match > :first-child"], tone: "blue" },
      { from: winner + "orange", value: winner + "orange > span", to: [".market-ops-match > :last-child"], tone: "orange" },
    ];
    let captured;
    let active;
    const query = (selector) => root.querySelector(selector);
    const position = (rect) => rect && ({
      x: rect.left + rect.width * .5, y: rect.top + rect.height * .5,
      width: rect.width, height: rect.height,
    });
    const point = (selector) => {
      const element = query(selector);
      if (!element || view.getComputedStyle(element).visibility !== "visible") return null;
      const rect = element.getBoundingClientRect();
      return rect.width && rect.height && rect.right > 0 && rect.left < view.innerWidth &&
        rect.bottom > 4 && rect.top < view.innerHeight - 4 ? position(rect) : null;
    };

    function cancel() {
      captured = null;
      const run = active;
      active = null;
      run?.animations.forEach((animation) => animation.cancel());
      run?.layer.remove();
      delete root.dataset.marketHandoff;
    }

    function capture(kind) {
      cancel();
      if (reducedMotion.matches || typeof view.Element.prototype.animate !== "function") return false;
      const pairs = kind === "stakes" ? stakes : correction;
      const transfers = pairs.flatMap(({ from, value, ...target }) => {
        const selectors = Array.isArray(from) ? from : [from];
        const origin = selectors.map(point).find(Boolean);
        const text = query(value ?? selectors[0])?.textContent.trim();
        return origin && text ? [{ ...target, origin, text }] : [];
      });
      const court = kind === "stakes" ? point(openingCourt) : null;
      if (!transfers.length && !court) return false;
      captured = { kind, transfers, court, scrollX: view.scrollX, scrollY: view.scrollY };
      root.dataset.marketHandoff = kind;
      return true;
    }

    function play() {
      if (!captured) return;
      const { kind, transfers, court, scrollX, scrollY } = captured;
      captured = null;
      const layer = root.ownerDocument.createElement("div");
      layer.className = "market-handoff";
      layer.setAttribute("aria-hidden", "true");
      root.append(layer);
      const run = { layer, animations: [], settlements: [] };
      active = run;
      const bounds = layer.getBoundingClientRect();
      const shiftX = scrollX - view.scrollX;
      const shiftY = scrollY - view.scrollY;
      const move = (point, scale = 1) =>
        `translate(${point.x - bounds.left}px, ${point.y - bounds.top}px) translate(-50%, -50%) scale(${scale})`;
      const animate = (element, frames) => {
        const animation = element.animate(frames, { duration, fill: "both", easing });
        run.animations.push(animation);
        run.settlements.push(animation.finished.catch(() => {}));
      };

      try {
        const panels = kind === "stakes" ? [".market-ticket-track", ".market-reveal[data-market-range='4:4']"] : [".market-ops"];
        for (const selector of panels) {
          const panel = query(selector);
          if (panel) animate(panel, [
            { opacity: 0, offset: 0 }, { opacity: 0, offset: .12 }, { opacity: 1, offset: .84 }, { opacity: 1 },
          ]);
        }

        const courtTarget = court && point(stakesCourt);
        if (courtTarget) animate(query(stakesCourt), [
          { transform: `translate(${court.x + shiftX - courtTarget.x}px, ${court.y + shiftY - courtTarget.y}px) scale(${court.width / courtTarget.width}, ${court.height / courtTarget.height})` },
          { transform: "none", offset: .78 }, { transform: "none" },
        ]);

        for (const { to, via, origin, text, tone } of transfers) {
          const selector = to.find((candidate) => point(candidate));
          if (!selector) continue;
          const destination = point(selector);
          const waypoint = via && selector !== via ? point(via) : null;
          const token = root.ownerDocument.createElement("span");
          token.className = `market-handoff-token market-handoff-${tone}`;
          token.textContent = text;
          layer.append(token);

          const from = { x: origin.x + shiftX, y: origin.y + shiftY };
          const hint = waypoint ? [{ transform: move(waypoint), opacity: 1, offset: .46 }] : [];
          animate(token, [
            { transform: move(from), opacity: 1 },
            { transform: move(from), opacity: 1, offset: .08 },
            ...hint,
            { transform: move(destination), opacity: 1, offset: .78 },
            { transform: move(destination, .96), opacity: 0, offset: .98 },
            { transform: move(destination, .96), opacity: 0 },
          ]);
          if (selector !== via) animate(query(selector), [
            { opacity: 0 }, { opacity: 0, offset: .77 }, { opacity: 1, offset: .97 }, { opacity: 1 },
          ]);
        }
      } catch {
        cancel();
        return;
      }

      void Promise.all(run.settlements).then(() => {
        if (active === run) cancel();
      });
    }

    return { capture, play, cancel };
  }

  function setText(element, value) {
    if (element && element.textContent !== value) element.textContent = value;
  }

  const marketCourtCollapseDuration = 1650;

  function createMarketCourtCollapse(root, reducedMotion) {
    const document = root.ownerDocument;
    const view = document.defaultView;
    const easing = "cubic-bezier(.36, 0, .24, 1)";
    const duration = marketCourtCollapseDuration;
    const landAt = 1410;
    const swapAt = 1630;
    const decorations = ".market-tennis-ball, .market-runner, .market-court-mark";
    const rallyProperties = ["--market-ball-x", "--market-ball-y", "--market-racket"];
    const tones = ["blue", "orange"];
    let captured = null;
    let active = null;

    function cancel() {
      captured = null;
      const run = active;
      active = null;
      run?.animations.forEach((animation) => animation.cancel());
      run?.layer.remove();
      delete root.dataset.marketCourtCollapse;
    }

    function measure(element) {
      if (!element || view.getComputedStyle(element).visibility !== "visible") return null;
      const { left, top, width, height } = element.getBoundingClientRect();
      return [left, top, width, height].every(Number.isFinite) && width > 0 && height > 0
        ? { left, top, width, height } : null;
    }

    function inView() {
      const { top, bottom, left, right } = root.getBoundingClientRect();
      return bottom > 4 && top < view.innerHeight - 4 && right > 4 && left < view.innerWidth - 4;
    }

    function scene() {
      const opening = root.querySelector(".market-opening");
      const court = opening?.querySelector(".market-court");
      const rect = measure(court);
      if (!rect) return null;
      const names = tones.map((tone) => {
        const chip = court.querySelector(`.market-player-${tone}`);
        const name = chip?.querySelector(":scope > span");
        const box = measure(chip);
        return box && measure(name) ? { chip, box, text: name.textContent.trim() } : null;
      });
      return names.every((name) => name?.text) ? { opening, court, rect, names } : null;
    }

    function visualCopy(element) {
      const clone = element.cloneNode(true);
      clone.removeAttribute("id");
      clone.removeAttribute("role");
      clone.querySelectorAll("[id]").forEach((child) => child.removeAttribute("id"));
      return clone;
    }

    function capture() {
      cancel();
      if (reducedMotion.matches || typeof view.Element.prototype.animate !== "function" || !inView()) return false;
      const source = scene();
      if (!source) return false;
      const surface = visualCopy(source.court);
      surface.classList.add("market-court-collapse-surface");
      surface.querySelectorAll(".market-player").forEach((player) => player.remove());
      const effects = [...source.court.querySelectorAll(decorations)]
        .map((element) => Number.parseFloat(view.getComputedStyle(element).opacity) || 0);
      const chips = source.names.map(({ chip }) => {
        const copy = visualCopy(chip);
        copy.classList.add("market-court-collapse-player");
        return copy;
      });
      captured = { source, surface, effects, chips, scrollX: view.scrollX, scrollY: view.scrollY,
        rally: source.opening.dataset.marketRally, shot: source.opening.dataset.marketShot,
        properties: rallyProperties.map((property) => [property, source.opening.style.getPropertyValue(property)]) };
      root.dataset.marketCourtCollapse = "true";
      return true;
    }

    function play() {
      const data = captured;
      captured = null;
      if (!data) return Promise.resolve(false);
      const target = scene();
      if (reducedMotion.matches || !inView() || target?.court !== data.source.court ||
          target.names.some((name, index) => name.text !== data.source.names[index].text)) {
        cancel();
        return Promise.resolve(false);
      }

      const layer = document.createElement("div");
      layer.className = "market-court-collapse-layer";
      layer.setAttribute("aria-hidden", "true");
      if (data.rally) layer.dataset.marketRally = data.rally;
      if (data.shot) layer.dataset.marketShot = data.shot;
      data.properties.forEach(([property, value]) => { if (value) layer.style.setProperty(property, value); });
      layer.append(data.surface, ...data.chips);
      root.append(layer);
      const run = { layer, animations: [], settlements: [] };
      active = run;
      const origin = layer.getBoundingClientRect();
      const shift = (rect) => ({ ...rect, left: rect.left + data.scrollX - view.scrollX,
        top: rect.top + data.scrollY - view.scrollY });
      const start = shift(data.source.rect);
      const overhang = Math.max(0, Math.ceil(start.top + start.height - origin.bottom));
      if (overhang) layer.style.setProperty("--market-court-collapse-overhang", `${overhang}px`);
      const place = (rect) => ({
        transform: `translate(${rect.left - origin.left}px, ${rect.top - origin.top}px)`,
        width: `${rect.width}px`, height: `${rect.height}px`,
      });
      const frame = (at, values) => ({ offset: at / duration, easing, ...values });

      function animate(element, frames) {
        const animation = element.animate(frames, { duration, fill: "both" });
        run.animations.push(animation);
        run.settlements.push(animation.finished.then(() => true, () => false));
      }

      function contract(element, before, after) {
        const end = place(after);
        animate(element, [
          frame(0, { ...place(before), opacity: 1 }), frame(landAt, { ...end, opacity: 1 }),
          frame(swapAt, { ...end, opacity: 0 }), frame(duration, { ...end, opacity: 0 }),
        ]);
      }

      try {
        contract(data.surface, start, target.rect);
        data.chips.forEach((chip, index) => contract(chip, shift(data.source.names[index].box), target.names[index].box));
        [...data.surface.querySelectorAll(decorations)].forEach((effect, index) => {
          const opacity = data.effects[index];
          if (opacity <= 0) return;
          animate(effect, [
            frame(0, { opacity }), frame(150, { opacity }),
            frame(780, { opacity: 0 }), frame(duration, { opacity: 0 }),
          ]);
        });
        animate(target.court, [
          frame(0, { opacity: 0 }), frame(landAt, { opacity: 0 }),
          frame(swapAt, { opacity: 1 }), frame(duration, { opacity: 1 }),
        ]);
      } catch {
        cancel();
        return Promise.resolve(false);
      }

      return Promise.all(run.settlements).then((finished) => {
        if (active !== run) return false;
        cancel();
        return finished.every(Boolean);
      });
    }

    return { capture, play, cancel };
  }

  function createMarketForecastTransfer(root, reducedMotion) {
    const view = root.ownerDocument.defaultView;
    const selector = ".market-forecast .market-forecast-odds";
    const delay = 260;
    const duration = 1450;
    let captured = null;
    let activeAnimations = [];

    function cancel() {
      captured = null;
      const animations = activeAnimations;
      activeAnimations = [];
      for (const animation of animations) animation.cancel();
    }

    function canAnimate() {
      return root.isConnected && !reducedMotion.matches && typeof view?.Element?.prototype.animate === "function";
    }

    function measure(chip) {
      if (!chip.isConnected) return null;
      const { left, right, top, bottom, width, height } = chip.getBoundingClientRect();
      const style = view.getComputedStyle(chip);
      if (style.visibility !== "visible" || Number(style.opacity) === 0 || width <= 0 || height <= 0 ||
          ![left, right, top, bottom, width, height].every(Number.isFinite)) return null;

      return {
        x: (left + right) / 2 + view.scrollX,
        y: (top + bottom) / 2 + view.scrollY,
        width,
        height,
        inViewport: right > 0 && left < view.innerWidth && bottom > 0 && top < view.innerHeight,
      };
    }

    function capture() {
      cancel();
      if (root.dataset.marketStage !== "2" || !canAnimate()) return false;
      const chips = [...root.querySelectorAll(selector)];
      if (chips.length !== 4) return false;

      const samples = chips.map((chip) => ({ chip, from: measure(chip), odds: true }));
      if (samples.some(({ from }) => !from) || !samples.some(({ from }) => from.inViewport)) return false;
      const mirroredFields = root.querySelectorAll(".market-forecast-b li > :is(strong:first-child, .market-forecast-estimate)");
      for (const chip of mirroredFields) {
        const from = measure(chip);
        if (from) samples.push({ chip, from, odds: false });
      }
      captured = samples;
      return true;
    }

    function play() {
      const samples = captured;
      captured = null;
      if (!samples || root.dataset.marketStage !== "3" || !canAnimate()) return Promise.resolve(false);

      // Take all resting rectangles before any chip applies its inverse transform.
      const targets = samples.map((sample) => ({ ...sample, to: measure(sample.chip) }));
      if (targets.some(({ odds, to }) => odds && !to)) return Promise.resolve(false);

      const scale = (ratio) => Math.min(1.09, Math.max(.91, ratio));
      const motions = [];
      for (const { chip, from, to, odds } of targets) {
        if (!to || (!from.inViewport && !to.inViewport)) continue;
        const x = from.x - to.x;
        const y = from.y - to.y;
        const sx = odds ? scale(from.width / to.width) : 1;
        const sy = odds ? scale(from.height / to.height) : 1;
        if (Math.abs(x) < .5 && Math.abs(y) < .5 && Math.abs(1 - sx) < .01 && Math.abs(1 - sy) < .01) continue;
        const crossing = odds && x > 36
          ? [{ transform: `translate(${x * .44}px, ${y * .44 - 9}px)`, offset: .62 }]
          : [];
        motions.push({ chip, frames: [
          { transform: `translate(${x}px, ${y}px) scale(${sx}, ${sy})` },
          ...crossing,
          { transform: "none" },
        ] });
      }
      if (!motions.length) return Promise.resolve(false);

      const animations = [];
      activeAnimations = animations;
      try {
        for (const { chip, frames } of motions) {
          animations.push(chip.animate(frames, {
            duration,
            delay,
            easing: "cubic-bezier(.36, 0, .24, 1)",
            fill: "backwards",
          }));
        }
      } catch {
        for (const animation of animations) void animation.finished.catch(() => {});
        cancel();
        return Promise.resolve(false);
      }

      return Promise.all(animations.map((animation) => animation.finished.then(() => true, () => false))).then((results) => {
        if (activeAnimations !== animations) return false;
        activeAnimations = [];
        return results.every(Boolean);
      });
    }

    return { capture, play, cancel };
  }

  function createMarketAlertDelivery(root, reducedMotion) {
    const page = root.ownerDocument;
    const view = page.defaultView;
    const { duration, receivedAt, leavesInboxAt, attachedAt } = alertDeliveryTiming;
    const ease = "cubic-bezier(.36, 0, .24, 1)";
    let departure = null;
    let flight = null;

    function cancel() {
      departure = null;
      const run = flight;
      flight = null;
      run?.animation?.cancel();
      run?.layer.remove();
      delete root.dataset.marketDeliveryMotion;
    }

    function locate(selector) {
      const node = root.querySelector(selector);
      if (!node || view.getComputedStyle(node).visibility !== "visible") return null;
      const { left, top, width, height } = node.getBoundingClientRect();
      if (width <= 0 || height <= 0 || ![left, top, width, height].every(Number.isFinite)) return null;
      return {
        x: left + width / 2 + view.scrollX,
        y: top + height / 2 + view.scrollY,
        onScreen: left < view.innerWidth && left + width > 0 && top < view.innerHeight && top + height > 0,
      };
    }

    function capture() {
      cancel();
      if (reducedMotion.matches || typeof view?.Element?.prototype.animate !== "function") return false;
      const sender = locate("[data-market-alert-sender]");
      if (!sender?.onScreen) return false;
      departure = sender;
      root.dataset.marketDeliveryMotion = "true";
      return true;
    }

    function play() {
      const sender = departure;
      departure = null;
      const inbox = locate("[data-market-alert-inbox]");
      const quote = locate("[data-market-alert-quote]");
      if (reducedMotion.matches || !sender || !inbox || !quote) {
        cancel();
        return Promise.resolve(false);
      }

      const layer = page.createElement("div");
      layer.className = "market-delivery-layer";
      layer.setAttribute("aria-hidden", "true");
      const packet = page.createElement("span");
      packet.className = "market-delivery-packet";
      const icon = page.createElement("span");
      icon.className = "market-delivery-icon";
      packet.append(icon);
      layer.append(packet);
      root.append(layer);

      const run = { layer, animation: null };
      flight = run;
      const bounds = layer.getBoundingClientRect();
      const originX = bounds.left + view.scrollX;
      const originY = bounds.top + view.scrollY;
      function frame(at, point, opacity, scale) {
        return {
          offset: at / duration,
          easing: ease,
          opacity,
          transform: `translate(${point.x - originX}px, ${point.y - originY}px) translate(-50%, -50%) scale(${scale})`,
        };
      }
      const bend = {
        x: sender.x + (inbox.x - sender.x) * .55,
        y: sender.y + (inbox.y - sender.y) * .38 - 12,
      };

      try {
        run.animation = packet.animate([
          frame(0, sender, 0, .62),
          frame(110, sender, 1, 1),
          frame(250, sender, 1, 1),
          frame(535, bend, 1, 1),
          frame(receivedAt, inbox, 1, 1),
          frame(leavesInboxAt, inbox, 1, 1),
          frame(attachedAt, quote, 1, .83),
          frame(duration - 100, quote, 0, .67),
          frame(duration, quote, 0, .67),
        ], { duration, fill: "both" });
      } catch {
        cancel();
        return Promise.resolve(false);
      }
      return run.animation.finished.then(() => true, () => false).then((finished) => {
        if (flight !== run) return false;
        cancel();
        return finished;
      });
    }

    return { capture, play, cancel, active: () => Boolean(departure || flight) };
  }

  for (const root of document.querySelectorAll("[data-market-demo]")) {
    const opening = root.querySelector("[data-market-opening]");
    const fixture = root.querySelector("[data-market-fixture-lists]");
    const scanner = root.querySelector("[data-market-scanner]");
    const archiveCount = scanner?.querySelector("[data-market-scan-stored-count]");
    const scanLabels = Object.fromEntries([...scanner?.querySelectorAll("[data-market-scan-copy]") ?? []]
      .map((label) => [label.dataset.marketScanCopy, label.textContent.trim()]));
    const sources = [...scanner?.querySelectorAll("[data-market-scan-source]") ?? []].map((element) => {
      const key = element.dataset.marketScanSource;
      return {
        element,
        status: element.querySelector("[data-market-scan-status]"),
        count: element.querySelectorAll("[data-market-scan-quote]").length,
        slot: scanner.querySelector(`[data-market-scan-slot="${key}"]`),
      };
    });
    const catalogue = root.querySelector("[data-market-catalogue]");
    const matchedCount = catalogue?.querySelector("[data-market-catalogue-matched]");
    const signalCount = catalogue?.querySelector("[data-market-catalogue-signals]");
    const matches = [...catalogue?.querySelectorAll("[data-market-catalogue-match]") ?? []];
    const intro = root.querySelector("[data-market-intro]");
    const controls = root.querySelector("[data-market-controls]");
    const playButton = root.querySelector("[data-market-replay]");
    const playLabel = playButton?.querySelector("[data-market-play-label]");
    const announcement = root.querySelector("[data-market-announcement]");
    const steps = [...root.querySelectorAll("[data-market-step]")];
    const labels = Object.fromEntries([...root.querySelectorAll("[data-market-labels] [data-market-label]")]
      .map((label) => [label.dataset.marketLabel, label.textContent.trim()]));
    const regions = [...root.querySelectorAll("[data-market-range]")].map((element) => {
      const [first, last] = element.dataset.marketRange.split(":").map(Number);
      const excluded = element.dataset.marketExcept?.split(",").map(Number) ?? [];
      return { element, first, last, excluded };
    });

    if (!opening || !intro || !fixture || !controls || !playLabel || !announcement || !regions.length ||
        steps.length !== durations.length ||
        steps.some((button, index) => Number(button.dataset.marketStep) !== index) ||
        !labels.play || !labels.pause || !labels.replay) continue;

    const titles = steps.map((button, index) =>
      root.querySelector(`[data-market-message="${index}"] h5`)?.textContent.trim() ||
      button.textContent.trim()
    );
    const overlay = root.querySelector("[data-market-flights]");
    const visibleText = (element) => element?.textContent.replace(/\s+/g, " ").trim() ?? "";

    function makeFlight(from, to, side, value) {
      if (!from || !to || !overlay) return null;
      const originValue = from.querySelector("[data-market-update-value]") ?? from;
      const target = to.querySelector("[data-market-packet-value], strong") ?? to;
      const input = value ?? visibleText(originValue);
      const output = value ?? visibleText(target);
      const packet = document.createElement("span");
      packet.className = `market-packet market-packet-${side}`;
      packet.textContent = input;
      packet.setAttribute("aria-hidden", "true");
      packet.hidden = true;
      overlay.append(packet);
      return { from, target, packet, side, input, output };
    }

    const scannerFlights = sources.map(({ element, slot }) =>
      makeFlight(element.querySelector(".market-scan-source-head > strong"), slot, "a", visibleText(slot))
    );
    const transfers = fields.flatMap((field) => {
      const to = root.querySelector('[data-market-to="' + field + '"]');
      if (!to) return [];
      const start = matchLaunches[field];
      const from = fixture.querySelector('[data-market-fixture-field="' + field + '"]');
      return [{ to, start, flight: makeFlight(from, to, field[0]) }];
    });
    const newQuote = makeFlight(root.querySelector("[data-market-update-from]"),
      root.querySelector("[data-market-update-to]"), "b");
    const updatedText = labels.updated || visibleText(newQuote?.from);
    const recalculatedText = labels.recalculated || visibleText(root.querySelector(".market-signal-closed"));

    let stage = 0;
    let elapsed = 0;
    let previousFrame = null;
    let frame;
    let mode = "idle";
    let allowAutoplay = true;
    let complete = false;
    const archiveBridge = createMarketArchiveBridge(root, reducedMotion);
    const matchBridge = createMarketMatchBridge(root, reducedMotion);
    const handoff = createMarketHandoff(root, reducedMotion, handoffDuration);
    const delivery = createMarketAlertDelivery(root, reducedMotion);
    const courtCollapse = createMarketCourtCollapse(root, reducedMotion);
    const forecastTransfer = createMarketForecastTransfer(root, reducedMotion);
    let comparisonRun = 0;
    const compareBridge = {
      capture() {
        const court = courtCollapse.capture();
        const forecasts = forecastTransfer.capture();
        if (!court && !forecasts) return false;
        root.dataset.marketCompareBridge = "true";
        return true;
      },
      play() {
        const run = ++comparisonRun;
        return Promise.allSettled([courtCollapse.play(), forecastTransfer.play()]).then(() => {
          if (run === comparisonRun) delete root.dataset.marketCompareBridge;
        });
      },
      cancel() {
        comparisonRun += 1;
        courtCollapse.cancel();
        forecastTransfer.cancel();
        delete root.dataset.marketCompareBridge;
      },
    };
    const sceneTime = () => Math.max(0, elapsed - arrivals[stage]);
    let transport;

    function announce(text) {
      if (text) announcement.textContent = text;
    }

    function renderPlayback() {
      const playing = mode !== "idle";
      setData(root, "marketPlaying", String(playing));
      playLabel.textContent = labels[playing ? "pause" : complete ? "replay" : "play"];
      playButton.hidden = Boolean(transport) || reducedMotion.matches;
      updateTransport();
    }

    function updateTransport() {
      transport?.update(starts[stage] + elapsed, replayDuration, mode !== "idle");
    }

    function hideFlight(flight) {
      if (!flight || flight.packet.hidden) return;
      flight.packet.hidden = true;
      setData(flight.from, "marketMoving", "no");
    }

    function drawFlights(active) {
      if (!active.length) return;
      const bounds = overlay.getBoundingClientRect();
      if (!bounds.width || !bounds.height) {
        for (const { flight } of active) hideFlight(flight);
        return;
      }

      function center(rect) {
        return {
          x: rect.left + rect.width / 2 - bounds.left,
          y: rect.top + rect.height / 2 - bounds.top,
        };
      }

      const points = active.map(({ flight, progress }) => {
        const source = flight.from.getBoundingClientRect();
        const target = flight.target.getBoundingClientRect();
        const from = center(source);
        const to = center(target);
        const slow = progress * progress * (3 - 2 * progress);
        const arc = Math.sin(Math.PI * progress);
        return {
          flight,
          valid: source.width && target.width && source.height && target.height,
          x: from.x + (to.x - from.x) * slow + arc * (flight.side === "a" ? -12 : 12),
          y: from.y + (to.y - from.y) * slow - arc * 16,
          opacity: Math.min(1, progress * 12, (1 - progress) * 15),
          displayValue: progress < 0.78 ? flight.input : flight.output,
        };
      });

      for (const { flight, valid, x, y, opacity, displayValue } of points) {
        if (!valid) {
          hideFlight(flight);
          continue;
        }
        if (flight.packet.textContent !== displayValue) flight.packet.textContent = displayValue;
        flight.packet.hidden = false;
        setData(flight.from, "marketMoving", "yes");
        flight.packet.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
        flight.packet.style.opacity = String(opacity);
      }
    }

    function renderScanner(active) {
      const ingesting = stage === feedsStage;
      if (!ingesting && stage !== matchStage) {
        scannerFlights.forEach(hideFlight);
        return;
      }
      let storedQuotes = 0;
      sources.forEach(({ element, status, count, slot }, index) => {
        const startsAt = scanStartsAt + index * scanInterval;
        const state = !ingesting || reducedMotion.matches || elapsed >= startsAt + scanInterval ? "stored"
          : elapsed >= startsAt ? "scanning" : "pending";
        setData(element, "marketScanState", state);
        if (slot) setData(slot, "marketScanState", state);
        if (scanLabels[state]) setText(status, scanLabels[state]);
        if (state === "stored") storedQuotes += count;

        const flight = scannerFlights[index];
        const progress = (elapsed - startsAt - scanReadTime) / (scanInterval - scanReadTime);
        if (flight && state === "scanning" && mode !== "idle" && progress >= 0) active.push({ flight, progress });
        else hideFlight(flight);
      });
      setText(archiveCount, String(storedQuotes));
    }

    function renderCatalogue() {
      const comparing = stage === compareStage;
      const comparisonReady = comparing && elapsed >= arrivals[compareStage];
      if (stage < matchStage || stage > compareStage) return;
      let matched = 0;
      let signals = 0;
      let settled = 0;
      matches.forEach((element, index) => {
        const isMatched = reducedMotion.matches || stage > matchStage || elapsed >= archiveGroupLandings[index];
        const checked = comparing && (reducedMotion.matches || (comparisonReady && sceneTime() >= comparisonReveals[index]));
        setData(element, "marketMatched", String(isMatched));
        setData(element, "marketChecked", String(checked));
        if (isMatched) matched += 1;
        if (checked) {
          settled += 1;
          if (element.dataset.marketMatchResult === "signal") signals += 1;
        }
      });
      setText(matchedCount, String(matched));
      setText(signalCount, `${signals} / ${matches.length}`);
      setData(root, "marketCatalogueReady", String(!comparing || settled === matches.length));
    }

    function renderFixtures(speak) {
      const time = sceneTime();
      const matchPhase = stage !== matchStage ? "waiting"
        : reducedMotion.matches || time >= matchReadyAt ? "complete"
        : elapsed < arrivals[matchStage] ? "waiting"
        : time >= 1800 ? "aligned"
        : "found";
      const changed = root.dataset.marketMatchPhase !== matchPhase;
      setData(root, "marketMatchPhase", matchPhase);
      if (speak && changed && matchPhase === "complete") announce(labels.matched);
    }

    function renderOpening() {
      const compact = stage !== introStage || elapsed >= durations[introStage];
      setData(opening, "marketCourtCompact", String(compact));
      if (compact) {
        setData(opening, "marketForecastPhase", "both");
        setData(opening, "marketRally", "idle");
        return;
      }

      const still = reducedMotion.matches || mode === "idle" || elapsed < arrivals[introStage];
      const showForecasts = reducedMotion.matches || (mode === "idle" && elapsed >= arrivals[introStage]);
      const forecastPhase = showForecasts || sceneTime() >= 3100 ? "both" : sceneTime() >= 1330 ? "first" : "waiting";
      setData(opening, "marketForecastPhase", forecastPhase);
      setData(opening, "marketRally", still ? "idle" : "playing");
      if (still) return;

      const rallyTime = sceneTime();
      const strike = Math.floor(rallyTime / 1000);
      const flight = (rallyTime % 1000) / 1000;
      const toOrange = strike % 2 === 0;
      const fromLane = toOrange ? 24 : 76;
      const toLane = toOrange ? 76 : 24;
      const pathY = strike % 4 < 2 ? 55 : 44;
      const x = fromLane + (toLane - fromLane) * flight;
      const y = pathY - Math.sin(Math.PI * flight) * 21;
      setData(opening, "marketShot", toOrange ? "blue" : "orange");
      opening.style.setProperty("--market-ball-x", x.toFixed(2) + "%");
      opening.style.setProperty("--market-ball-y", y.toFixed(2) + "%");
      opening.style.setProperty("--market-racket", Math.round(Math.sin(Math.PI * flight) * 37) + "deg");
    }

    function renderIntro(speak) {
      if (stage !== stakesStage) return;
      if (reducedMotion.matches) {
        setData(intro, "marketIntroPhase", "bets");
        return;
      }

      const time = sceneTime();
      const phase = time >= orangeWinsAt ? "orange"
        : time >= blueWinsAt ? "blue"
        : time >= splitEnd ? "bets"
        : time >= splitStart ? "split"
        : "ready";
      const changed = intro.dataset.marketIntroPhase !== phase;
      setData(intro, "marketIntroPhase", phase);

      if (phase === "split") {
        const t = (time - splitStart) / (splitEnd - splitStart);
        const eased = 1 - (1 - t) ** 2;
        intro.style.setProperty("--market-split", eased.toFixed(3));
      }

      if (speak && changed && phase === "blue") announce(labels.introBlue);
      if (speak && changed && phase === "orange") announce(labels.introOrange);
    }

    function renderVisuals(speak = false) {
      renderCatalogue();
      renderFixtures(speak);
      renderOpening();
      renderIntro(speak);
      const noMotion = reducedMotion.matches;
      const active = [];
      renderScanner(active);
      for (const { to, start, flight } of transfers) {
        const progress = (sceneTime() - start) / flightTime;
        const filled = stage >= compareStage || (stage === matchStage && start !== undefined && (noMotion || progress >= 1));
        setData(to, "marketFilled", filled ? "yes" : "no");
        if (flight && !noMotion && stage === matchStage && progress >= 0 && progress < 1) {
          active.push({ flight, progress });
        } else {
          hideFlight(flight);
        }
      }

      const time = sceneTime();
      const isUpdate = stage === finalStage;
      const updated = isUpdate && (noMotion || time >= updatedAt);
      const recalculated = isUpdate && (noMotion || time >= recalculatedAt);
      const outgoing = stage === stakesStage && !noMotion && time >= alertReadyAt;
      const delivering = isUpdate && delivery.active();
      const transit = delivering && elapsed < alertDeliveryTiming.attachedAt;
      const phase = outgoing ? "leaving" : !isUpdate || updated ? "idle" : !transit ? "attached"
        : elapsed >= alertDeliveryTiming.receivedAt ? "received" : "leaving";
      const delivered = isUpdate && (root.dataset.marketDeliverySeen === "true" || delivering);
      const justReceived = phase === "received" && root.dataset.marketDeliveryPhase !== phase;
      setData(root, "marketAlertOutgoing", String(outgoing));
      setData(root, "marketDeliveryPhase", phase);
      setData(root, "marketDeliverySeen", String(delivered));
      const reviewing = isUpdate && !recalculated && time >= reviewAt;
      const reviewStarted = reviewing && root.dataset.marketOpsReview !== "true";
      const changed = updated && root.dataset.marketUpdated !== "true";
      const settled = recalculated && root.dataset.marketRecalculated !== "true";
      setData(root, "marketOpsReview", String(reviewing));
      setData(root, "marketUpdateSeen", String(isUpdate && (noMotion || time >= updateSeenAt)));
      setData(root, "marketUpdated", String(updated));
      setData(root, "marketRecalculated", String(recalculated));

      const updateProgress = (time - updateLaunchAt) / updateTravel;
      if (newQuote && isUpdate && !noMotion && updateProgress >= 0 && updateProgress < 1) {
        active.push({ flight: newQuote, progress: updateProgress });
      } else {
        hideFlight(newQuote);
      }
      drawFlights(active);

      if (speak && settled) announce(recalculatedText);
      else if (speak && changed) announce(updatedText);
      else if (speak && reviewStarted) announce(visibleText(root.querySelector("[data-market-ops-review-label]")));
      else if (speak && justReceived) announce(visibleText(root.querySelector("[data-market-ops-received-label]")));
    }

    function cancelHandoffs() {
      archiveBridge.cancel();
      matchBridge.cancel();
      compareBridge.cancel();
      handoff.cancel();
      delivery.cancel();
    }

    function showStage(index, speak = false, initialElapsed = 0) {
      cancelHandoffs();
      let bridge;
      if (speak && index === stage + 1 && !reducedMotion.matches) {
        if (stage === feedsStage && archiveBridge.capture()) bridge = archiveBridge;
        if (stage === matchStage && matchBridge.capture()) bridge = matchBridge;
        if (stage === introStage && compareBridge.capture()) bridge = compareBridge;
        if (stage === compareStage && handoff.capture("stakes")) bridge = handoff;
        if (stage === stakesStage) {
          if (delivery.capture()) bridge = delivery;
          else if (handoff.capture("correction")) bridge = handoff;
        }
      }
      stage = index;
      elapsed = bridge || !speak ? initialElapsed : Math.max(initialElapsed, arrivals[index]);
      setData(root, "marketStage", String(index));

      for (const { element, first, last, excluded } of regions) {
        const visible = index >= first && index <= last && !excluded.includes(index);
        setData(element, "marketVisible", String(visible));
        element.inert = !visible;
        if (visible) element.removeAttribute("aria-hidden");
        else element.setAttribute("aria-hidden", "true");
      }

      steps.forEach((button, position) => {
        if (position === index) button.setAttribute("aria-current", "step");
        else button.removeAttribute("aria-current");
      });

      if (speak) announce(titles[index]);
      renderVisuals();
      renderPlayback();
      if (bridge) void bridge.play();
    }

    function pause() {
      window.cancelAnimationFrame(frame);
      previousFrame = null;
      mode = "idle";
      cancelHandoffs();
      renderVisuals();
      renderPlayback();
    }

    function advance(now) {
      if (previousFrame !== null) elapsed += now - previousFrame;
      previousFrame = now;

      if (elapsed >= durations[stage]) {
        if (stage === finalStage) {
          elapsed = durations[stage];
          complete = true;
          renderVisuals(true);
          pause();
          return;
        }
        showStage(stage + 1, true);
      } else if (stage === compareStage) {
        renderCatalogue();
      } else {
        renderVisuals(true);
      }
      updateTransport();
      frame = window.requestAnimationFrame(advance);
    }

    function play(manual = false) {
      if (mode !== "idle" || (!manual && reducedMotion.matches)) return;
      if (complete) {
        complete = false;
        showStage(0, true);
      }
      previousFrame = null;
      mode = "play";
      renderVisuals();
      renderPlayback();
      frame = window.requestAnimationFrame(advance);
    }

    function seek(time) {
      allowAutoplay = false;
      const bounded = Math.min(replayDuration, Math.max(0, time));
      const index = starts.findLastIndex((start) => start <= bounded);
      complete = bounded === replayDuration;
      previousFrame = null;
      showStage(index, false, bounded - starts[index]);
    }

    showStage(0);
    controls.hidden = false;
    transport = window.createProjectTimeline?.({
      root,
      after: root.querySelector("[data-market-flights]"),
      duration: replayDuration,
      isPlaying: () => mode !== "idle",
      pause: () => {
        allowAutoplay = false;
        pause();
      },
      play: () => {
        allowAutoplay = false;
        play(true);
      },
      seek,
    });
    if (transport) renderPlayback();

    steps.forEach((button, index) => {
      button.addEventListener("click", () => {
        const archiveComplete = index === matchStage && stage === feedsStage &&
          elapsed >= scanStartsAt + sources.length * scanInterval;
        const matchComplete = index === introStage && stage === matchStage && sceneTime() >= matchReadyAt;
        const forecastsComplete = index === compareStage && stage === introStage &&
          opening.dataset.marketForecastPhase === "both";
        const alertReady = index === finalStage && stage === stakesStage && sceneTime() >= alertReadyAt;
        if (mode === "play" && (archiveComplete || matchComplete || forecastsComplete || alertReady)) {
          allowAutoplay = false;
          previousFrame = null;
          showStage(index, true);
          return;
        }
        const settledOffset = index === matchStage ? matchReadyAt
          : index === compareStage ? comparisonReveals.at(-1) : 0;
        const offset = mode === "idle" ? settledOffset : 0;
        const time = starts[index] + arrivals[index] + offset;
        if (transport?.jumpTo) transport.jumpTo(time);
        else seek(time);
        announce(titles[index]);
      });
    });

    playButton.addEventListener("click", () => {
      allowAutoplay = false;
      if (mode !== "idle") pause();
      else play();
    });

    reducedMotion.addEventListener?.("change", () => {
      if (reducedMotion.matches) {
        if (stage === matchStage || stage === finalStage) elapsed = durations[stage];
        complete = stage === finalStage;
        pause();
        renderVisuals(true);
      } else {
        renderPlayback();
      }
    });

    window.addEventListener("resize", () => {
      cancelHandoffs();
      renderVisuals();
    });

    window.observeProjectPlayback?.(root, () => {
      if (allowAutoplay && !complete) play();
    }, (reason) => {
      if (mode === "idle") return;
      pause();
      if (!allowAutoplay || reason === "reduced-motion") return;
      complete = root.dataset.marketRecalculated === "true";
      if (complete) renderPlayback();
      else showStage(0);
    });
  }
})();
