(() => {
  "use strict";

  const namespace = "http://www.w3.org/2000/svg";
  const deck = Array.from({length: 40}, (_, card) => card);
  // The seats proceed counterclockwise, with partners opposite each other.
  const seats = [[72, 10], [12, 42], [72, 74], [132, 42]];
  const bins = [[72, 22], [28, 42], [72, 62], [116, 42]];
  const suitMarks = ["∪", "✧", "↟", "✣"];
  const rank = (card) => card % 10 + 1;
  const clamp = (value) => Math.min(1, Math.max(0, value));
  const interpolate = (from, to, phase) => from + (to - from) * phase;

  function randomFrom(seed) {
    let state = seed | 0;
    return () => {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      return (state >>> 0) / 4294967296;
    };
  }

  function captureOptions(card, board) {
    const wanted = rank(card);
    const exact = board.filter((other) => rank(other) === wanted);
    if (exact.length) return exact.map((other) => [other]);

    const options = [];
    function search(start, remaining, taken) {
      if (remaining === 0) {
        options.push(taken);
        return;
      }
      for (let cursor = start; cursor < board.length; cursor += 1) {
        const other = board[cursor];
        const value = rank(other);
        if (value <= remaining) search(cursor + 1, remaining - value, [...taken, other]);
      }
    }
    search(0, wanted, []);
    return options.length ? options : [[]];
  }

  function buildDeal(index) {
    const random = randomFrom(Math.imul(11 + index, 0x9e3779b9));
    const shuffled = [...deck];
    for (let cursor = shuffled.length - 1; cursor > 0; cursor -= 1) {
      const alt = Math.floor(random() * (cursor + 1));
      [shuffled[cursor], shuffled[alt]] = [shuffled[alt], shuffled[cursor]];
    }
    const hands = seats.map((_, seat) => shuffled.slice(seat * 10, (seat + 1) * 10));
    const moves = [];
    let board = [];
    const lead = index % seats.length;
    for (let turn = 0; turn < deck.length; turn += 1) {
      const seat = (lead + turn) % seats.length;
      const hand = hands[seat];
      let chosen;
      let best = -Infinity;
      for (const card of hand) {
        for (const taken of captureOptions(card, board)) {
          const sweep = taken.length > 0 && taken.length === board.length && turn < deck.length - 1;
          const bonus = taken.includes(16) || (card === 16 && taken.length) ? 1.15 : 0;
          const priority = taken.length + Number(sweep) * 1.8 + bonus + random() * 1.6;
          if (priority <= best) continue;
          best = priority;
          chosen = {card, taken, sweep};
        }
      }
      hand.splice(hand.indexOf(chosen.card), 1);
      const after = chosen.taken.length
        ? board.filter((other) => !chosen.taken.includes(other)) : [...board, chosen.card];
      moves.push({...chosen, seat, before: board, after, counts: hands.map((items) => items.length)});
      board = after;
    }
    return moves;
  }

  function svg(name, properties = {}) {
    const element = document.createElementNS(namespace, name);
    for (const [key, value] of Object.entries(properties)) element.setAttribute(key, value);
    return element;
  }

  function createCard(card) {
    const suit = Math.floor(card / 10);
    const group = svg("g", {class: "sf-table-card", "data-sf-suit": suit, "data-sf-card": card});
    const face = svg("rect", {x: -5.2, y: -7.3, width: 10.4, height: 14.6, rx: 1.36});
    const value = svg("text", {x: -3.1, y: -1.65, class: "sf-card-rank"});
    const mark = svg("text", {x: 0, y: 4.65, class: "sf-card-suit"});
    value.textContent = rank(card);
    mark.textContent = suitMarks[suit];
    group.append(face, value, mark);
    return group;
  }

  function feltPosition(board, index) {
    const columns = Math.min(6, board.length);
    const length = Math.min(columns, board.length - Math.floor(index / columns) * columns);
    const stride = board.length > 6 ? 9 : 11;
    return [72 + ((index % columns) - (length - 1) / 2) * stride,
      board.length > columns ? 35 + Math.floor(index / columns) * 12.5 : 42];
  }

  function place(card, x, y, angle = 0, opacity = 1) {
    card.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${angle.toFixed(1)})`);
    card.style.opacity = opacity === 1 ? "" : opacity.toFixed(3);
  }

  function makeTable(index) {
    const tile = document.createElement("span");
    tile.className = "sf-game-tile";
    tile.dataset.sfTable = String(index + 1);
    const drawing = svg("svg", {viewBox: "0 0 144 84", "aria-hidden": "true", focusable: "false"});
    drawing.append(
      svg("ellipse", {cx: 72, cy: 49, rx: 48, ry: 30, class: "sf-table-shadow"}),
      svg("rect", {x: 24.5, y: 16.5, width: 95, height: 51, rx: 22, class: "sf-table-rail"}),
      svg("rect", {x: 29, y: 21, width: 86, height: 42, rx: 18, class: "sf-table-felt"}),
      svg("path", {d: "M61 42h22m-11-6v12", class: "sf-table-cross"}),
    );
    const players = seats.map(([x, y], seat) => {
      const player = svg("g", {"data-sf-seat": seat + 1, "data-team": seat % 2, class: "sf-table-seat", transform: `translate(${x} ${y})`});
      player.append(svg("circle", {r: 8.5, class: "sf-seat-halo"}), svg("circle", {r: 5.25, class: "sf-seat-chair"}));
      const person = svg("g", {class: "sf-seat-person", transform: `rotate(${seat * -90})`});
      person.append(svg("circle", {cy: -1.45, r: 1.48}), svg("path", {d: "M-2.95 2.98c.22-2.95 5.68-2.95 5.9 0Z"}));
      player.append(person);
      const [inX, inY] = bins[seat];
      const [tx, ty] = [(x + inX) / 2 - x, (y + inY) / 2 - y];
      const fan = svg("g", {class: "sf-seat-hand", transform: `translate(${tx} ${ty}) rotate(${seat * -90})`});
      fan.append(
        svg("rect", {x: -5, y: -2.8, width: 3.8, height: 5.2, rx: .65, transform: "rotate(-19 -3 0)"}),
        svg("rect", {x: -1.7, y: -3.55, width: 3.8, height: 5.2, rx: .65}),
        svg("rect", {x: 1.6, y: -2.8, width: 3.8, height: 5.2, rx: .65, transform: "rotate(19 3 0)"}),
      );
      player.append(fan);
      drawing.append(player);
      return player;
    });
    const pile = svg("g", {class: "sf-table-cards"});
    drawing.append(pile);
    tile.append(drawing);
    const moves = buildDeal(index);
    const offset = (index * 7) % 21;
    const phaseOffset = (index * 83) % 680;
    const stepDuration = 820 + ((index * 47) % 190);
    const faces = new Map();
    let previous;

    function render(ms, reduced) {
      const at = (Math.max(0, ms) + phaseOffset) / stepDuration + offset;
      const turn = Math.min(moves.length - 1, Math.floor(at));
      const phase = reduced ? 1 : clamp(at - turn);
      const move = moves[turn];
      const held = phase < .42;
      const collecting = move.taken.length > 0 && phase >= .53 && phase < .83;
      const snapshot = phase >= .83 ? move.after : [...move.before, move.card];
      const signature = `${turn}:${Number(phase >= .83)}`;
      if (signature !== previous) {
        previous = signature;
        const pieces = snapshot.map((card) => {
          if (!faces.has(card)) faces.set(card, createCard(card));
          return faces.get(card);
        });
        pile.replaceChildren(...pieces);
        tile.dataset.sfTurn = String(turn + 1);
        players.forEach((player, seat) => {
          player.toggleAttribute("data-sf-active", seat === move.seat);
          player.toggleAttribute("data-sf-empty", move.counts[seat] === 0);
        });
      }
      tile.toggleAttribute("data-sf-sweep", collecting && move.sweep);
      snapshot.forEach((card, cardIndex) => {
        const element = faces.get(card);
        const [x, y] = feltPosition(snapshot, cardIndex);
        const scatter = card % 3 - 1;
        if (collecting && (card === move.card || move.taken.includes(card))) {
          const [sx, sy] = bins[move.seat];
          const progress = clamp((phase - .53) / .30) ** 2;
          place(element, interpolate(x, sx, progress), interpolate(y, sy, progress), scatter * 4 + progress * 18, 1 - progress * .87);
        } else if (held && card === move.card) {
          const [sx, sy] = bins[move.seat];
          const progress = 1 - (1 - clamp(phase / .42)) ** 3;
          place(element, interpolate(sx, x, progress), interpolate(sy, y, progress), (1 - progress) * -19 + scatter * 4);
        } else {
          place(element, x, y, scatter * 4);
        }
      });
    }
    return {tile, render};
  }

  window.InsightfullyScoponeTables = (host) => {
    if (!host) return null;
    const tables = Array.from({length: 16}, (_, index) => makeTable(index));
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    host.classList.add("sf-tables");
    host.replaceChildren(...tables.map(({tile}) => tile));
    let previousTime;
    let previousReduced;
    function render(ms) {
      const time = Math.max(0, ms);
      if (time === previousTime && reduced.matches === previousReduced) return;
      previousTime = time;
      previousReduced = reduced.matches;
      for (const table of tables) table.render(time, reduced.matches);
    }
    render(0);
    return {render};
  };
})();
