# StarStorm Tech Spec

| | |
|---|---|
| **Course** | Big Data Engineering (10672333), Fall 2026 · Dr. Hamed Abdelhaq · An-Najah National University |
| **Product** | StarStorm: GitHub Trend Radar (Scala pipeline over GH Archive, plus a read-only Python API and a React web app) |
| **Team** | Omar Khalili (12217955, lead) · Ahmed (12220320) · Reem (12116170) · Remaa Saleh (12325356) |
| **Status** | Draft v0.1, 12 Dec 2026. Written so the API and web app (F9) can be built from it |
| **Sources** | [constitution.md](https://github.com/StarstormBD/starstorm-pipeline/blob/dev/documents/constitution.md), [ERD.md](https://github.com/StarstormBD/starstorm-pipeline/blob/dev/documents/ERD.md) (ERD-01 v0.2 plus the 1 Dec changes), [spec.md](https://github.com/StarstormBD/starstorm-pipeline/blob/dev/documents/spec.md), [contracts.md](https://github.com/StarstormBD/starstorm-pipeline/blob/dev/documents/contracts.md) (STA-5), [team-split.md](https://github.com/StarstormBD/starstorm-pipeline/blob/dev/documents/team-split.md), [course-brief.md](https://github.com/StarstormBD/starstorm-pipeline/blob/dev/documents/course-brief.md), [stress-test.md](https://github.com/StarstormBD/starstorm-pipeline/blob/dev/documents/stress-test.md) (STA-23), [search-evaluation.md](https://github.com/StarstormBD/starstorm-pipeline/blob/dev/documents/search-evaluation.md) (STA-13), the StarStorm Linear project (STA-5 to STA-24) |
| **Deadline** | Final submission Mon 14 Dec 2026, 23:59 (public repo, 6–10 page report, demo video of at most 5 minutes). Presentation and live demo in weeks 14–15 (13–24 Dec) |

This spec is a summary for building the read side. It adds nothing to the documents above: if it disagrees with them, the order in [README.md](https://github.com/StarstormBD/starstorm-pipeline/blob/dev/documents/README.md) wins (constitution, then ERD, then spec, then contracts). The backend details are in [starstorm-backend-infrastructure-proposal.md](starstorm-backend-infrastructure-proposal.md).

### What changed since ERD v0.2 and the spec (28 Nov)

- **1 Dec decisions** (ERD header note): the spike rule is score ≥ max(data-derived floor, 5 × baseline); trend duration ends when the alert closes; the HyperLogLog target is mean error ≤ 2% and p95 ≤ 4%; the topic-based insight is SHOULD; the API and web app (F9) are out of the four-way split and are built later, reading only MongoDB.
- **Q1 → Q2 handoff decided** (STA-5): a `repo-windows` Kafka topic; Q2 is its own streaming job. This closes the open decision in ERD §6.5.
- **Contracts frozen** (STA-5, 2 Dec): every Kafka message, MongoDB document, `_id` format, allowed value and config key is fixed in [contracts.md](https://github.com/StarstormBD/starstorm-pipeline/blob/dev/documents/contracts.md) and in `modules/common`. The API reads exactly these shapes.
- **A `status` collection** (STA-5, STA-7, STA-12): one document written by the producer with the source, speed, GitHub time reached, last file, next file expected and a `delayed` flag. It feeds the read-only badge on every page.
- **Search rules written down** (contracts, "Search: free text and similar repos"): the steps, the tie rule and the "no results" cases the Python API must reproduce from the Scala reference (`SimilarRepos`, `SearchMain`).
- **Bloom filter is the default** "already enriched?" checker (STA-22, `enrich.checker = bloom`).
- **Stress test done** (STA-23, 12 Dec): the full pipeline sustains 10x on a 16 GB PC; 50x is not sustained with every service running, and it exposed an alert order problem (3 wrong repos at 50x). Use 10x for the demo.
- **Search evaluated** (STA-13, 12 Dec): production LSH (16 bands × 8 bits) reaches recall@10 of 0.64 (20k) and 0.73 (100k), below the 0.8 target. 21 × 6 reaches 0.89 and 0.94 and is evaluated only; production is unchanged until the team decides. Strict precision@5 of free-text search is 0.14 (0.65 upper bound) on a description-only corpus.
- **LLM model in use:** the stress test ran the explainer on Groq `qwen/qwen3.8-27b` with no failed calls.
- **All pipeline tickets are Done** (STA-5 to STA-23). Left: F9 (no ticket yet) and STA-24 (report, video, submission).

---

## 1. Summary

StarStorm answers one question: **which GitHub repositories are gaining attention right now, and is that attention real?** It reads every public GitHub event from GH Archive (live hourly files, or a replay of 12 March 2025 at 1x–50x), moves them through Kafka, and uses Spark Structured Streaming to count stars and forks per repo in 5-minute event-time windows. From those counts it ranks the top 10, raises spike alerts against each repo's own baseline, flags alerts driven by star-farm accounts, fetches READMEs for repos worth a look, labels alerts with an LLM, and makes repos searchable by meaning. Spark SQL batch jobs compute baselines, day insights and the accuracy of every probabilistic structure. Everything lands in MongoDB.

The last missing stage is the read side (F9): a Python FastAPI service that only reads MongoDB, and a React web app with six pages. That is what this spec and the backend proposal are for.

## 2. Goals

- Show, within 30 seconds of a window closing, the 10 repos gaining the most attention and any repo spiking far above its own normal level (SC-001, N2).
- Tell organic hype from bought stars (suspicious badge).
- Explain why a repo is trending (README, category, one-sentence reason) and find repos like it.
- Prove that each probabilistic structure is justified and accurate against the exact result (15 grade points).
- Meet every mandatory course component and run end to end with `docker compose up` plus the README commands (constitution I and VII).

## 3. Decisions Made

**Product**
- Source of truth is the live GH Archive feed; the 12 March 2025 replay (baselines from 10–11 March) is for stress tests and evaluation. Switching is one setting (constitution II, SC-007).
- Source and replay speed are set only in the pipeline config before start. The web app shows them in a read-only badge and cannot change them (FR-001, FR-011).
- Attention score = stars + 2 × forks from distinct non-bot users, used for the top 10, alerts and enrichment.
- Alerts are rule-based, one per spike episode, updated in place while active, closed after 3 quiet windows. The LLM never decides an alert.
- Six web pages: Rising now, Alerts, Repo detail, Insights, Accuracy, Search. New alerts appear without a reload.
- Alerts page: newest first, active on top, filters for status, suspicious only and category.
- No user accounts, no login, no cloud deployment (non-goals).

**Technical**
- Pipeline: Scala 2.12 + sbt; Spark 3.5 Structured Streaming and Spark SQL; Kafka 3.x (KRaft, single broker); MongoDB 7. Each stage is its own container talking only through Kafka and MongoDB (constitution VI).
- API: **Python 3.11 + FastAPI, read-only over MongoDB with pymongo**. Python is allowed only here (constitution IV).
- Live alerts: **Server-Sent Events** from the API (ERD §5).
- Web: **React + Vite + Recharts** (ERD §5).
- Search: the API embeds the query with **all-MiniLM-L6-v2 as ONNX, run by ONNX Runtime**, the same model file the enricher runs through DJL, then uses the stored `lsh_config` hyperplanes and `repos.lshBands` for candidates and exact cosine to re-rank (ERD §5, contracts).
- Secrets (GitHub tokens, Groq key) live only in an untracked `.env`; the repo is public. The API needs no secrets.
- Unit and integration tests are not required for v1; the course evaluations are (constitution VI).

## 4. Users and Roles

- **Watcher:** a developer or tech analyst who wants to see what is rising and whether it is real. Uses every page.
- **Maintainer:** wants an early signal that their repo is spreading. Same screens as the Watcher.
- **Operator:** a team member who starts the system, picks live or replay in the config, and runs the batch jobs and evaluations. Never uses the web app to control anything.
- **Evaluator:** the instructor. Uses the Accuracy page and the report.

There are no accounts: every page is open to whoever can reach the laptop running it.

## 5. Data Inventory (Sizing Inputs)

| Item | Detail | Status |
|---|---|---|
| Replay day | 12 March 2025, 6,005,191 events (STA-23) | Downloaded |
| Baseline days | 10–11 March 2025 | Downloaded |
| Sample hour | 2025-03-12-15: 283,110 events, 20% from bots, 11,669 stars, 2,597 forks, 10,199 new repos (2,756 with a description) | In `data-samples/` and contracts |
| Live day | One 2026 day for the live demo | Live mode done (STA-12) |
| Embedding model | all-MiniLM-L6-v2 ONNX and `tokenizer.json` in `data/models/all-MiniLM-L6-v2` | Used by the enricher |
| LSH corpus | 145,588 description-only repos from 10–12 March, 20k and 100k samples | Built for STA-13 (separate eval database) |
| Search queries | 20 written queries with hand judgments (`search-judgments.tsv`) | Done |
| GitHub Trending archive | Snapshots for 12–13 March 2025, for the `trending_lead` insight | Used by STA-14; none exist for live days |

What reaches MongoDB per replayed day, from the contracts and the 10x stress test:

| Collection | Size per day | Notes |
|---|---|---|
| `windows` | 288 documents | one per 5-minute window |
| `repo_windows` | roughly 1–2k per window, so about 300k–600k | only rows with attention > 0 |
| `alerts` | about 255 | 255 at 10x |
| `repos` | tens of thousands | about 50,000 descriptions embedded in the 10x run |
| `eval_runs`, `insights`, `baselines`, `lsh_config`, `status` | small | |

## 6. Architecture

The ERD (§6) and the contracts are the source of truth. The backend proposal covers the API.

### 6.1 Overview

- **Producer** (Scala) reads GH Archive hour by hour, trims each event and publishes it to `github-events` (6 partitions, keyed by repo), in event-time order. It writes the `status` document.
- **Q1 window counts** drops bots and duplicates, counts per 5-minute window with a 10-minute watermark, writes `windows` (distinct users by HyperLogLog++, top 10 by Count-Min Sketch, both with exact values) and `repo_windows`, publishes final rows to `repo-windows` and new repos with a description to `repos-to-enrich`.
- **Q2 spike alerts** reads `repo-windows`, applies the `SpikeRule` with the `baselines` broadcast, opens, updates and closes episodes in `alerts`, adds the star-farm check (Count-Min Sketch), and publishes to `trend-alerts` and `repos-to-enrich`.
- **Q3 attention** scores each repo over a 1-hour window sliding every 5 minutes and queues repos scoring ≥ 10.
- **Enricher** fetches README, description and topics once per repo (Bloom filter, then `enrichStatus`), embeds them, stores the LSH band keys.
- **Explainer** adds a category and a one-sentence reason to alerts through Groq.
- **Batch** (Spark SQL): baselines before streaming, day insights, accuracy runs.
- **API** (Python, read-only) serves REST and pushes new alerts over SSE. **Web** (React) has the six pages.

![StarStorm pipeline](https://github.com/StarstormBD/starstorm-pipeline/blob/dev/documents/images/pipeline_v0.3.png?raw=true)

### 6.2 Data model

Nine MongoDB collections, all with deterministic `_id`s so a replayed micro-batch replaces rather than duplicates (contracts, N3): `windows`, `repo_windows`, `repos`, `alerts`, `baselines`, `eval_runs`, `lsh_config`, `insights`, `status`. Field names are camelCase, times are BSON dates in UTC, allowed values are lowercase strings. `repos` and `alerts` each have two writers, each owning its own fields. The API reads all nine and writes none.

### 6.3 Streaming and batch

Streaming answers what must be known now (top 10, attention, alerts). Batch answers what needs a complete day (baselines, insights, accuracy). Batch is not only for the report: Q2's spike rule depends on its baselines.

### 6.4 Security essentials

The repo is public, so secrets stay in `.env`. The API holds no secrets, has no accounts and only reads. README text comes from GitHub and reasons come from an LLM, so the web app renders them as untrusted content (sanitized Markdown, plain text). Everything runs on team laptops, not on the internet.

## 7. Feature Sections

Status comes from Linear. Owners from [team-split.md](https://github.com/StarstormBD/starstorm-pipeline/blob/dev/documents/team-split.md).

### F1. Replay producer (MUST) · Omar · STA-7 Done
Reads the 12 March 2025 replay at 1x–50x (one GitHub hour in 60/S minutes, sorted within the hour) or the live feed, and publishes trimmed events keyed by repo. **API touchpoint:** `status.source`, `status.speed`, `status.githubTime` for the badge.

### F2. Bot and duplicate filtering, window counts (MUST) · Ahmed · STA-8 Done, HLL STA-15 Done
5-minute event-time windows, 10-minute watermark, events per type, stars and forks per repo, distinct users per whole window (HyperLogLog++, rsd 0.02). **API touchpoint:** `windows` (distinct-users line chart on Rising now), `repo_windows` (attention history on Repo detail).

### F3. Top 10 per window (MUST) · Ahmed · STA-16 Done
Count-Min Sketch (ε = 0.001, δ = 0.01) plus a top-k heap, with the exact top 10 recorded next to it. **API touchpoint:** `windows.top10Approx` is what Rising now shows; `top10Exact` stays available for comparison.

### F4. Spike alert episodes (MUST) · Remaa · STA-18 Done
Opens an alert when a window meets the active rule, updates it in place (latest score, peak, duration), closes it after 3 quiet windows. **API touchpoint:** `alerts`; the live feed over SSE.

### F5. 1-hour attention score and enrichment queue (MUST) · Ahmed · STA-17 Done
Repos scoring ≥ 10 over the last hour go to `repos-to-enrich`. No direct API touchpoint.

### F6. Enricher (MUST) · Reem · STA-21 Done
README, description and topics fetched once, rate limit respected, missing repos stored as `not_found`. **API touchpoint:** `repos.enrichStatus`, `readme`, `description`, `topics` on Repo detail.

### F7. Baselines and day insights (MUST; the topic insight is SHOULD) · Remaa (baselines, STA-9 Done) · Omar (insights, STA-14 Done)
Baselines: mean and spread of attention per 5 minutes over the 2 previous days, zeros included. Insights: `peak_hours`, `trend_duration`, `top_categories`, `trending_lead`. **API touchpoint:** `baselines` on Repo detail, `insights` on the Insights page.

### F8. Accuracy runs (MUST) · Omar (tool, STA-11 Done), each structure's owner
At least 3 settings per structure, error, memory and time for approximate and exact, stored in `eval_runs`. **API touchpoint:** the Accuracy page. The LSH documents of STA-13 are in a separate evaluation database (`starstorm_eval`), not the team database (§12).

### F9. API and web app (MUST) · Omar, built with Claude · no ticket yet
**This is the remaining build.** FastAPI service, read-only over MongoDB, REST plus SSE for live alerts; React web app with six pages and the source badge on every page. Endpoints from the ERD: `/top`, `/alerts`, `/repos/{name}`, `/insights`, `/eval`, `/search`, `/stream/alerts`. The backend proposal adds what the spec's pages need beyond these (the badge, the distinct-users series, similar repos, health).

Pages and what each must do (spec US1–US8, FR-011, edge cases):

| Page | Shows | Must handle |
|---|---|---|
| Rising now | Top 10 of the latest completed window by attention; distinct-users line chart | Updates without reload; a window with no activity shows the last window with a "no activity" note; fewer than 10 repos shows only those |
| Alerts | Feed of alert episodes: repo, window, latest and peak score, baseline, rule, duration, suspicious badge, category, reason | Newest first, active on top; filters status, suspicious only, category; new and updated alerts appear live; a missing reason is normal until the explainer answers |
| Repo detail | Description, topics, README, attention history, its alerts, baseline, category and reason, up to 10 similar repos | `not_found` repo says so; no README says so; a repo without an embedding has no similar list |
| Insights | Charts for the four insights of a day | `trending_lead` is missing for live days |
| Accuracy | Per structure: parameters, error vs exact, memory and time, error-vs-memory charts across settings | At least 3 settings per structure |
| Search | Up to 10 repos for a free-text query, each marked "README" or "description only" | Empty-result message |
| Every page | Read-only badge: source, replay speed, GitHub time reached; or "Live, about 1 h behind" with last updated and next file expected | "GH Archive file delayed" after 30 minutes late |

### F10. LLM explainer (SHOULD) · Remaa · STA-20 Done
One category from the fixed list (`ai_agent`, `mcp_server_or_claude_skill`, `dev_tool`, `security`, `learning_resource`, `other`) and a one-sentence reason; a failed call never blocks the alert. At 10x, 126 of 255 alerts got a reason; the rest had no README or description to explain from.

### F11. Suspicious-stars badge (SHOULD) · Remaa · STA-19 Done
`suspicious` when more than half of the episode's stars so far come from accounts with 50 or more stars in an hour (Count-Min Sketch). **API touchpoint:** `alerts.suspicious`, `alerts.starFarmShare`.

### F12. Similar repos and semantic search (SHOULD) · Reem · STA-10, STA-13 Done
Searchable repos have a 384-number embedding, a `textSource` and 16 LSH band keys. Search embeds the query, fetches repos sharing a band key, re-ranks by exact cosine, returns the top 10. **API touchpoint:** the Python API must give the same results as the Scala `SimilarRepos` from the same data (contracts).

### F13. Live mode (MUST) · Omar · STA-12 Done
Same pipeline on the current GH Archive feed; retries a late file; skipped hours are logged and left empty; baselines nightly. **API touchpoint:** `status.nextFileExpectedAt`, `status.delayed`, `status.lastFile`.

### Stress test and submission · Omar · STA-23 Done, STA-24 Backlog
See [stress-test.md](https://github.com/StarstormBD/starstorm-pipeline/blob/dev/documents/stress-test.md). STA-24 is the report, video and submission, due 14 Dec.

## 8. Non-Functional Requirements

| Area | Requirement | Source |
|---|---|---|
| Freshness | A window's results reach MongoDB, and alerts reach the browser, within 30 seconds of the watermark passing the window's end | N2, SC-001 |
| Throughput | 10x (about 800 events/s) on an 8 GB laptop; 50x (about 4,000 events/s) on a 16 GB laptop | N1, SC-004. 10x met on 16 GB; 50x not met with the full pipeline; 8 GB untested |
| Recovery | Any component restarts without losing or double-counting; the API and web app reload state from MongoDB | N3, FR-016 |
| Accuracy | CMS top-10 overlap ≥ 9/10; HLL error ≤ 2% (p95 ≤ 4%); Bloom false positives ≤ 1%; LSH recall@10 ≥ 0.8 | N4, SC-002, SC-003. LSH at 16 × 8 is below target |
| Reproducible | `docker compose up` plus the README commands run everything; a script downloads the data | N5, constitution VII |
| Pluggable | Event source, spike rule, GitHub client, LLM client chosen from one config file through constructors | N6 |
| Read side | API is read-only over MongoDB; one API service and one web app, not split further | Constitution IV, VI |
| Hardware | Team laptops, 8 GB minimum, 16 GB for 50x | Constitution |

## 9. Out of Scope

- Predicting future stars.
- Latency below the one-hour GH Archive publishing cycle in live mode.
- The LLM deciding alerts.
- User accounts or login on the web app.
- Cloud deployment.
- Automated unit and integration tests for v1 (may be added later).
- Changing source or speed from the web app.
- Clone counts (not public).

## 10. Later-Phase Candidates

Not committed; listed so they can be raised if time allows (MAY items in the ERD, or found during the work).

| Idea | Raised in | Notes |
|---|---|---|
| Trend lifecycle chart | ERD §2 (MAY) | Could reuse `repo_windows` and `alerts` with no pipeline change |
| Languages heatmap | ERD §2 (MAY) | Needs language data the enricher doesn't store today |
| New-repo radar | ERD §2 (MAY) | Description-only repos are already in `repos` |
| GitHub Events API poller | ERD R13 (MAY) | Lower live latency; the Bloom filter would also drop repeated events |
| LSH layout 21 × 6 | search-evaluation.md | Meets recall@10 at 3.6× the candidates; needs a new `lsh_config`, recomputed `lshBands` and the same change in the API |

## 11. Risks and Gaps

- **No F9 ticket and two days left.** Everything else is Done; the read side, the report and the video all land on 12–14 Dec. Mitigation: build the API pages in the order the demo needs them (§14), keep the SHOULD pages last.
- **Alert order problem** (STA-23). Q1 can publish a repo's windows out of order, so Q2 can split or misplace an alert; 3 repos wrong at 50x, 9 late rows (no wrong alerts) at 10x. A fix is proposed for Ahmed and Remaa and not tested. The API shows whatever is in `alerts`; demo at 10x.
- **Search recall below target.** 16 × 8 gives recall@10 of 0.64–0.73 against the 0.8 target; strict precision@5 is 0.14. The report must say so; adopting 21 × 6 is a team decision.
- **Python/Scala search parity.** The API embeds queries with ONNX Runtime and the enricher with DJL. Tokenizer settings or float rounding can flip an LSH bit near a hyperplane, giving slightly different candidates. Needs a parity check on the 20 written queries (backend proposal).
- **READMEs fetched today, not as of 2025.** 113 of 255 alerted repos at 10x were `not_found`. Measured and reported (SC-006).
- **8 GB laptop untested.** SC-004 is open for 8 GB; the API adds the ONNX model and a Python process to the same machine.
- **Untrusted text in the web app.** READMEs and LLM reasons can hold HTML or links; render safely.

## 12. Open Questions

### For the team
1. **Where does the API live?** The ERD header says a separate repo; the constitution and course brief want one `docker compose up` and one public repo with run steps. Recommendation in the backend proposal.
2. **Live alerts mechanism.** Change streams need MongoDB to run as a replica set; is the compose Mongo one? If not, the API polls (backend proposal).
3. **Who creates the indexes the API needs** (`repo_windows` by repo and time, `alerts` by status and start)? The API is read-only, so they belong to the pipeline side (Omar's `common/mongo` or a script).
4. **LSH evaluation results on the Accuracy page.** STA-13's `eval_runs` documents are in `starstorm_eval`; copy them into the team database, or show them from the report only?
5. **Adopt 21 × 6?** Affects `lsh_config`, every repo's `lshBands` and the API (which reads the layout from `lsh_config`, so no API code change).
6. **Alert order fix** (Ahmed, Remaa): apply before the final run or report as a limitation?
7. **Groq model:** keep `qwen/qwen3.8-27b` from the stress test as the configured model, and who holds the key?
8. **Which laptop runs the live demo** and at what speed (10x is the safe choice)?

### For the instructor
1. Is a GitHub Trending archive and StarScout data for 12 March 2025 required for the alert and badge checks, or is the hand check of 20 alerts enough? (ERD §10)

## 13. Work Status

| # | Area | Owner | Ticket | Status | Notes |
|---|---|---|---|---|---|
| 0 | Contracts, repo, sbt, docker-compose | Omar | STA-5, STA-6 | Done | |
| F1 | Replay producer | Omar | STA-7 | Done | |
| F2 | Window counts, HLL | Ahmed | STA-8, STA-15 | Done | |
| F3 | Top 10 with CMS | Ahmed | STA-16 | Done | |
| F4 | Alert episodes | Remaa | STA-18 | Done | Order problem at 50x |
| F5 | Attention score | Ahmed | STA-17 | Done | |
| F6 | Enricher | Reem | STA-21 | Done | |
| F7 | Baselines, insights | Remaa, Omar | STA-9, STA-14 | Done | |
| F8 | Accuracy tool | Omar | STA-11 | Done | |
| F9 | API and web app | Omar (with Claude) | none | **To do** | This spec and the backend proposal |
| F10 | LLM explainer | Remaa | STA-20 | Done | |
| F11 | Suspicious badge | Remaa | STA-19 | Done | |
| F12 | Embedder, LSH, search eval | Reem | STA-10, STA-13 | Done | Recall below target at 16 × 8 |
| F13 | Live mode | Omar | STA-12 | Done | |
| — | Bloom filter | Omar | STA-22 | Done | |
| — | Stress test | Omar | STA-23 | Done | 10x yes, 50x no |
| — | Report, video, submission | All | STA-24 | Backlog | Due 14 Dec 23:59 |

## 14. Suggested Phasing (to 14 Dec)

- **Phase 1, 12 Dec: API skeleton.** FastAPI app, Mongo client, `/health`, `/status`, `/top`, `/windows`, `/alerts`, `/stream/alerts`. Web: badge, Rising now, Alerts. This is the core demo (US1, US2).
- **Phase 2, 13 Dec morning: repo and batch pages.** `/repos/{owner}/{name}`, `/insights`, `/eval`. Web: Repo detail, Insights, Accuracy (US3, US5, US7).
- **Phase 3, 13 Dec afternoon: search.** ONNX embedding, band keys from `lsh_config`, `/search`, `/repos/{owner}/{name}/similar`, parity check against `SearchMain` on the 20 written queries. Web: Search page and the similar list (US6).
- **Phase 4, 13–14 Dec: end-to-end run and submission.** API and web in `docker compose`, a full 10x replay with the app open, screenshots and numbers for the report, demo video, README run steps (STA-24).
