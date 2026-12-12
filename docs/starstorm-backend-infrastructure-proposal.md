# StarStorm — Backend Infrastructure Proposal

Dec 12, 2026 · Omar Khalili

The StarStorm backend is one Python 3.11 FastAPI service that only reads MongoDB. It serves the six web pages over REST, pushes alert changes over Server-Sent Events, and runs free-text and similar-repo search with the same ONNX model, LSH hyperplanes and ranking rules as the Scala enricher. It runs in Docker next to the pipeline on a team laptop. Everything it reads is already produced by the finished pipeline (STA-5 to STA-23); this proposal covers F9 only.

The [tech spec](starstorm-tech-spec.md) summarises the whole system. Where this proposal and [contracts.md](https://github.com/StarstormBD/starstorm-pipeline/blob/dev/documents/contracts.md), [ERD.md](https://github.com/StarstormBD/starstorm-pipeline/blob/dev/documents/ERD.md) or [spec.md](https://github.com/StarstormBD/starstorm-pipeline/blob/dev/documents/spec.md) disagree, those win. Items marked **Proposed** are new here and need Omar's OK; everything marked **Decided** comes from an existing document.

## Decisions this proposal follows, and what it adds

| Area | Item | Source | Status |
| --- | --- | --- | --- |
| Stack | Python 3.11 + FastAPI, read-only over MongoDB with pymongo; the only Python in the project | ERD §5, constitution IV | Decided |
| Stack | One API service and one web app (React + Vite + Recharts); not split further | ERD §5, constitution VI | Decided |
| Live | New alerts pushed to the browser with Server-Sent Events at `/stream/alerts` | ERD R9, §6.1 | Decided |
| Endpoints | `/top`, `/alerts`, `/repos/{name}`, `/insights`, `/eval`, `/search`, `/stream/alerts` | ERD §6.1 | Decided |
| Badge | Every page shows source, replay speed and GitHub time reached, or "Live, about 1 h behind", from the `status` document | FR-011, contracts `status` | Decided |
| Search | Query embedded with all-MiniLM-L6-v2 (ONNX Runtime), 256 tokens, mean pooling, L2 norm; band keys from stored `lsh_config`; `{lshBands: {$in: keys}}`; exact cosine; top 10; ties by repo name | contracts "Search", ERD §5 | Decided |
| Search | Search never creates or changes `lsh_config`; no `lsh_config` = search fails | contracts | Decided |
| Search | "No results" (empty list) is different from "repo not found" and "repo has no usable embedding" | contracts | Decided |
| Accounts | No login, no user accounts, no cloud deployment | spec non-goals | Decided |
| Endpoints | Add `/health`, `/status`, `/windows`, `/repos/{owner}/{name}/similar`, `/insights/days` for what the pages need | spec US1, US6, FR-011 | **Proposed** |
| Paths | Repo paths take owner and name as two segments: `/repos/{owner}/{name}` | `_id` is `"owner/name"` | **Proposed** |
| Live | One poller in the API reads `alerts`, the latest `windows` document and `status` every 2 s and sends `alert`, `window` and `status` events on the one stream | MongoDB in Docker may not be a replica set (no change streams) | **Proposed** |
| Data access | Repo history and a repo's alerts are read by an anchored `_id` prefix (`^owner/name\|`), which uses the `_id` index, so the API needs no new indexes | contracts `_id` formats | **Proposed** |
| Search | Band layout read from `lsh_config` (`bands`, `rowsPerBand`), not hard-coded, so a switch to 21 × 6 needs no API code change | search-evaluation.md | **Proposed** |
| Layers | Routers → services → repositories, the only MongoDB code in repositories | — | **Proposed** |
| Tooling | uv for dependencies and lockfile; plain `requirements.txt` is the fallback | — | **Proposed** |
| Parity | A script compares the API's search with `SearchMain` on the 20 written queries before the demo | contracts ("must give the same results") | **Proposed** |

## Overview

StarStorm watches every public GitHub event and answers: which repos are gaining attention right now, and is that attention real? The Scala pipeline does all the computing and writes nine MongoDB collections. The backend turns those collections into answers the web app can show: the top 10 of the latest window, the alert feed with its suspicious badge and LLM reasons, a repo's history and README, the day's insights, the accuracy of each probabilistic structure, and search by meaning.

**Scope**

- **MUST (F9):** status badge, Rising now (top 10 and distinct-users chart), Alerts with live updates and filters, Repo detail, Insights, Accuracy.
- **SHOULD:** Search page and similar repos (F12 is SHOULD in the spec), category filter and reasons (F10), suspicious filter (F11). The data for all three already exists, so they are in this build.
- **Out:** anything that writes to MongoDB, Kafka or the config; login; cloud hosting.

## Non-functional requirements

| Requirement | Target | Notes |
| --- | --- | --- |
| Freshness | A new or changed alert reaches the browser within 30 s of the watermark passing the window's end (N2, SC-001) | Q2 opens alerts in 8.6 s median, 13.5 s p95 at 10x (STA-23); a 2 s poll leaves room |
| Recovery | API and web restart and reload everything from MongoDB (N3) | The API keeps no state of its own; the poller rebuilds its view on start |
| Read-only | The API never writes to MongoDB (constitution IV) | No insert, update, delete or index creation in the code |
| Load | A few browsers on one laptop | Course scale; no load target in the documents |
| Latency | Pages load in under 1 s; search in under 1 s at the replay day's size | **Proposed**; measured during the 10x run and reported |
| Hardware | Runs beside the pipeline on the demo laptop | The API adds one Python process and the ONNX model (about 90 MB on disk) |
| Reproducible | Starts with `docker compose up` like every other part (N5) | See Environments |

## Tech stack

| Layer | Choice | Why | Alternative |
| --- | --- | --- | --- |
| Language / framework | Python 3.11 + FastAPI | Decided in the ERD: search needs a backend, FastAPI gives validation, SSE and OpenAPI docs at `/docs` | — |
| MongoDB driver | pymongo (sync), routes as plain `def` so FastAPI runs them in its thread pool | Decided driver; sync code is simpler and fast enough at our scale | pymongo's async client |
| Embedding | onnxruntime + `tokenizers` (Hugging Face) + numpy, loading `data/models/all-MiniLM-L6-v2` | Same ONNX file and `tokenizer.json` the enricher runs through DJL (ERD §5) | sentence-transformers (pulls in PyTorch, much larger) |
| Live push | SSE through `StreamingResponse` (or `sse-starlette`) | Decided in the ERD; one-way, works with the browser's `EventSource`, which reconnects on its own | WebSockets |
| Validation | Pydantic models for every response | Response shapes become the contract with the web app (`/docs`) | — |
| Package management | uv with a committed `uv.lock` | **Proposed.** One tool for the venv and lockfile, same in Docker | pip + `requirements.txt` |
| Web | React + Vite + Recharts | Decided (ERD §5) | — |
| Runtime | Docker, one container next to the pipeline's | Constitution VI–VII | — |

## Application architecture

The API has three layers: **routers** (HTTP) → **services** (rules) → **repositories** (MongoDB). A background **poller** feeds the SSE stream.

- **Routers** parse query parameters with Pydantic, call one service function, return a response model. No MongoDB code.
- **Services** hold the rules from the spec: "latest completed window", "active on top, newest first", which alert fields count as a change, the badge text, the search steps and their "no results" cases.
- **Repositories** are the only code that talks to MongoDB. They use only `find`, `find_one`, `count_documents` and `aggregate` (read stages only).
- **Search** is its own package: the embedder (ONNX), the band-key function and the ranker, so the parity script can call them without HTTP.

**Folder structure (Proposed)**

```
starstorm-api/                  # or api/ inside starstorm-pipeline (open item 1)
├── app/
│   ├── main.py                 # FastAPI app, CORS, startup (Mongo client, model, poller)
│   ├── core/                   # settings from env, Mongo client, error shape, logging
│   ├── api/
│   │   ├── health.py           # /health
│   │   ├── status.py           # /status
│   │   ├── windows.py          # /top, /windows
│   │   ├── alerts.py           # /alerts
│   │   ├── repos.py            # /repos/{owner}/{name}, /similar
│   │   ├── search.py           # /search
│   │   ├── insights.py         # /insights, /insights/days
│   │   ├── eval.py             # /eval
│   │   └── stream.py           # /stream/alerts (SSE)
│   ├── schemas/                # Pydantic response models (camelCase, like the contracts)
│   ├── services/
│   ├── repositories/           # one module per collection
│   ├── search/                 # embedder.py, lsh.py (band keys), ranker.py
│   └── live/                   # poller.py: reads MongoDB, broadcasts to SSE clients
├── scripts/
│   ├── search_parity.py        # compares with SearchMain on the 20 written queries
│   └── smoke.py                # calls every endpoint once against a running stack
├── Dockerfile
└── pyproject.toml, uv.lock
```

**MongoDB notes**

- One `MongoClient` for the process, created at startup from `MONGO_URI` and `MONGO_DATABASE` (`mongodb://mongo:27017`, `starstorm` in Docker, as in the contracts' config table).
- Field names stay camelCase in responses, the same as the contracts, so the web app reads what the pipeline writes.
- BSON dates come back as UTC datetimes and are returned as ISO-8601 strings ending in `Z`.
- Large fields are projected out unless needed: `embedding` and `lshBands` never leave the API; `readme` only on Repo detail.

## Data model

The API reads all nine collections and writes none. Shapes are in [contracts.md](https://github.com/StarstormBD/starstorm-pipeline/blob/dev/documents/contracts.md); this table is only what the API reads and how.

| Collection | Used by | Query | Index used |
| --- | --- | --- | --- |
| `status` | badge on every page, `/health` | `find_one({_id: "producer"})` | `_id` |
| `windows` | Rising now, distinct-users chart | latest: sort `_id` desc, limit 1 (the `_id` is the ISO window start, so text order is time order); series: `_id` range | `_id` |
| `repo_windows` | Repo detail attention history | `{_id: {$regex: "^<escaped owner/name>\\|"}}`, sorted by `_id` | `_id` (anchored prefix) |
| `repos` | Repo detail, search candidates | by `_id`; candidates `{lshBands: {$in: keys}}` with projection `_id`, `embedding`, `textSource` | `_id`, `lshBands` (indexed by the enricher) |
| `alerts` | Alerts page, SSE, Repo detail | page: filters, then sort; repo: anchored `_id` prefix | `_id`; the collection holds hundreds per day, so filters scan it |
| `baselines` | Repo detail | by `_id` | `_id` |
| `insights` | Insights page | `{from: <day start>}` (4 documents per day) | collection is tiny |
| `eval_runs` | Accuracy page | all, or by `structure` | collection is tiny |
| `lsh_config` | search | `find_one({_id: "lsh"})`, cached in memory after the first read | `_id` |

**Read rules from the contracts**

- A repo may have only Q1 fields (never enriched) or only enricher fields (a description-only new repo with no stars yet). Every field outside `_id` is optional in the response models.
- `alerts.category`, `reason` and `explainedAt` are missing until the LLM answers. The API returns them as absent, and the category filter offers `unexplained` for them (the same word the `top_categories` insight uses).
- `alerts.baseline` is empty under the fixed rule or for a repo with no baseline.
- `windows.top10Approx[].attention` is the Count-Min Sketch estimate, not the exact count.
- `insights` for `trending_lead` don't exist for live days.

## API design

A REST API on port 8000. Every endpoint is a `GET` (the API is read-only).

**Conventions (Proposed)**

- JSON out; times in ISO-8601 UTC; field names camelCase as in the contracts.
- Errors share one shape: `{"error": {"code": "repo_not_found", "message": "..."}}`.
- MongoDB unreachable or timing out: 503 `service_unavailable`, never a 500.
- No authentication (no accounts in StarStorm). CORS allows only the web app's origin.
- The OpenAPI page FastAPI generates at `/docs` is the contract with the web app.

### Endpoints

| Area | Path | Purpose |
| --- | --- | --- |
| Health | `/health` | MongoDB ping, whether `status`, `lsh_config` and the ONNX model are available; 200 even when search is unavailable, with `search: false` |
| Badge | `/status` | The `status` document plus `label` (e.g. "Replay · 10x · GitHub time 15:05 UTC" or "Live, about 1 h behind"), `lastUpdated` (`githubTime`), `nextFileExpectedAt`, `delayed`. With no `status` document: `available: false` |
| Rising now | `/top?window=<ISO start>` | The latest completed window (or the one asked for): `windowStart`, `windowEnd`, `top10Approx`, `top10Exact`, `distinctUsersApprox`, `distinctUsersExact`, `totalEvents`, `noActivity` (true when `top10Approx` is empty). 404 `window_not_found` for an unknown window; 200 with `window: null` before the first window lands |
| Rising now | `/windows?from=&to=&limit=288` | Series for the distinct-users line chart: `windowStart`, `distinctUsersApprox`, `distinctUsersExact`, `totalEvents`, oldest first. Default: the last 288 windows (one day) |
| Alerts | `/alerts?status=&suspicious=&category=&limit=100&offset=0` | Active first, then newest first (by `start`, ties by `_id`). `status` = `active` / `closed`; `suspicious=true` keeps only flagged alerts; `category` is one of the six values or `unexplained`. Returns `items` and `total` |
| Alerts | `/stream/alerts` | SSE. Events: `alert` (the alert's full document after a change), `window` (the new latest window's `_id`), `status` (the new badge). A `: ping` comment every 15 s keeps the connection open |
| Repo | `/repos/{owner}/{name}` | The repo document without `embedding` and `lshBands`; `searchable` (has a usable embedding); `baseline` (from `baselines`, or null); `history` (its `repo_windows`, oldest first: `windowStart`, `stars`, `forks`, `attention`); `alerts` (its episodes, newest first). 404 `repo_not_found` |
| Repo | `/repos/{owner}/{name}/similar` | Up to 10 similar repos: `repo`, `score`, `label` (`README` / `description only`). 404 `repo_not_found`; 409 `repo_not_searchable` when it has no usable embedding; 503 `search_unavailable` without `lsh_config` |
| Search | `/search?q=` | Up to 10 repos for a free-text query: `repo`, `score`, `label`, plus `candidates` (how many repos shared a band key). Empty `results` when none share a band key. 422 `query_blank` for a blank query; 503 `search_unavailable` without `lsh_config` or the model |
| Insights | `/insights/days` | Days that have insight documents, newest first |
| Insights | `/insights?day=YYYY-MM-DD` | The day's `peak_hours`, `trend_duration`, `top_categories` and `trending_lead` rows; a missing query is returned as null (e.g. `trending_lead` on a live day). Default: the newest day |
| Accuracy | `/eval?structure=&dataset=` | `eval_runs` grouped by `structure` (`hll`, `cms_top10`, `cms_star_farm`, `bloom`, `lsh`), each run with `params`, `metric`, `error`, `extraMetrics`, `approx`, `exact`, `runAt` |

The ERD's `/repos/{name}` becomes `/repos/{owner}/{name}` because the name has a slash in it. The web app encodes each segment.

## Deep dives: features and edge cases

### Status badge (FR-011, F13)

- **Replay:** "Replay · {speed}x · GitHub time {githubTime as HH:MM UTC}".
- **Live:** "Live, about 1 h behind", with "last updated: GitHub time HH:MM · next file expected ~HH:MM" from `githubTime` and `nextFileExpectedAt`.
- **Delayed:** when `delayed` is true, "GH Archive file delayed" (the producer sets it after 30 minutes late; the API doesn't compute it).
- The badge is read-only: there is no endpoint that changes source or speed.

### Rising now (US1, F2, F3)

- The latest document in `windows` is the latest **completed** window: Q1 writes a window only once the watermark has passed it. The last 3 windows of a replay never complete, as the contracts note for `peak_hours`.
- The page shows `top10Approx` (the Count-Min Sketch answer, which is what the course grades). `top10Exact` is returned too, so the page can mark repos that differ (**Proposed**: a small "matches exact: 9/10" note supports SC-002 in the demo).
- **Quiet window:** `top10Approx` empty → `noActivity: true`, and the page shows that window with a "no activity" note, not an error. **Fewer than 10 repos:** only those are listed.
- **Updates without reload:** the SSE `window` event tells the page to fetch `/top` again.

### Alerts and the live stream (US2, US4, F4, F10, F11)

- **Order:** active alerts first, then by `start`, newest first. "Newest" is read as the episode's start; open item 6 if the team meant the latest update.
- **What a change is:** any difference in `status`, `updatedAt`, `latestScore`, `peakScore`, `durationMinutes`, `end`, `suspicious`, `starFarmShare`, `category` or `reason`. That covers Q2's updates and closes and the explainer's later answer.
- **Poller (Proposed):** one task in the API process reads every alert's small fields every 2 s (`SSE_POLL_SECONDS`), compares them with what it saw last, and sends each changed alert to every open stream. At hundreds of alerts per day that is one small query, not a load. It also reads the latest `windows` `_id` and `status.updatedAt` and sends `window` and `status` events when they change.
- **Why not change streams:** they need MongoDB to run as a replica set. If the compose Mongo is started as a single-node replica set (`--replSet`), the poller can be swapped for a change stream with no change to the endpoints (open item 2).
- **Reconnects:** the browser's `EventSource` reconnects on its own; the page fetches `/alerts` again on every (re)connect, so nothing is missed while it was away (N3).
- **Missing reason:** normal until the explainer answers; at 10x, 129 of 255 alerts never get one because the repo has no README or description (STA-23).

### Repo detail (US3, F5, F6, F7, F10, F12)

- `enrichStatus`: `pending` → "README not fetched yet"; `not_found` → "This repo no longer exists on GitHub"; `fetched` without `readme` → "No README".
- **Attention history:** the repo's `repo_windows` rows, oldest first. Only windows with attention > 0 are stored, so gaps are quiet windows and the chart draws them as zero.
- **Baseline:** `meanAttention` and `stddevAttention` per 5 minutes, or "no baseline" (the "≥ 10 with no baseline" alert case).
- **Alerts:** the repo's episodes with category and reason.
- **Similar repos:** loaded separately from `/similar`, so a slow search never holds up the page.

### Search and similar repos (US6, F12)

The steps are the contracts' steps, done in Python:

1. **Query embedding.** Free text: trim; blank → 422. Tokenize with `tokenizer.json`, truncate to 256 tokens, run the ONNX model, mean-pool the last hidden state over the attention mask, L2-normalise. Similar repos: the stored `embedding` as it is.
2. **Band keys.** Load `lsh_config` (cached). For band `b` in `0..bands-1`, bits come from hyperplanes `rowsPerBand·b` to `rowsPerBand·b + rowsPerBand − 1`, in order; bit = 1 when `dot(hyperplane, q) ≥ 0`. Key = `"{b}-{bits}"`, e.g. `"3-10110010"`. With 16 × 8 this is exactly the contracts' rule.
3. **Candidates.** `find({lshBands: {$in: keys}}, {embedding: 1, textSource: 1})`, plus `_id: {$ne: source}` for similar repos. Each repo once.
4. **Re-rank.** Cosine `dot(q, e) / (|q| |e|)` in float64 with numpy. Skip an embedding that is not 384 numbers, holds NaN or infinity, or is all zeros.
5. **Result.** At most 10, highest score first; exactly equal scores by `_id`, A to Z. No minimum score.

**Parity with Scala (Proposed check).** `scripts/search_parity.py` runs the 20 written queries and 20 similar-repo lookups through the API code and compares with `SearchMain` on the same database: the query embeddings should agree to within float rounding (cosine between the two ≥ 0.9999), and the top-10 lists should match except where two scores differ only in the last digits (the contracts allow this). A band bit can flip when a dot product is almost exactly zero; the script reports how many keys differ.

**Cost.** At 16 × 8 a query reads about 10.6% of searchable repos as candidates (STA-13). Each candidate carries 384 doubles (about 3 KB in BSON), so 10,000 candidates is roughly 30 MB read from MongoDB. At the replay day's size (tens of thousands of repos) that stays well under a second; at 21 × 6 it would be about 3.6 times as much.

### Insights (US7, F7)

- One call returns the day's four insights. Peak hours are compared by `events / windows`, because the last hour of a replay has 9 windows, not 12 (contracts).
- `trend_duration` leaves out active alerts; `top_categories` counts unexplained alerts as `unexplained`; `trending_lead` is null on live days.

### Accuracy (US5, F8)

- Runs grouped by structure, so the page can draw error against memory across settings (at least 3 per structure).
- STA-13's LSH runs live in the separate `starstorm_eval` database. Unless they are copied into the team database, the Accuracy page has no LSH rows (open item 4).

### Edge cases

| # | Situation | How we handle it |
| --- | --- | --- |
| 1 | Pipeline not started, MongoDB empty | `/status` → `available: false`; `/top` → `window: null`; lists empty. Pages show "waiting for data", not errors |
| 2 | MongoDB down or restarting | 503 `service_unavailable`; the poller logs and retries every 2 s; streams stay open and resume |
| 3 | API restarts | Nothing lost: the poller rebuilds its view from MongoDB, and browsers reconnect and refetch (N3) |
| 4 | Quiet window | `noActivity: true`; page shows the window with a note |
| 5 | Fewer than 10 repos in a window | Only those |
| 6 | Alert with no category or reason yet | Fields absent; shown without a reason; appears live when the explainer answers |
| 7 | Alert updated in place every window | One row per episode; SSE sends the new version; the page replaces the row by `_id` |
| 8 | Repo only in `repos` from the enricher (description-only, no stars) | Detail page shows description and similar repos, no history |
| 9 | Repo renamed or deleted on GitHub | `enrichStatus = not_found`; the page says so |
| 10 | Repo name with special characters (`.`, `-`, `_`) | Escaped before the `_id` prefix regex |
| 11 | No `lsh_config` | `/search` and `/similar` → 503 `search_unavailable`; the rest works |
| 12 | Damaged embedding in a candidate | Skipped (contracts) |
| 13 | No repo shares a band key with the query | Empty list, shown as "no similar repos found" (US6 scenario 2) |
| 14 | Live mode, file late | `/status` carries `delayed`; the page shows "GH Archive file delayed" and the last completed results |
| 15 | Live day insights | `trending_lead` null; the page hides that chart |
| 16 | README with HTML or scripts | The web app renders Markdown sanitized; LLM reasons as plain text |
| 17 | Q2's alert order problem (STA-23) | The API shows what is in `alerts`; at 10x no alert was wrong |

## Background tasks

There are no scheduled jobs: the pipeline does all the computing. The only background task is the live poller (2 s), started with the app and stopped on shutdown. If it fails, it logs and keeps trying; the REST endpoints are unaffected.

## Security

- **Read-only by construction:** repositories use only read operations. **Proposed:** if the compose MongoDB gets authentication later, the API connects as a user with only the `read` role on `starstorm`.
- **No secrets** in the API: it needs neither GitHub tokens nor the Groq key. Nothing to add to `.env`.
- **Local only:** the API and web ports are bound to the laptop. No accounts, so nothing to protect beyond that.
- **CORS:** only the web app's origin (`http://localhost:5173` in development).
- **Untrusted content:** READMEs (from GitHub), descriptions and LLM reasons are rendered as untrusted text by the web app.
- **Input limits:** `q` up to 500 characters (the model reads 256 tokens anyway); `limit` capped at 500.

## Environments and deployment

One environment: the team laptop running the pipeline in Docker.

| | Development | Demo |
| --- | --- | --- |
| API | `uv run uvicorn app.main:app --reload` against the compose MongoDB on `localhost:27017` | `api` service in `docker compose`, `MONGO_URI=mongodb://mongo:27017` |
| Web | `npm run dev` (Vite, port 5173) | `web` service in `docker compose` |
| Model | `data/models/all-MiniLM-L6-v2`, the same files the enricher uses | mounted read-only into the `api` container |
| Data | the 10x replay, or a copy of the team database | full 10x replay of 12 March 2025 |

**Settings (env, Proposed):** `MONGO_URI`, `MONGO_DATABASE` (`starstorm`), `MODEL_DIR` (`data/models/all-MiniLM-L6-v2`), `SSE_POLL_SECONDS` (2), `CORS_ORIGINS`.

**Image:** `python:3.11-slim`, dependencies installed from the lockfile, started with `uvicorn`. The image does not contain the model; `data/` is gitignored and filled by the download script.

## Observability

- Logs to stdout, read with `docker compose logs api`. One line per request: path, status, time.
- Search logs the number of band keys, candidates and milliseconds per query, which gives the report real numbers for production search (the STA-13 timings are JVM in-memory only).
- `/health` for a quick check before the demo.
- No error-tracking service: course scale, no cloud.

## Backup and recovery

- The API holds no data. Everything comes from MongoDB.
- MongoDB can be rebuilt by replaying 12 March 2025 (2 h 24 min at 10x) and rerunning the batch jobs.
- **Proposed:** a `mongodump` of the team database after the final 10x run, so the demo can be restored in minutes instead of replaying for hours.

## Scalability

At course scale the first limits are the laptop's RAM and CPU, which the pipeline already uses (STA-23: 10x sustained, 50x not with every service running).

| # | Bottleneck | Warning sign | Action |
| --- | --- | --- | --- |
| 1 | Laptop memory with the whole stack plus the API | Swapping, Spark slowing down | Run the demo at 10x; the API is a small share next to the Spark drivers (1 GB each) |
| 2 | Search candidates read from MongoDB | Search over 1 s | Keep the projection to `embedding` and `textSource`; at 21 × 6 expect about 3.6 times the reads |
| 3 | Alerts filtered by scanning | Alerts page slow after many live days | Ask the pipeline side for an index on `alerts {status, start}` |
| 4 | Many browsers on the stream | Rising CPU in the poller | One poller per process already serves every stream; not expected at our scale |

## Cost estimate

| Item | Cost |
| --- | --- |
| Hosting | None: team laptops, no cloud (non-goal) |
| API dependencies | Open source (FastAPI, pymongo, onnxruntime, tokenizers, numpy) |
| Model | all-MiniLM-L6-v2, already downloaded for the enricher |
| LLM | Groq free tier, used by the pipeline's explainer only; the API makes no LLM calls |

## Risks

| Risk | Effect | Mitigation |
| --- | --- | --- |
| Two days to the deadline, no F9 ticket | Pages unfinished at submission | Build in the phase order of the tech spec (§14): badge, Rising now and Alerts first |
| Python and Scala search disagree | Search results differ from the report's evaluation | Same ONNX file and tokenizer; parity script before the demo |
| Search recall below target at 16 × 8 | Similar lists miss some true neighbours | Reported honestly (constitution VII); the API follows `lsh_config`, so 21 × 6 needs no API change |
| Alert order problem | A wrong alert in the demo | Demo at 10x; fix is with Ahmed and Remaa |
| No change streams | Live updates every 2 s instead of instantly | Well inside the 30 s target |
| Laptop memory | Pipeline slows when the API is added | Measure during the full 10x run; the 8 GB case is already open (SC-004) |

## Open items

1. **Repository.** The ERD header says the API goes in a separate repo. The constitution (VII) and the course brief want one `docker compose up` and one public repo with run steps and commits from everyone. **Recommendation:** `api/` and `web/` folders inside `starstorm-pipeline`, with `api` and `web` services in its `docker-compose.yml`. A separate repo works too, but its compose has to join the pipeline's network and the README has to explain two repos.
2. **Change streams.** Is the compose MongoDB a replica set? If yes, the poller can become a change stream; if no, keep polling.
3. **Indexes.** None are needed for the replay day. If live mode runs for several days, who adds `alerts {status: 1, start: -1}`? The API can't (read-only).
4. **LSH rows on the Accuracy page.** Copy STA-13's 8 documents from `starstorm_eval` into the team database's `eval_runs`, or leave LSH to the report?
5. **ONNX file name.** Which file in `data/models/all-MiniLM-L6-v2` the enricher loads (and whether the model takes `token_type_ids`), so the API loads the same one.
6. **"Newest first" on the Alerts page.** By episode start (proposed) or by last update?
7. **Web container.** Vite preview or a static nginx container for the demo build.
8. **F9 ticket.** Add F9 (and optionally one ticket per phase) to Linear so the work shows in the project and in the contribution statement.
