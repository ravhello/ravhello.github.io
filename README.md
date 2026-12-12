# ravhello GitHub Pages

The [project index](https://ravhello.github.io/) links to the independently
published project sites and Insightfully. GitHub Pages serves `docs/` from
`main` as static files.

The [project grid](https://ravhello.github.io/#projects) links to one case page
per project. The pages run the animations with technical readouts and inspectors. Air France–KLM,
Vinted Tracker, Generali reporting, Scopone, Spotlight, the market feed case
and data quality reuse shipped public fixtures. The inspectors calculate their
results in the browser. The Pages snapshots link back to each public case.

To refresh generated replays from a local Insightfully release, run

```sh
python tools/export_replays.py <path-to-release> --release <public-release-id>
python tools/check_replays.py
python -m http.server 8780 --directory docs
```

The export records the public source checksum and release in
`docs/technical-replays/snapshot.json`. The shipped pages read no private
training data, credentials or account state. The original solver, recommender
and BLE projects have separate Pages sites linked from the index.

The old `/codex-ntfy-notifier/` pages point to their matching destinations in
`/codex-claude-ntfy-notifier/`. Keep the old repository name available for
GitHub's repository redirects. The compatibility pages preserve query strings
and fragments when JavaScript is available and include a fallback for other clients.
