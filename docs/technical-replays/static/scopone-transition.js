(() => {
  "use strict";

  const duration = 10800;
  const handoff = 6370;
  const passes = [
    {start: 710, end: 3110},
    {start: 3430, end: 5830},
    {start: 7330, end: 9840},
  ];
  const ns = "http://www.w3.org/2000/svg";
  const connections = {
    wide: ["M170 112H375", "M375 112H625", "M625 112H875", "M875 112C981 147 958 252 877 252H400Q345 252 345 208Q345 160 375 112"],
    narrow: ["M500 63C500 105 165 80 165 165", "M165 165H500", "M500 165H835", "M835 165C974 209 938 276 818 276H213Q133 276 133 224Q133 190 165 165"],
  };

  function node(tag, name, text) {
    const element = document.createElement(tag);
    if (name) element.className = name;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function svg(tag, attributes = {}) {
    const element = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    return element;
  }

  function floorSilhouette() {
    const drawing = svg("svg", {viewBox: "0 0 146 86", "aria-hidden": "true", class: "st-factory-art"});
    drawing.append(
      svg("path", {d: "M9 65 117 44l22 10-109 23z", class: "st-factory-base"}),
      svg("path", {d: "M15 57 115 38l18 11-101 20zM29 56l10 6m5-9 10 6m5-9 10 6m5-9 10 6m5-9 10 6m5-9 10 6", class: "st-factory-belt"}),
    );
    for (const [x, y] of [[37, 46], [69, 40], [101, 34]]) {
      const station = svg("g", {transform: `translate(${x} ${y})`});
      station.append(
        svg("path", {d: "M-11 0v-24L1-27l9 4v24l-11 4z", class: "st-factory-frame"}),
        svg("path", {d: "M-11 -24-1-20l11-3M-1 -20v25M-7 -18v9m12-6v10", class: "st-factory-detail"}),
        svg("circle", {cx: 5, cy: -19, r: 1.5, class: "st-factory-signal"}),
      );
      drawing.append(station);
    }
    return drawing;
  }

  function dial() {
    const icon = svg("svg", {viewBox: "0 0 68 51", "aria-hidden": "true"});
    icon.append(svg("path", {d: "M15 9v32M34 9v32M53 9v32", class: "st-icon-line"}));
    const dots = [20, 32, 18].map((y, index) => {
      const point = svg("circle", {cx: 15 + index * 19, cy: y, r: 4.5, class: "st-icon-dot"});
      icon.append(point);
      return point;
    });
    return {icon, dots};
  }

  function histogram() {
    const icon = svg("svg", {viewBox: "0 0 68 51", "aria-hidden": "true"});
    const bars = [14, 21, 28].map((height, index) => {
      const bar = svg("rect", {x: 12 + index * 18, y: 42 - height, width: 9, height, rx: 2, class: "st-bar"});
      icon.append(bar);
      return bar;
    });
    icon.append(svg("path", {d: "M7 43h54", class: "st-icon-line"}));
    return {icon, bars};
  }

  function improvement() {
    const icon = svg("svg", {viewBox: "0 0 68 51", "aria-hidden": "true"});
    icon.append(svg("path", {d: "M9 39h48M10 40V13m4 23 14-13 9 5 15-16m-9 0h9v9", class: "st-icon-line"}));
    return icon;
  }

  function network(variant) {
    const drawing = svg("svg", {viewBox: "0 0 1000 300", preserveAspectRatio: "none", "aria-hidden": "true", class: `st-network st-network-${variant}`});
    const paths = connections[variant].map((route, index) => {
      const wire = svg("path", {d: route, class: index === 3 ? "st-wire st-return" : "st-wire"});
      drawing.append(wire);
      return wire;
    });
    const pulse = svg("g", {class: "st-pulse", visibility: "hidden"});
    pulse.append(svg("circle", {r: 12, class: "st-pulse-haze"}), svg("circle", {r: 4, class: "st-pulse-core"}));
    drawing.append(pulse);
    return {drawing, paths, pulse, lengths: []};
  }

  const clamp = (amount) => Math.min(1, Math.max(0, amount));
  const lerp = (a, b, amount) => a + (b - a) * amount;
  const between = (time, start, end) => clamp((time - start) / (end - start));
  const ease = (value) => value * value * (3 - 2 * value);

  function paintPulse(net, segment, progress) {
    net.pulse.setAttribute("visibility", segment < 0 ? "hidden" : "visible");
    if (segment < 0) return;
    const path = net.paths[segment];
    const length = net.lengths[segment] ??= path.getTotalLength();
    const {x, y} = path.getPointAtLength(length * progress);
    net.pulse.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
  }

  window.InsightfullyScoponeTransition = (host, t) => {
    const scene = node("section", "st-scene");
    const header = node("header", "st-header");
    const chapter = node("span", "st-kicker", t("Scopone"));
    const title = node("h4", "", t("Apprendimento per rinforzo"));
    const attempt = node("span", "st-attempt");
    header.append(chapter, title, attempt);
    const board = node("div", "st-board");
    const wide = network("wide");
    const narrow = network("narrow");
    const source = node("div", "st-source");
    const art = node("span", "st-source-art");
    const tables = node("span", "st-mini-room");
    tables.setAttribute("aria-hidden", "true");
    for (let index = 0; index < 16; index += 1) {
      const table = node("span", "st-mini-table");
      table.style.setProperty("--st-tile-index", String(index % 4));
      table.append(node("i"), node("b"));
      tables.append(table);
    }
    art.append(tables, floorSilhouette());
    const sourceCaption = node("span", "st-source-caption", t("Mani simulate"));
    source.append(art, sourceCaption);

    const steps = node("ol", "st-loop");
    const knobs = dial();
    const results = histogram();
    const details = node("span", "st-detail", t("Punti della mano"));
    const stations = [
      ["Prova una strategia", knobs.icon],
      ["Misura l’esito", results.icon, details],
      ["Migliora la strategia", improvement()],
    ].map(([label, icon, caption], index) => {
      const station = node("li", `st-node st-node-${index + 1}`);
      const shell = node("span", "st-orbit");
      shell.append(icon);
      station.append(shell, node("strong", "st-node-label", t(label)));
      if (caption) station.append(caption);
      steps.append(station);
      return station;
    });
    const feedback = svg("svg", {viewBox: "0 0 24 24", "aria-hidden": "true", class: "st-feedback"});
    feedback.append(svg("path", {d: "M5 8h13l-3-3m4 11H6l3 3M5 8a7 7 0 0 0 0 8m14 0a7 7 0 0 0 0-8"}));
    const loopCaption = node("div", "st-feedback-row");
    loopCaption.append(feedback, node("span", "", t("L’esito guida la prova successiva")));
    board.append(wide.drawing, narrow.drawing, source, steps, loopCaption);
    scene.append(header, board);
    host.replaceChildren(scene);

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const narrowScreen = window.matchMedia("(max-width: 620px)");
    const labels = {
      game: t("Scopone"), factory: t("Fabbrica"), hands: t("Mani simulate"), shifts: t("Turni simulati"),
      points: t("Punti della mano"), production: t("Code e pezzi pronti"), same: t("Stessa logica di apprendimento"),
    };
    let activeContext = "";
    let activePass = -2;

    function render(ms) {
      const time = Math.min(duration, Math.max(0, ms));
      const factory = time >= handoff;
      const context = factory ? "factory" : "game";
      const pass = passes.findLastIndex(({start}) => time >= start);
      const progress = pass < 0 ? 0 : between(time, passes[pass].start, passes[pass].end);
      const hasPulse = pass >= 0 && progress < 1 && !motion.matches;
      const course = progress * 4;
      const segment = hasPulse ? Math.floor(course) : -1;
      const focused = motion.matches || !hasPulse ? -1 : Math.min(segment, 2);
      const factoryMix = motion.matches ? Number(factory) : ease(between(time, handoff - 650, handoff + 700));
      scene.dataset.stPhase = factory ? "factory" : time >= 5840 ? "handoff" : pass < 0 ? "intro" : pass ? "second" : "first";
      if (context !== activeContext) {
        activeContext = context;
        scene.dataset.stContext = context;
        chapter.textContent = labels[context];
        sourceCaption.textContent = factory ? labels.shifts : labels.hands;
        details.textContent = factory ? labels.production : labels.points;
      }
      if (pass !== activePass || factory !== (attempt.dataset.stFactory === "true")) {
        activePass = pass;
        attempt.dataset.stFactory = String(factory);
        attempt.textContent = factory ? labels.same : pass < 0 ? " " : t("Prova {number}", {number: pass + 1});
      }
      scene.style.setProperty("--st-factory-mix", `${factoryMix * 100}%`);
      scene.style.setProperty("--st-factory", String(factoryMix));
      scene.style.setProperty("--st-grid", String(motion.matches ? 1 : .45 + .55 * ease(between(time, 0, 1150))));
      scene.style.setProperty("--st-loop", String(motion.matches ? 1 : .25 + .75 * ease(between(time, 140, 1220))));
      scene.style.setProperty("--st-return", String(motion.matches ? 1 : .27 + .73 * ease(between(time, 2300, 3060))));
      loopCaption.hidden = !motion.matches && time < 2340;
      stations.forEach((station, index) => station.toggleAttribute("data-st-active", index === focused));
      paintPulse(narrowScreen.matches ? narrow : wide, segment, course - Math.floor(course));
      paintPulse(narrowScreen.matches ? wide : narrow, -1, 0);

      const improves = motion.matches ? Number(pass >= 1) : ease(between(time, 4330, 5130));
      scene.style.setProperty("--st-improved", String(improves));
      const measures = [lerp(11, 20, improves), lerp(20, 29, improves), lerp(15, 36, improves)];
      results.bars.forEach((bar, index) => {
        bar.setAttribute("height", measures[index].toFixed(2));
        bar.setAttribute("y", (42 - measures[index]).toFixed(2));
      });
      knobs.dots.forEach((dot, index) => {
        const motionAmount = [7, -9, 8][index] * improves;
        dot.setAttribute("transform", `translate(0 ${motionAmount.toFixed(2)})`);
      });
    }

    render(0);
    return {render, duration};
  };
})();
