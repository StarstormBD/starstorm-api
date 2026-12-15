# Progress

What is built in this repo, how it was checked, and what was decided. One entry per Linear ticket (project "StarStorm API").

## Tickets

| Ticket | What | Status |
|---|---|---|
| STA-25 | FastAPI skeleton, settings, Mongo client, `/health` | Done |
| STA-26 | `/status` for the source badge | Done |
| STA-27 | `/top` and `/windows` | Done |
| STA-28 | `/alerts` with filters and ordering | Done |
| STA-29 | Live stream `/stream/alerts` (SSE) with the poller | Done |
| STA-30 | Web: shell, badge, Rising now, Alerts | Done |
| STA-31 | `/repos/{owner}/{name}` | Done |
| STA-32 | `/insights` and `/eval` | Done |
| STA-33 | Web: Repo detail, Insights, Accuracy | Done |
| STA-34 | Search engine: embedding, band keys, ranking | Done |
| STA-35 | `/search` and `/repos/{owner}/{name}/similar` | Done |
| STA-36 | Search parity with the Scala `SearchMain` | Done |
| STA-37 | Web: Search page and similar repos | Done |
| STA-38 | Docker compose, smoke script, README, full check | Done |
| STA-39 | Redesign of the web app as a transit network, with new read-only endpoints | Done, not merged |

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

### STA-25: API skeleton (12 Dec)

**Built**

- `app/` in three layers: `api/` (routes) → `services/` (rules) → `repositories/` (the only MongoDB code). Settings from the environment or a local `.env` (`.env.example` lists them).
- `app/core/mongo.py`: one client for the process. Repositories get a `ReadOnlyDatabase` with only `find`, `find_one` and `count_documents`, so they have no way to write.
- `app/core/errors.py`: every error is `{"error": {"code", "message"}}`. MongoDB down or timing out is a 503 `service_unavailable`.
- `app/core/logging.py`: one log line per request with its path, status and time.
- `/health`: MongoDB, `status`, `lsh_config`, the model files, and whether search can run.
- `Dockerfile` (python:3.11-slim, dependencies from `uv.lock`, not root). The model is mounted, not copied in.

**Checked**

- `/health` and `/docs` answer 200 against the demo database, from the host and from the container.
- MongoDB stopped: `/health` gives the 503 after about 3 s. Started again: 200, without restarting the API.
- `tests/test_read_only.py` scans `app/` and `scripts/` for every pymongo write or index call and finds none.

**Decided**

- `/health` is itself a 503 when MongoDB is down, like every other endpoint. It stays 200 when only search is unavailable.
- MongoDB gets 3 s to answer instead of pymongo's 30 s, so a page shows the problem quickly.

### STA-26: `/status` for the source badge (12 Dec)

**Built**

- `GET /status`: the producer's `status` document plus `label`, the badge's text. Fields the document doesn't have are left out, such as `speed` in live mode.
- With no `status` document: 200 with only `available: false`.

**Checked**

- Recorded 10x run: "Replay · 10x · GitHub time 23:59 UTC".
- With made-up documents, in the tests: a live run ("Live, about 1 h behind", with the next file's time), a delayed file, a replay that has sent nothing yet, and no document.
- POST, PUT, PATCH and DELETE all give 405, and a test checks that every endpoint is a GET. Nothing can change the source or speed.

### STA-27: `/top` and `/windows` for Rising now (12 Dec)

**Built**

- `GET /top`: `{"window": {...}}` for the latest finished window or, with `?window=`, the one starting then. `window` is null before the first one. An unknown window is a 404 `window_not_found`.
- `GET /windows?from=&to=&limit=288`: the distinct-users series, oldest first. `from` is included, `to` is not.

**Checked**

- All 285 windows of the recorded 10x run: `/top` equals the `windows` document in every field. The approximate top 10 matches the exact one 10 out of 10 in every window.
- Live, with recorded windows played back one by one: `/top` showed each of them in turn.
- In the tests, because the recorded day has no such window: a quiet window (`noActivity: true`), one with 3 repos, an unknown and a malformed window, and an empty database.
- 5 to 8 ms per request on the full day.

**Decided**

- "Latest" means the newest window that has its top 10. Two Spark queries write each `windows` document, and the distinct users usually land a few seconds before the top 10. Without this rule, each new window would first show as "no activity". The playback hit that gap on 55 polls and never showed the window early.
- Fields stored as `null` are left out, like missing ones (`app/core/documents.py`). Spark writes an empty optional as `null`: 149 of the 255 recorded alerts have `baseline: null`.

### STA-28: `/alerts` with filters and ordering (12 Dec)

**Built**

- `GET /alerts?status=&suspicious=&category=&limit=100&offset=0`: `items` and `total`. Active alerts first, then by start, newest first, ties by `_id`.
- `category=unexplained` finds the alerts the LLM hasn't answered.
- A wrong filter value is a 422 with the allowed ones, not an empty list.

**Checked**

- All 72 filter combinations on the 255 recorded alerts, against a filter and sort done separately in plain Python: same alerts, same order, same totals. The slowest took 38 ms.
- `baseline`, `end`, `category`, `reason` and `explainedAt` are absent when they have no value: 149 alerts have no baseline, 3 no end, 129 no reason.
- No recorded alert is suspicious, so `suspicious=true` is empty on that day. The filter itself is covered by a test with made-up alerts.

**Decided**

- "Newest first" is by the episode's start (open item 6).

### STA-29: live stream `/stream/alerts` (12 Dec)

**Built**

- `app/live/poller.py`: one task per API process reads the alerts, the newest window and the status every 2 s, compares them with the last time, and broadcasts what changed.
- `app/live/broadcast.py`: one queue per open browser.
- `GET /stream/alerts`: events `alert` (the full alert), `window` (its start) and `status` (the badge), with a `: ping` every 15 s. It uses FastAPI's own SSE support, so there is no extra library.

**Checked**, with the first windows of the recorded run played back into a scratch database:

- All 22 alert changes arrived, opened, updated, closed and explained. From MongoDB to the stream: median 1.2 s, at most 2.0 s.
- Every alert's last event equals its final state in MongoDB.
- MongoDB restarted in the middle: the same stream stayed open and the next change arrived.
- In Chrome, on one page with no reload: a new alert came in as active without a reason, and the same alert came again later with its category and reason.

With the recorded 8.6 s median from the watermark to MongoDB at 10x, a new alert reaches the browser in about 10 s. The target is 30 s (N2).

**Decided**

- A `window` event is sent when the window's top 10 is in, and once more if its distinct users come later.
- The first poll after a start sends nothing: the page loads its data on every (re)connect.
- A browser that stops reading is cut off after 1,000 waiting events. It reconnects and loads everything again.
- An alert with missing fields no longer breaks `/alerts`: the repo and the start are also in the `_id`.

### STA-30: web app shell, source badge, Rising now and Alerts (12 Dec)

**Built**

- `web/`: React, TypeScript, Vite and Recharts. One top bar with the pages and the source badge, light and dark themes, and layouts for laptop, tablet and phone. The font is bundled, so the app needs no internet.
- `src/live/LiveProvider.tsx`: one live connection for the whole app. It updates the badge, loads the top 10 and the chart again on each new window, and puts each changed alert into every loaded list by its `_id`.
- **Rising now:** the top 10 with the "Matches exact: n/10" note, and the distinct-users chart with its numbers as a table.
- **Alerts:** active on top, with filters for status, category and suspicious only. The filters are in the address, so a filtered list can be shared. Changed rows light up for a few seconds.
- Insights, Accuracy, Search and Repo detail are in the navigation or linked, and say they aren't built yet.

**Checked** in Chrome, starting from an empty scratch database into which the recorded run was played:

- Both pages went from "Waiting for data" through all 7 windows and every alert change (opened, updated, closed, explained) without a reload.
- Cases the recorded day doesn't have: a quiet window, a suspicious alert, the fixed rule, live mode with a delayed file, and an LLM reason containing HTML, which shows as plain text.
- MongoDB stopped: the page says so, and recovers by itself.
- API stopped: the badge shows "Reconnecting" and the rows stay. Once it is back, the page has the change it missed and the next live one.
- No sideways scrolling at 390 px and 820 px, and no console errors.

**Fixed on the way**

- After a switch from the replay to live mode, the newest 288 windows can span from March 2025 to today. The chart now shows only the 24 hours up to the newest window.
- Vite's dev proxy kept the live stream open after the API behind it had stopped, so the app never reconnected. `vite.config.ts` closes it now. nginx has to pass the same check in STA-38.

**Decided**

- The alerts table calls the baseline "Usual score". An alert without one says "No baseline", and one opened by the fixed rule says "Fixed threshold".

### STA-31: `/repos/{owner}/{name}` (12 Dec)

**Built**

- `GET /repos/{owner}/{name}`: the `repos` document without `embedding` and `lshBands`, plus `searchable`, `baseline` (or null), `history` (oldest first) and `alerts` (newest first). 404 `repo_not_found`.
- `app/search/vectors.py`: the one rule for a usable embedding (384 finite numbers, not all zero, with a `textSource`). Search uses it too.

**Checked**

- The ticket's four repo types on the recorded data: alerted (`openai/openai-agents-python`), gone from GitHub (`ahujasid/blender-mcp`), no README (`arizoide/bingoTII`), and a new repo with only its description. Also one that was never enriched.
- All 189 alerted repos and 150 others against the collections: history, alerts, totals and README equal for all 339. Median 13 ms, slowest 105 ms.
- The `_id` prefix query reads only the repo's own index entries: 286 for 285 rows.

**Decided**

- A repo with rows in `repo_windows` but no `repos` document yet is shown, not a 404. Q1 writes the two a moment apart, so a click from Rising now can land in between.

### STA-32: `/insights` and `/eval` (12 Dec)

**Built**

- `GET /insights/days`: the days that have insights, newest first.
- `GET /insights?day=`: the day's `peak_hours`, `trend_duration`, `top_categories` and `trending_lead`, by default for the newest day. One the batch job didn't write is null.
- `GET /eval?structure=&dataset=`: the accuracy runs of all five structures, smallest memory first. A structure without runs is listed with an empty list, so the page can say so.

**Checked**

- The four insights of 12 March come back identical to MongoDB: 360, 252, 6 and 29 rows.
- HyperLogLog, both Count-Min Sketches and the Bloom filter have 3 settings each. These are fresh `batch-eval` runs on this PC, and their errors are the ones already in the pipeline's `PROGRESS.md`.
- In the tests: a live day without `trending_lead`, an empty database, and the grouping and filters of `/eval`.

**Open**

- LSH has no runs yet. STA-13's 8 documents are in `starstorm_eval`, which isn't on this PC. Once Omar has Reem's export, one `mongoimport` loads them and `/eval` shows them without a code change.

### STA-33: Repo detail, Insights and Accuracy pages (12 Dec)

**Built**

- **Repo detail:** description, topics, why it's trending (the LLM's category and reason, marked as written by an AI model), new stars and forks, usual attention, the attention chart with quiet windows as zero and alerts shaded, its alerts, and the README. Its messages cover a README not fetched yet, a repo gone from GitHub, no README, and an unknown repo.
- **Insights:** peak hours as a map of hour × event type by events per window, trend durations, categories, and GitHub Trending against our alerts. That last one is hidden when a day has none.
- **Accuracy:** for each structure its job, the team's target and how many settings meet it, error against memory, and every run with memory and time next to the exact answer.
- READMEs go through `rehype-sanitize`, which keeps what GitHub itself allows. Relative links and images point at the repo on GitHub.

**Checked** in Chrome on the recorded day, light and dark, at 1440 px and 390 px:

- The numbers match the batch job and the pipeline's notes: 252 closed trends, median 5 minutes, longest 6 h 45 min; 126 of 255 alerts with a category; 3 of 29 Trending repos alerted.
- A README with scripts, event handlers, frames, forms, `javascript:` links and a full-screen cover: nothing ran and nothing of it was left on the page. The same in `Readme.test.tsx`.
- LSH drawn from sample rows in a scratch database, so the section is ready for Reem's export. On the demo database it says no runs are recorded.

**Fixed on the way**

- An OK answer that isn't JSON was taken as data, and one broken page blanked the whole app. Both now show a message, and the navigation stays.

**Decided**

- No repo of that day was alerted before it was on GitHub Trending, so there is no "hours earlier" to draw. The chart shows each Trending repo's highest attention and which ones alerted.
- The targets on the Accuracy page are the team's own: spec SC-002 and SC-003, and the HyperLogLog decision of 1 December.

### STA-34: search engine (12 Dec)

**Built**, in `app/search/`, usable without HTTP:

- `embedder.py`: all-MiniLM-L6-v2 with ONNX Runtime, from the enricher's own `model.onnx` and `tokenizer.json`. 256 tokens, mean pooling over the mask, length 1.
- `lsh.py`: band keys from the stored `lsh_config`, with its own `bands` and `rowsPerBand`. Read once, never written.
- `ranker.py`: exact cosine in float64, top 10, equal scores by name.
- `engine.py`: the three steps, with a log line per query giving keys, candidates and milliseconds.

**Checked** on the recorded data:

- The band keys of all 48,450 stored embeddings, worked out again: identical to the stored `lshBands`, 0 of 775,200 keys different.
- Speed over 5 rounds of the 20 written queries, from the host: median 0.4 s, 95% within 0.65 to 0.8 s, and one of 100 over 1 s (1.03 s). About 3,900 candidates per query, 6,427 at most. Embedding takes 5 ms, MongoDB about 320 ms, ranking about 65 ms.

**Decided**

- Sums are added in the same order as the Scala loops (`ordered_sum`). Repos with the same description have the same embedding and must get exactly the same score, so that they are ranked by name. numpy's own matrix product can round them differently.
- Candidates' embeddings are read from MongoDB's bytes (`raw_embeddings.py`), because decoding them the usual way took half of the time and one query went over 1 s. All 48,450 come out identical to pymongo's. Anything that isn't 384 doubles is decoded the usual way.
- `tokenizer.json` says 128 tokens. The enricher uses 256, so the API does too.

### STA-35: `/search` and `/repos/{owner}/{name}/similar` (12 Dec)

**Built**

- `GET /search?q=`: up to 10 results with `repo`, `score` and `label` ("README" or "description only"), and `candidates`, the number of repos compared. At most 500 characters.
- `GET /repos/{owner}/{name}/similar`: the same answer for one repo, from its stored embedding, never with the repo itself.

**Checked**

- All 20 written queries give 10 ranked results on the recorded data, and 60 random searchable repos all answer.
- The different answers, on real repos: 404 `repo_not_found`, 409 `repo_not_searchable` (`arizoide/bingoTII`, which has no text), 422 `query_blank`. In the tests: an empty list when nothing shares a band key, 503 `search_unavailable` without `lsh_config` or the model, and 503 `service_unavailable` when MongoDB is down.

**Decided**

- `/similar` works without the model, because it needs only the stored embedding. That follows the proposal and the Scala `SearchMain`. The ticket's "both" reads as if it didn't.
- The model is loaded in the background at startup, so the first search isn't slow.

### STA-36: search parity with the Scala `SearchMain` (12 Dec)

**Built**

- `scripts/search_parity.py` (`uv run python -m scripts.search_parity`, about 2 minutes): the 20 written queries and 20 similar-repo lookups through `app/search` and through the pipeline's own jar. It compares the embeddings, band keys, names, order, labels and scores, and ends with an error on any difference the contracts don't allow. Nothing in the pipeline was changed.

**Result**, on the recorded 10x data (48,450 searchable repos, 16 bands × 8 bits), for the report:

| Check | Result |
|---|---|
| Query embeddings, 20 queries | lowest cosine 1.000000000000, largest difference in one number 2.0e-07 |
| Band keys of those queries | 0 of 320 differ |
| Free-text top 10s | 20 of 20 identical, 0 with ties in another order |
| Similar-repo top 10s | 20 of 20 identical, 0 with ties in another order |
| Unexplained differences | 0 |

The 20 similar-repo lookups are the same on every run: 10 repos embedded from their README and 10 from a description only.

**Checked**

- That the script can fail: tests with a swapped order, another repo in last place, a different score, a different label and missing results are all reported. They found two cases the first version let through.
- `SearchMain` prints scores with 4 decimals, so scores are compared to that precision.

### STA-37: Search page and similar repos (12 Dec)

**Built**

- **Search:** describe a project, get up to 10 repos with their similarity and "README" or "description only". The query is in the address, so a search can be shared and the back button works. Three of the written queries are offered as examples.
- **Repo detail:** "Similar repositories" next to the README, loaded on its own. A repo without a README or description gets a short note instead.

**Checked** in Chrome on the recorded data:

- All 20 written queries typed into the page: each shows its results.
- With the similar-repos lookup slowed to 4 seconds, the rest of the repo page was there within 1 second.
- The messages for nothing found and for search not being ready, both with mocked answers. The recorded data never gives an empty search.
- No sideways scrolling at 390 px, and no console errors.

### STA-38: docker compose, smoke test, README (12 Dec)

**Built**

- `docker-compose.yml`: `api` and `web`, joining the pipeline's Docker network, with the model mounted read-only. Ports 8080 (app) and 8000 (API), on this PC only.
- `web/`: built with Node, served by nginx, which forwards `/api` and passes the live stream on as it comes. A content security policy keeps the browser from running anything a README could bring in.
- `scripts/smoke.py` (`uv run python -m scripts.smoke`): calls every endpoint and page once. It compares itself with the API's own list, so a new endpoint can't be left out.
- `README.md`: running it with the pipeline or from a dump of a recorded day, settings, development, troubleshooting.
- `data/dumps/starstorm-demo.archive.gz` (212 MB, not in git): the recorded 10x day with its insights and accuracy runs. It restores in a few minutes.
- `docs/screenshots/`: all pages, for the report.

**Checked**

- A fresh clone from GitHub, an empty MongoDB and only the README's commands: the dump restored 673,067 documents, the smoke test passed, and all six pages opened without a console error. Both test suites pass there too (105 Python, 25 web).
- Live, through the containers, at the real 10x pace: recorded windows and alerts played back, one window every 30 s. Each was on the open page within 2 s of reaching MongoDB, reasons included.
- The API stopped, removed and replaced under an open page: "Reconnecting", then live again. This is the check Vite's proxy failed in STA-30.
- An empty database: every endpoint answers, and every page says what it is waiting for.

**Search timings for the report**, inside Docker, 5 rounds of the 20 written queries, 48,450 searchable repos, about 3,900 repos compared per query:

| Step | Median | 95% within | Slowest |
|---|---|---|---|
| Whole search, in the browser's eyes | 194 ms | 386 ms | 524 ms |
| Embedding and band keys | 5 ms | 9 ms | 45 ms |
| Candidates from MongoDB | 129 ms | 263 ms | 670 ms |
| Exact ranking | 49 ms | 114 ms | 274 ms |

The steps include one warm-up search of 989 ms, which the first row leaves out. The pipeline wasn't running: next to it, searches will be slower. The API used about 300 MB of memory and the web container 8 MB.

**Not done**

- The full 10x replay with the app open. Omar had already run it (STA-23) and asked to use its results, so its database and `stress-test.md` stand in for it. The API next to the running pipeline hasn't been measured.

### STA-39: the redesign (14 Dec)

**Built**

- A new look for every page: the pipeline as a transit network. Each Kafka topic is a line with its own colour on every page; Barlow and Barlow Condensed; night colours by default, day colours with the sun button. No feature was removed.
- **Network** (new home page): the pipeline as a map, with live figures at each station, trains at the measured rate, a card per station, line status, arrivals, service alerts and the event mix. Rising now moved to `/rising`.
- **Rising now**: a departures board, checked against the exact top 10; people active with the HLL error; the day's busiest repositories with a pattern of all 288 windows.
- **Alerts**: a 24-hour timeline of every alert above the list.
- **Search**: the map of meaning. The query lands as "You are here", the candidates that share a band key light up, and lines run to the top 10. A funnel shows embedded → candidates → best similarity, with the query's 16 band keys.
- **Accuracy**: the HLL error and the CMS top-10 overlap of every window, measured live, above the batch runs.
- **Insights**: the event mix window by window, from the stream, above the batch insights.
- On every page: a command palette (Ctrl+K), a guided tour for the presentation, toasts for new alerts.
- API, read-only: `/pipeline`, `/timeline`, `/leaderboard`, `/lookup`, `/meaning-map`, `/meaning-map/route`. `ReadOnlyCollection` gained `estimated_document_count` and `aggregate`, which refuses `$out` and `$merge` (tested).

**Checked**

- `uv run pytest` (107), `uv run ruff check .`, `npm test` (25), `npm run build`.
- Against the running pipeline at 10x, through Docker: the smoke test calls all 18 endpoints and 7 pages. The map of meaning is built at start-up (15 s with 2,214 embedded repos) and answers in about 30 ms after that.
- Every page at 1440 and 390 px in Chromium, no console errors.

**Not done**

- The search parity script wasn't rerun: search itself didn't change, `route()` only reuses its steps.

## Still open

- **LSH on the Accuracy page:** needs Reem's export of the 8 `eval_runs` documents from `starstorm_eval`. To load it into the demo database: `docker cp lsh.json starstorm-demo-mongo-1:/lsh.json`, then `docker exec starstorm-demo-mongo-1 mongoimport --db starstorm --collection eval_runs --file lsh.json`. Then make the dump again.
- **The repo is private**, and the course asks for a public one by 14 December.
- **`main`** still holds only the first commit. It gets the release when Omar says so.

## Dashboard separation

The React dashboard moved to StarstormBD/starstorm-frontend. Compose and smoke checks here now target only FastAPI. Earlier web milestones are historical.
