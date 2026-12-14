# StarStorm: API and web app

StarStorm answers one question: **which GitHub repositories are gaining attention right now, and is that attention real?** It is a GitHub Trend Radar for the Big Data Engineering course (An-Najah National University, Fall 2026).

This repo is the part you look at. The [pipeline](https://github.com/StarstormBD/starstorm-pipeline) reads every public GitHub event through Kafka and Spark and writes its results to MongoDB. The API here reads them, and the web app shows them, live.

![The network: the pipeline drawn as a transit map, with live figures at every station](docs/screenshots/network.png)

The app is drawn as a transit network. Each Kafka topic is a line with its own colour, used on every page: white for `github-events`, blue for `repo-windows` (Q1), red for `trend-alerts` (Q2), green for `repos-to-enrich` (the enricher and search), amber for the probabilistic structures, and dashed for the Spark SQL batch jobs.

| Page | What it shows |
|---|---|
| **Network** | The whole pipeline as a live map: every stage with what it has done so far, trains running at the measured rate, the watermark lag, the latest arrivals, alerts and event mix |
| **Rising now** | A departures board of the 10 repositories gaining the most attention in the latest 5 minutes, checked against the exact top 10; how many people are active (HyperLogLog++ against the exact count); the day's busiest repositories, window by window |
| **Alerts** | Repositories spiking far above their own usual level, as it happens, on a 24-hour timeline and as a list, with the reason and a warning for suspicious stars |
| **Repo detail** | What a repository is, why it is trending, its attention over the day, its alerts, its README and similar repositories |
| **Insights** | GitHub's event mix window by window, live; then the day as a whole: peak hours, how long trends last, what kind of project trends, and GitHub Trending against our alerts |
| **Accuracy** | Every sketch against the exact answer: live, in every window the stream writes, and in batch runs that trade memory for error |
| **Search** | Repositories by meaning, on a map of every searchable repository: the query lands as "You are here", the LSH candidates light up, and lines run to the 10 closest |

Also on every page: **Where to?** (Ctrl+K or /) jumps to a page or a repository, the **tour** (the play button) walks through the pipeline for a presentation with the arrow keys, new alerts pop up as they open, and the sun button switches between night and day colours.

Every page shows where the data comes from and the GitHub time reached. Nothing in the app can change the pipeline: the API only reads.

## Run it

You need **Docker Desktop**, and this repo next to the pipeline's:

```
some-folder/
├── starstorm-pipeline/
└── starstorm-api/
```

### With the pipeline

Start the pipeline first, as its README says. It needs at least its MongoDB (`docker compose up -d`) and the embedding model (`scripts/download-model.sh`). Then, in this repo:

```bash
docker compose up -d --build
```

Open **http://localhost:8080**. Until the pipeline has finished its first 5-minute window, the pages say "Waiting for data", and then fill in by themselves.

### With a recorded day, without replaying it

A replay of a day takes 2 h 24 min at 10x. The dump of one shows the same pages in a few minutes. Get `starstorm-demo.archive.gz` (about 200 MB) from a teammate and put it in `data/dumps/`.

```bash
# 1. In starstorm-pipeline: an empty MongoDB of its own, on port 27018. Your other databases aren't touched.
MONGO_HOST_PORT=27018 docker compose -p starstorm-demo up -d mongo

# 2. In starstorm-api: load the dump into it
docker cp data/dumps/starstorm-demo.archive.gz starstorm-demo-mongo-1:/dump.gz
docker exec starstorm-demo-mongo-1 mongorestore --gzip --archive=dump.gz

# 3. In starstorm-api: the app, on that MongoDB's network
PIPELINE_NETWORK=starstorm-demo_default docker compose up -d --build
```

These are for Git Bash. In PowerShell, set the variables on their own line first: `$env:MONGO_HOST_PORT = "27018"`, `$env:PIPELINE_NETWORK = "starstorm-demo_default"`.

To make such a dump after a run: `docker exec <mongo container> mongodump --db starstorm --gzip --archive=dump.gz`, then `docker cp <mongo container>:/dump.gz data/dumps/starstorm-demo.archive.gz`.

### Check it, stop it

| What | Command |
|---|---|
| Call every endpoint once (needs [uv](https://docs.astral.sh/uv/)) | `uv run python -m scripts.smoke` |
| What works right now | http://localhost:8080/api/health |
| The API's documentation | http://localhost:8000/docs |
| Logs, one line per request and search | `docker compose logs -f api` |
| Stop | `docker compose down` (the data stays in the pipeline's MongoDB) |

## Settings

All optional. Copy [`.env.example`](.env.example) to `.env` to change one. There are no secrets.

| Setting | Default | What it is |
|---|---|---|
| `PIPELINE_NETWORK` | `starstorm_default` | Docker network of the pipeline's MongoDB |
| `MODELS_PATH` | `../starstorm-pipeline/data/models` | Folder with the enricher's embedding model |
| `WEB_HOST_PORT`, `API_HOST_PORT` | 8080, 8000 | Ports on this PC |
| `MONGO_DATABASE` | `starstorm` | Database name |
| `SSE_POLL_SECONDS` | 2 | How often the API looks for changes |
| `MONGO_URI`, `MODEL_DIR`, `CORS_ORIGINS` | see `.env.example` | Only for an API run outside Docker |

## Develop

You need [uv](https://docs.astral.sh/uv/) (it installs Python 3.11 itself) and Node 24.

```bash
cp .env.example .env                                  # points at the pipeline's MongoDB and model
uv run uvicorn app.main:app --reload --timeout-graceful-shutdown 3    # the API, port 8000
cd web && npm install && npm run dev                  # the web app, http://localhost:5173
```

| What | Command |
|---|---|
| API tests and style (no MongoDB needed) | `uv run pytest` and `uv run ruff check .` |
| Web tests, types and build | `npm test` and `npm run build`, in `web/` |
| Search results against the Scala pipeline's | `uv run python -m scripts.search_parity` |

### How it is built

```
MongoDB ──► app/repositories ──► app/services ──► app/api ──► web (React)
        │   the only MongoDB      the rules         HTTP
        └─► app/live: looks for changes every 2 s and sends them to every open page
```

- **`app/`**: Python 3.11, FastAPI. `core/mongo.py` hands out read operations only, and a test checks that nothing writes.
- **`app/search/`**: embeds the query with the enricher's own model, finds candidates through the stored LSH band keys, and ranks them exactly. `galaxy.py` places the embedded repos on the map of meaning (PCA to two dimensions, districts by k-means), rebuilt in the background every 90 s.
- **`app/api/network.py`**: `/pipeline`, `/timeline`, `/leaderboard` and `/lookup`, summaries for the network map and the command palette, read with counts and read-only aggregations (`$out` and `$merge` are refused).
- **`web/`**: React, TypeScript, Vite, Recharts. `src/live/LiveProvider.tsx` is the one live connection.
- **`scripts/`**: the smoke test and the search comparison.

Progress, checks and decisions are in [`progress.md`](progress.md), the design in [`docs/`](docs/), and the exact shape of the data in the pipeline's [`contracts.md`](https://github.com/StarstormBD/starstorm-pipeline/blob/dev/documents/contracts.md).

## Troubleshooting

- **`network starstorm_default declared as external, but could not be found`**: the pipeline's MongoDB isn't running. Start it first, or set `PIPELINE_NETWORK`.
- **"Search isn't ready yet"**: `/api/health` says which part is missing. `model: false` means the model isn't in `MODELS_PATH`; `lshConfig: false` means the enricher hasn't run yet.
- **"Can't reach the data right now"**: the API or MongoDB is down. The page recovers by itself once they are back.
- **Port 8000 or 8080 is taken**: set `API_HOST_PORT` or `WEB_HOST_PORT` in `.env`.
- **Git Bash turns `/dump.gz` into a Windows path**: put `MSYS_NO_PATHCONV=1` in front of the command.
