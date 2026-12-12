(() => {
  "use strict";
  const mount = document.querySelector("[data-inspector]");
  if (!mount) return;

  const text = node => node?.textContent.trim() || "";
  const number = new Intl.NumberFormat("en-GB", {maximumFractionDigits: 2});
  const money = new Intl.NumberFormat("en-GB", {style: "currency", currency: "EUR"});
  const percentage = new Intl.NumberFormat("en-GB", {style: "percent", maximumFractionDigits: 1});
  const calendar = new Intl.DateTimeFormat("en-GB", {month: "short", year: "numeric", timeZone: "UTC"});
  const get = selector => document.querySelector(selector);
  const fixture = selector => JSON.parse(get(selector).content.textContent);

  function node(tag, value = "", className) {
    const element = document.createElement(tag);
    element.textContent = value;
    if (className) element.className = className;
    return element;
  }

  function table(caption, headings, rows) {
    const wrap = node("div", "", "lab-table-wrap");
    const result = node("table", "", "lab-table");
    result.append(node("caption", caption));
    const head = result.createTHead().insertRow();
    for (const heading of headings) {
      const cell = node("th", heading);
      cell.scope = "col";
      head.append(cell);
    }
    const body = result.createTBody();
    for (const values of rows) {
      const row = body.insertRow();
      values.forEach((value, index) => {
        const cell = node(index ? "td" : "th", String(value));
        if (!index) cell.scope = "row";
        row.append(cell);
      });
    }
    wrap.append(result);
    return wrap;
  }

  function select(label, options) {
    const field = node("label", "", "lab-control");
    const control = node("select");
    for (const [value, display] of options) {
      const option = node("option", display);
      option.value = value;
      control.append(option);
    }
    field.append(node("span", label), control);
    return {field, control};
  }

  function checkbox(label, initial = false) {
    const field = node("label", "", "lab-check");
    const control = node("input");
    control.type = "checkbox";
    control.checked = initial;
    field.append(control, node("span", label));
    return {field, control};
  }

  function output(fields, render) {
    const form = node("div", "", "lab-controls");
    const result = node("div", "", "lab-output");
    result.setAttribute("aria-live", "polite");
    form.append(...fields.map(({field}) => field));
    mount.append(form, result);
    const draw = () => result.replaceChildren(...render());
    form.addEventListener("input", draw);
    draw();
  }

  function download(name, data) {
    const link = node("a", "Download fixture (JSON)", "lab-download");
    link.download = name;
    link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2) + "\n"], {type: "application/json"}));
    return link;
  }

  function forecast() {
    const data = fixture("[data-fc-data]");
    const segment = select("Passenger segment", data.segments.map((row, i) => [i, row.name]));
    const model = select("Inspect by month", [["naive", "Seasonal naïve"], ["sarima", "SARIMA"], ["xgb", "XGBoost"], ["lstm", "LSTM"]]);
    model.control.value = "xgb";
    const weighted = checkbox("Apply the replay’s month weights", true);
    output([segment, model, weighted], () => {
      const selected = data.segments[Number(segment.control.value)];
      const observed = selected.actual.slice(data.trainMonths);
      const naive = selected.actual.slice(data.trainMonths - 12, data.trainMonths);
      const candidates = {naive, ...selected.predictions};
      const names = {naive: "Seasonal naïve", sarima: "SARIMA", xgb: "XGBoost", lstm: "LSTM"};
      const weights = selected.weights.map(value => weighted.control.checked ? value : 1);
      const score = values => Math.sqrt(observed.reduce((sum, actual, i) =>
        sum + weights[i] * ((actual - values[i]) ** 2), 0) / weights.reduce((sum, w) => sum + w, 0));
      const comparisons = Object.entries(candidates).map(([id, values]) => [names[id], score(values)])
        .sort((a, b) => a[1] - b[1]).map(([label, value]) => [label, number.format(value)]);
      const series = candidates[model.control.value];
      const monthly = observed.map((actual, i) => [
        calendar.format(new Date(Date.UTC(data.startYear, data.trainMonths + i, 1))),
        number.format(actual), number.format(series[i]), number.format(Math.abs(actual - series[i])), weights[i],
      ]);
      return [
        table("Held-out error (thousand passengers)", ["Model", weighted.control.checked ? "WRMSE" : "RMSE"], comparisons),
        table(names[model.control.value] + " on the 12 test months", ["Month", "Observed", "Prediction", "|Residual|", "Weight"], monthly),
      ];
    });
    mount.append(download("forecast-synthetic-fixture.json", data));
  }

  function vinted() {
    const items = [...document.querySelectorAll("[data-vtd-item][data-vtd-asking]")].map(element => {
      const attrs = element.dataset;
      return {id: attrs.vtdItem, name: text(element.querySelector("span")) || text(element),
        ask: Number(attrs.vtdAsking), delivery: Number(attrs.vtdDelivery),
        eligible: attrs.vtdPeers.split(",").filter(Boolean).map(Number),
        excluded: attrs.vtdPeerExclusions.split(",").filter(Boolean).map(Number)};
    });
    const item = select("Simulated listing", items.map((row, i) => [i, row.name]));
    const auto = checkbox("Allow automatic purchase", true);
    const budget = node("input");
    budget.type = "range";
    budget.min = "25";
    budget.max = "130";
    budget.value = "75";
    const budgetField = node("label", "", "lab-control");
    const amount = node("span");
    budgetField.append(amount, budget);
    output([item, {field: budgetField}, auto], () => {
      const listing = items[Number(item.control.value)];
      const prices = [...listing.eligible].sort((a, b) => a - b);
      const middle = Math.floor(prices.length / 2);
      const median = prices.length % 2 ? prices[middle] : (prices[middle - 1] + prices[middle]) / 2;
      const delivered = listing.ask + listing.delivery;
      const allowed = delivered <= Number(budget.value);
      const evidence = prices.length >= 3;
      amount.textContent = "Budget · " + money.format(budget.value);
      return [table("Independent decision checks", ["Check", "Value"], [
        ["Delivered cost", money.format(listing.ask) + " + " + money.format(listing.delivery) + " = " + money.format(delivered)],
        ["Eligible comparisons", prices.map(value => money.format(value)).join(", ")],
        ["Excluded candidates", listing.excluded.map(value => money.format(value)).join(", ") || "None"],
        ["Comparison median", money.format(median) + (evidence ? "" : " · small sample")],
        ["Budget check", allowed ? "Within budget" : "Over budget"],
        ["Automatic purchase authorisation", auto.control.checked ? "Enabled" : "Manual review"],
        ["Conservative inspection result", allowed && evidence && auto.control.checked && delivered < median
          ? "Candidate passes all checks" : "Stop for a decision"],
      ])];
    });
    mount.append(download("listing-scenarios.json", items));
  }

  function report() {
    const assets = fixture("[data-gr-assets]");
    const dates = fixture("[data-gr-days]");
    const labels = assets.map((asset, i) => text(document.querySelectorAll("[data-gr-stock] strong")[i]) || asset.code);
    const date = select("Valuation date", dates.map((value, i) => [i, value]));
    date.control.value = String(dates.length - 1);
    output([date], () => {
      const i = Number(date.control.value);
      const rows = assets.map((asset, index) => [
        labels[index], asset.quantity, money.format(asset.prices[i] / 100),
        money.format(asset.quantity * asset.prices[i] / 100),
        money.format(asset.quantity * (asset.prices[i] - asset.prices[0]) / 100),
      ]);
      const total = assets.reduce((sum, asset) => sum + asset.quantity * asset.prices[i], 0);
      const base = assets.reduce((sum, asset) => sum + asset.quantity * asset.prices[0], 0);
      return [
        table("Valuation from the replay fixture", ["Position", "Quantity", "Close", "Value", "Change"], rows),
        node("p", "Portfolio value " + money.format(total / 100) + " · Change " + money.format((total - base) / 100) +
          " (" + percentage.format((total - base) / base) + ")", "lab-finding"),
      ];
    });
    mount.append(download("weekly-report-fixture.json", {days: dates, assets}));
  }

  function selfplay() {
    const data = fixture("[data-sl-data]");
    const checkpoint = select("Training hands", data.rounds.map((row, i) => [i, number.format(row.games)]));
    checkpoint.control.value = String(data.rounds.length - 1);
    output([checkpoint], () => {
      const row = data.rounds[Number(checkpoint.control.value)];
      const losses = data.testHands - row.wins - row.draws;
      return [table("Same illustrated evaluation set · " + data.testHands + " hands", ["Metric", "Value"], [
        ["Wins / draws / losses", row.wins + " / " + row.draws + " / " + losses],
        ["Team win rate", percentage.format(row.wins / data.testHands)],
        ["Win-equivalent score", percentage.format((row.wins + 0.5 * row.draws) / data.testHands)],
        ["Example policy mix", row.prob.map(p => percentage.format(p)).join(" / ")],
      ])];
    });
    mount.append(download("scopone-illustrated-fixture.json", data));
  }

  function spotlight() {
    const photos = [...document.querySelectorAll('[data-sp-lane="before"] [data-sp-card]')].map(element => ({
      id: element.dataset.spCard, index: Number(element.dataset.spIndex),
      title: text(element.querySelector("[data-sp-card-title]")), relevant: element.dataset.spContext === "worn",
    })).sort((a, b) => a.index - b.index);
    const context = [...photos].sort((a, b) => Number(b.relevant) - Number(a.relevant));
    const cutoff = select("Cutoff K", photos.map((_, i) => [i + 1, "Top " + (i + 1)]));
    cutoff.control.value = "2";
    output([cutoff], () => {
      const k = Number(cutoff.control.value);
      const scoring = (label, ranking) => {
        const slice = ranking.slice(0, k);
        const count = slice.filter(photo => photo.relevant).length;
        return [label, slice.map(photo => photo.title).join(" · "), count + " / " + k, percentage.format(count / k)];
      };
      return [table("Relevance for the same query", ["Ranking", "Returned images", "Relevant", "Precision@" + k],
        [scoring("Keywords", photos), scoring("Context", context)])];
    });
  }

  function market() {
    const matches = [...document.querySelectorAll(".market-catalogue-fixture[data-market-event-id]")].map(element => ({
      id: element.dataset.marketEventId, name: text(element.querySelector(".market-catalogue-event")),
      outcome: text(element.querySelector(".market-catalogue-result")),
      sources: [...element.querySelectorAll("[data-market-group-source]")].map(source => ({
        key: source.dataset.marketGroupSource, label: source.title,
      })),
    }));
    const selected = select("Normalised event", matches.map((row, index) => [index, row.name]));
    const rows = [...document.querySelectorAll("[data-market-scan-source] [data-market-scan-event]")];
    output([selected], () => {
      const match = matches[Number(selected.control.value)];
      const aliases = rows.filter(row => row.dataset.marketScanEvent === match.id).map(row =>
        [text(row.closest("[data-market-scan-source]")?.querySelector("strong")), text(row.querySelector(".market-scan-event-label"))]);
      return [
        table("Fixture match", ["Field", "Value"], [
          ["Canonical key", match.id], ["Source listings", match.sources.map(source => source.label).join(", ")],
          ["Simulated comparison", match.outcome],
        ]),
        ...(aliases.length ? [table("Raw labels associated with this key", ["Source", "Alias"], aliases)] : []),
      ];
    });
  }

  function delivery() {
    const estimates = [...document.querySelectorAll(".ops-weight-estimates tbody tr")];
    const validated = [...document.querySelectorAll(".ops-weight-errors tbody tr")];
    const measure = select("Review", [["validation", "Holdout error"], ["point", "Missing-weight estimate"]]);
    output([measure], () => {
      const rows = validated.map((row, i) => [text(row.querySelector("th")),
        text(estimates[i]?.querySelector("td strong")), text(row.querySelector("td strong"))]);
      const column = measure.control.value === "validation" ? 2 : 1;
      return [table(column === 2 ? "Mean absolute error on four shipments" : "Estimate for the incomplete record",
        ["Method", column === 2 ? "MAE" : "Estimated weight"], rows.map(row => [row[0], row[column]]))];
    });
  }

  const cases = {"air-france-klm": forecast, "vinted-tracker": vinted, "weekly-report": report,
    scopone: selfplay, spotlight, "quote-matching": market, "delivery-data": delivery};
  cases[document.body.dataset.case]?.();
})();
