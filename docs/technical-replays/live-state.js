(() => {
  "use strict";
  const replay = document.querySelector(".lab-replays");
  const mount = replay?.querySelector("[data-live-state]");
  if (!mount) return;

  const format = new Intl.NumberFormat("en-GB", {maximumFractionDigits: 2});
  const money = new Intl.NumberFormat("en-GB", {style: "currency", currency: "EUR", maximumFractionDigits: 2});
  const query = (selector, root = replay) => root.querySelector(selector);
  const all = (selector, root = replay) => [...root.querySelectorAll(selector)];
  const text = node => node?.textContent.trim() || "";
  const stage = (selector, root = replay) => {
    const active = query(selector + '[aria-pressed="true"]', root);
    return text(active?.querySelector("strong") || active);
  };
  const sample = selector => JSON.parse(query(selector).content.textContent);

  function forecast() {
    const data = sample("[data-fc-data]");
    return () => {
      const profile = query("[data-fc-segment]");
      const segment = data.segments.find(row => row.id === profile.value);
      const event = stage("[data-fc-chapter]") || "Bookings";
      const heldOut = segment.actual.length - data.trainMonths;
      const weight = segment.weights.filter(n => n > 1).length;
      let metric = ["Weighted peak months", weight + " / " + heldOut];
      let trace = "Ticket transactions aggregate to one monthly observation per demand profile.";
      if (event === "Past data") trace = "The training window closes before the held-out observations. Seasonal structure and input drivers are learned from the earlier window.";
      if (event === "Forecasting") trace = "SARIMA, XGBoost and LSTM produce 12 forecasts. The feature experiment holds the evaluation window fixed.";
      if (event === "Review") {
        const observed = segment.actual.slice(data.trainMonths);
        const weightSum = segment.weights.reduce((total, current) => total + current, 0);
        const scores = Object.entries(segment.predictions).map(([id, predicted]) => {
          const error = observed.reduce((sum, value, i) => sum + segment.weights[i] * ((predicted[i] - value) ** 2), 0);
          return [id, Math.sqrt(error / weightSum)];
        });
        const [id, score] = scores.reduce((best, row) => row[1] < best[1] ? row : best);
        const labels = {sarima: "SARIMA", xgb: "XGBoost", lstm: "LSTM"};
        metric = ["Lowest model WRMSE", labels[id] + " · " + format.format(score) + "k"];
        trace = "Residuals are scored on the same months. The " + weight + " peak-month weights change the error contribution without changing the predictions.";
      }
      return {event, trace, cells: [
        ["Demand profile", profile.selectedOptions[0].textContent],
        ["Training window", data.trainMonths + " months"],
        ["Held-out window", heldOut + " months"],
        metric,
      ]};
    };
  }

  function vinted() {
    return () => {
      const workflow = query("[data-vtd-workflows]");
      if (workflow.dataset.vtdActiveFlow === "sell") {
        const sale = query("[data-vtd-flow-panel='sell']");
        const event = stage("[data-vts-stage]", sale) || "Listing preparation";
        const receipt = query("[data-vts-current-status]", sale);
        const state = receipt?.dataset.vtsStatus;
        return {event, trace: "The selling replay starts with an item the seller already owns. The listing proposal and the offer decision use separate limits.", cells: [
          ["Input", "Product photos"],
          ["Signals", "Item details + comparables"],
          ["Decision", "Listing and offer rules"],
          ["Transaction state", state ? state[0].toUpperCase() + state.slice(1) : "Draft"],
        ]};
      }
      const item = query('[data-vtd-item][aria-pressed="true"]') || query("[data-vtd-item]");
      const ask = Number(item.dataset.vtdAsking);
      const delivery = Number(item.dataset.vtdDelivery);
      const total = ask + delivery;
      const peers = item.dataset.vtdPeers.split(",").filter(Boolean).map(Number).sort((a, b) => a - b);
      const halfway = Math.floor(peers.length / 2);
      const median = peers.length % 2 ? peers[halfway] : (peers[halfway - 1] + peers[halfway]) / 2;
      const budget = Number(query("[data-vtd-budget]").value);
      return {event: stage("[data-vtd-stage]") || "Find", trace: "Delivered price, comparable evidence, budget and purchase authorisation are evaluated as separate inputs.", cells: [
        ["Delivered cost", money.format(total)],
        ["Comparison median", money.format(median) + " · n=" + peers.length],
        ["Budget", money.format(budget) + (total <= budget ? " · passes" : " · exceeds")],
        ["Purchase mode", query("[data-vtd-auto]").checked ? "Automatic allowed" : "Review required"],
      ]};
    };
  }

  function report() {
    const assets = sample("[data-gr-assets]");
    const days = sample("[data-gr-days]");
    const levels = {
      intro: ["Client request", "The example begins with a portfolio and a request for a weekly update."],
      prices: ["Price reconciliation", "Position value is the quantity multiplied by the close. Currency arithmetic uses integer cents."],
      sources: ["Evidence collection", "The report records the source used for a company fact and treats a possible price driver as an interpretation."],
      draft: ["Draft assembly", "Calculated values enter the draft independently of the explanatory claims."],
      email: ["Review and delivery", "The simulated email includes the reconciled result and a source-grounded explanation."],
    };
    return () => {
      const root = query("[data-gr]");
      const event = levels[root.dataset.grScene] || levels.intro;
      return {event: event[0], trace: event[1], cells: [
        ["Positions", String(assets.length)],
        ["Fixture dates", days.length + " closes"],
        ["Displayed valuation", text(query("[data-gr-value]"))],
        ["Displayed change", text(query("[data-gr-total-gain]"))],
      ]};
    };
  }

  function selfplay() {
    const fixture = sample("[data-sl-data]");
    return () => {
      const root = query("[data-selfplay]");
      const scene = root.dataset.slScene;
      const played = Number(text(query("[data-sl-count]")).replace(/[^\d]/g, ""));
      const round = fixture.rounds.find(row => row.games === played) || fixture.rounds[0];
      if (scene === "factory") {
        return {event: "Simulated factory analogue", trace: "Repeated sequences are compared on the same machines. The assembly-line simulation illustrates the learning pattern separately from the card game.", cells: [
          ["Policy input", "Order of pieces"], ["Objective", "Completed pieces"],
          ["Resource constraint", "Same machines"], ["Evaluation", "Repeat the virtual trial"],
        ]};
      }
      return {event: scene === "transition" ? "From game to simulated policy" : "Two teams in self-play",
        trace: "The checkpoint fixture measures wins, draws and losses on a fixed set of illustrated evaluation hands.",
        cells: [
          ["Agents", "4 · two teams"], ["Illustrated checkpoint", format.format(round.games) + " training hands"],
          ["Evaluation", fixture.testHands + " fixed hands"], ["W / D / L", round.wins + " / " + round.draws + " / " + (fixture.testHands - round.wins - round.draws)],
        ]};
    };
  }

  function spotlight() {
    const lane = key => query('[data-sp-lane="' + key + '"]');
    const size = all("[data-sp-card]", lane("before")).length;
    return () => {
      const score = key => text(query("[data-sp-score]", lane(key))) || "Pending";
      return {event: stage("[data-sp-step]") || "Same query across both rankings",
        trace: "Both rankings use the same candidates and relevance labels. Precision@2 counts results that show the hat being worn.",
        cells: [["Image fixture", String(size)], ["Cutoff K", "2"], ["Keyword ranking", score("before")], ["Context ranking", score("after")]]};
    };
  }

  function market() {
    const sources = all("[data-market-scan-source]").length;
    const fixtureSize = all(".market-catalogue-fixture[data-market-event-id]").length;
    return () => {
      const root = query("[data-market-demo]");
      const phase = Number(root.dataset.marketStage || 0);
      const traces = [
        "Each source supplies a raw listing. Keep its label and timestamp as evidence.",
        "Names and time zones are normalised before building a canonical event key.",
        "Only prices describing the same event and complementary outcomes can be compared.",
        "The highlighted event compares the relevant prices for the two possible outcomes.",
        "A decision uses the time-stamped prices in its example record, including the review step.",
        "A changed source price is flagged for review in the simulated workflow.",
      ];
      return {event: stage("[data-market-step]") || "Collect listings", trace: traces[phase] || traces[0], cells: [
        ["Simulated sources", String(sources)],
        ["Fixture event keys", String(fixtureSize)],
        ["Stored listings", text(query("[data-market-scan-stored-count]")) || "0"],
        ["Matched catalogue", phase < 2 ? "Pending" : text(query("[data-market-catalogue-matched]")) || "0"],
      ]};
    };
  }

  function delivery() {
    return () => {
      const address = query(".archive-address");
      const weight = query(".archive-imputation");
      const active = query(".project-timeline button[aria-label='Pause']", weight);
      const root = active ? weight : address;
      return {
        event: stage("[data-ops-step]", root) || stage("[data-ops-step]", weight) || "Validate before merging",
        trace: "Normalisation aligns addresses before matching records. Weight estimates remain separate from observations and are checked against held-out shipments.",
        cells: [["Address workflow", stage("[data-ops-step]", address) || "Read raw fields"],
          ["Weight workflow", stage("[data-ops-step]", weight) || "Inspect missing value"],
          ["Holdout", "4 synthetic shipments"], ["Lowest fixture error", "11.3 kg MAE"]],
      };
    };
  }

  const readers = {"air-france-klm": forecast, "vinted-tracker": vinted, "weekly-report": report,
    scopone: selfplay, spotlight, "quote-matching": market, "delivery-data": delivery};
  const read = readers[document.body.dataset.case]?.();
  if (!read) return;

  const header = document.createElement("h2");
  const body = document.createElement("dl");
  const trace = document.createElement("p");
  const cells = Array.from({length: 4}, () => {
    const item = document.createElement("div");
    const term = document.createElement("dt");
    const value = document.createElement("dd");
    item.append(term, value);
    body.append(item);
    return {term, value};
  });
  mount.append(header, body, trace);
  mount.hidden = false;
  const put = (element, value) => {
    if (element.textContent !== value) element.textContent = value;
  };
  const refresh = () => {
    const state = read();
    put(header, state.event);
    put(trace, state.trace);
    state.cells.forEach(([label, value], i) => {
      put(cells[i].term, label);
      put(cells[i].value, value);
    });
  };
  refresh();

  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; refresh(); });
  };
  for (const element of replay.children) {
    if (element === mount) continue;
    const updates = new MutationObserver(schedule);
    updates.observe(element, {subtree: true, childList: true, characterData: true, attributes: true,
      attributeFilter: ["aria-pressed", "aria-current", "data-fc-scene", "data-vtd-active-flow",
        "data-vts-current-status", "data-gr-scene", "data-sl-scene", "data-market-stage"]});
  }
  replay.addEventListener("input", schedule);
  replay.addEventListener("change", schedule);
})();
