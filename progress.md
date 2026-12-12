# Progress

What is built in this repo, how it was checked, and what was decided. One entry per Linear ticket (project "StarStorm API").

## Tickets

| Ticket | What | Status |
|---|---|---|
| STA-25 | FastAPI skeleton, settings, Mongo client, `/health` | To do |
| STA-26 | `/status` for the source badge | To do |
| STA-27 | `/top` and `/windows` | To do |
| STA-28 | `/alerts` with filters and ordering | To do |
| STA-29 | Live stream `/stream/alerts` (SSE) with the poller | To do |
| STA-30 | Web: shell, badge, Rising now, Alerts | To do |
| STA-31 | `/repos/{owner}/{name}` | To do |
| STA-32 | `/insights` and `/eval` | To do |
| STA-33 | Web: Repo detail, Insights, Accuracy | To do |
| STA-34 | Search engine: embedding, band keys, ranking | To do |
| STA-35 | `/search` and `/repos/{owner}/{name}/similar` | To do |
| STA-36 | Search parity with the Scala `SearchMain` | To do |
| STA-37 | Web: Search page and similar repos | To do |
| STA-38 | Docker compose, smoke script, README, full check | To do |

## The data everything is checked against

No new replay was run for this work. The numbers come from the recorded 10x run of 12 March 2025 (STA-23, `starstorm-pipeline/documents/stress-test.md`), and so does the data:

- The run's MongoDB was dumped and restored into a separate Docker project, `starstorm-demo` (port 27018). The original is untouched.
- The copy matches the report: 285 windows, 267,982 `repo_windows` rows, 255 alerts (252 closed, 3 active), 126 alerts with a reason. It also has 176,763 repos, 48,450 of them with an embedding.
- That run had no `insights` and no `eval_runs`, so the pipeline's own batch jobs `batch-insights` and `batch-eval` were run on the copy.

Because this data no longer changes, "updates live" is checked by playing recorded documents back into a scratch database, one window every 30 seconds as at 10x. That proves the API and the pages update on their own. It says nothing new about the pipeline's speed, which stays as measured in the stress test.

## Decisions

Settled by Omar on 12 December 2026. They answer the open items of `docs/starstorm-backend-infrastructure-proposal.md`.

| Open item | Decision |
|---|---|
| 1. Repository | Separate repo: `app/` is the API, `web/` the React app |
| 2. Change streams | Not possible: the compose MongoDB is a standalone server, not a replica set. The API polls every 2 s |
| 3. Indexes | None added. The API is read-only and the `_id` prefix queries use the `_id` index |
| 4. LSH runs on the Accuracy page | Omar asks Reem for an export of the 8 documents in `starstorm_eval`. Until they are loaded, the page says no LSH runs are recorded |
| 5. ONNX file | `model.onnx`, given only the inputs the model declares, as in `MiniLmEmbedder.scala` |
| 6. "Newest first" on Alerts | By the alert's start |
| 7. Web container | nginx serves the built app and forwards `/api` to the API |

Also decided: each ticket's branch is merged straight into `dev`, without a pull request. A small `pytest` suite covers the rules, using fakes, so no code in this repo writes to MongoDB.

## Done
