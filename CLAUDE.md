# CLAUDE.md

Instructions for Claude Code (and other AI coding agents) working on the StarStorm backend: the read-only Python API and the React web app (feature F9).

## What this is

StarStorm is a GitHub Trend Radar for the Big Data Engineering course (10672333, An-Najah National University, Fall 2026). The Scala pipeline in `starstorm-pipeline` (GH Archive → producer → Kafka → Spark → MongoDB, plus the enricher and the LLM explainer) is finished. This code is the last stage: it reads MongoDB and shows the results.

- **API:** Python 3.11 + FastAPI, pymongo, **read-only** over MongoDB. REST plus Server-Sent Events for live alerts. Search embeds queries with all-MiniLM-L6-v2 (ONNX Runtime).
- **Web:** React + Vite + Recharts, six pages: Rising now, Alerts, Repo detail, Insights, Accuracy, Search. Every page shows the read-only source badge.

Final submission: **Mon 14 Dec 2026, 23:59.** Scope beats polish.

## Read first

The design documents are in the pipeline repo's `documents/` folder, except 5 and 6, which are in this repo's `docs/`. If two disagree, the one higher in this list wins:

1. `documents/constitution.md`: rules that override everything.
2. `documents/ERD.md`: requirements (R9 is this code), architecture, stack.
3. `documents/spec.md`: user stories and acceptance scenarios. US1–US8 and FR-011 define "done" for the pages.
4. `documents/contracts.md`: **the exact shape of every MongoDB document**, the `_id` formats, allowed values, and the search rules the API must reproduce.
5. `docs/starstorm-backend-infrastructure-proposal.md`: endpoints, response fields, SSE design, search steps, edge cases. Omar approved the items marked **Proposed** on 12 Dec 2026; how the open items were settled is in `progress.md`.
6. `docs/starstorm-tech-spec.md`: system summary, risks, open questions, phasing.

## Rules

1. **Never write to MongoDB.** Only `find`, `find_one`, `count_documents` and read-only `aggregate`. No inserts, updates, deletes or `create_index`. The pipeline owns every collection (constitution IV).
2. **Don't change contracts.** Read the shapes in `contracts.md` as they are; field names stay camelCase in responses. If a page needs data the collections don't have, stop and say so; don't add a pipeline change on your own.
3. **Python only here.** No Python in the pipeline, no Scala here.
4. **Nothing controls the pipeline.** No endpoint changes the source, replay speed or any setting (FR-001). The badge is read-only.
5. **Every document field except `_id` may be missing.** `repos` can hold only Q1 fields or only enricher fields; alerts lack `category`, `reason` and `explainedAt` until the LLM answers; `baseline` is empty under the fixed rule.
6. **Search must match the Scala reference** (`SimilarRepos`, `SearchMain`): same model files, `tokenizer.json`, 256 tokens, mean pooling over the attention mask, L2 normalisation; band keys from the stored `lsh_config` (read `bands` and `rowsPerBand`, never hard-code 16 × 8); `{lshBands: {$in: keys}}`; exact cosine; skip embeddings that aren't 384 finite, non-zero numbers; top 10, equal scores by `_id` A to Z; never create or change `lsh_config`. Keep "empty list", "repo not found" and "repo has no usable embedding" as three different answers.
7. **Layers:** routers (HTTP, Pydantic) → services (rules) → repositories (the only MongoDB code). Search lives in its own package (`app/search/`) so scripts can call it without HTTP.
8. **Times are UTC.** BSON dates out as ISO-8601 with `Z`. `windows._id` and the time part of other `_id`s are ISO strings, so text order is time order.
9. **Use `_id` for lookups.** A repo's history and alerts come from an anchored, escaped `_id` prefix (`^owner/name\|`). Repo paths are `/repos/{owner}/{name}`.
10. **Untrusted text.** READMEs, descriptions and LLM reasons are rendered sanitized in the web app, never as raw HTML.
11. **No secrets.** The API needs no tokens or keys. Settings come from env: `MONGO_URI`, `MONGO_DATABASE`, `MODEL_DIR`, `SSE_POLL_SECONDS`, `CORS_ORIGINS`. The repo is public.
12. **Errors:** `{"error": {"code": "...", "message": "..."}}`; MongoDB down → 503 `service_unavailable`, never 500. Empty data (pipeline not started, quiet window) is a normal 200, not an error.
13. **Don't invent requirements.** If the documents don't answer something, ask Omar or add it to the open items in the backend proposal. Automated tests are not required for v1; the search parity script and the smoke script are.

## Build order

Follow the phases in the tech spec (§14), and finish each before starting the next:

1. `/health`, `/status`, `/top`, `/windows`, `/alerts`, `/stream/alerts`; web badge, Rising now, Alerts.
2. `/repos/{owner}/{name}`, `/insights`, `/eval`; web Repo detail, Insights, Accuracy.
3. `/search`, `/repos/{owner}/{name}/similar`, `scripts/search_parity.py`; web Search and the similar list.
4. `api` and `web` in `docker compose`, a full 10x replay with the app open, README run steps.

## Running

- All commands are in `README.md`: Docker (`docker compose up -d --build`, then http://localhost:8080), and development (`uv run uvicorn ...`, `npm run dev`).
- MongoDB comes from the pipeline's `docker compose` (`localhost:27017` from the host, `mongodb://mongo:27017` inside Docker), database `starstorm`. This repo's compose joins that Docker network.
- The model is in the pipeline's `data/models/all-MiniLM-L6-v2` (gitignored; filled by its `scripts/download-model.sh`). It is mounted read-only; don't commit it.
- Before merging: `uv run pytest`, `uv run ruff check .`, and in `web/` `npm test` and `npm run build`. Against a running stack: `uv run python -m scripts.smoke`; after any change to search: `uv run python -m scripts.search_parity`.
- Demo at **10x**: the full pipeline doesn't sustain 50x on one PC (`documents/stress-test.md`).

## Git

- `dev` is the default and integration branch; `main` holds releases. Work on `feature/sta-NN-short-name` off `dev`, push it, then merge it into `dev` with a merge commit (`git merge --no-ff`). Never push to `main` directly: it gets releases only, when Omar says so.
- Commit in small steps with clear messages. Every team member must be able to explain this code.
- Write each ticket's result in `progress.md` before merging it.
- No AI co-author or "generated with" lines in commits.
