# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary: the course examiner** (Dr. Hamed Abdelhaq, Big Data Engineering 10672333, An-Najah, Fall 2026), watching a **live presentation**: the team drives the app on a laptop or projector while a 10x replay of 12 March 2025 runs. 15-minute talk plus 10 minutes of questions. The examiner judges whether each component (Kafka, Spark Structured Streaming and SQL, MongoDB, the probabilistic structures) is necessary, works at scale and produces a measurable result.
- **Secondary: the team members** presenting it (every member presents), who need each page to make their part legible in seconds and to answer questions on the spot.
- **Later: anyone opening the public repo** and running it with the README.

## Product Purpose

StarStorm answers one question: **which GitHub repositories are gaining attention right now, and is that attention real?** A Scala pipeline replays every public GitHub event (GH Archive) through Kafka and Spark into MongoDB; this repo's read-only API and web app show the results live. Success: the examiner sees the pipeline working live, understands why each technique is there, and sees measured error, memory and time for every approximation.

## Positioning

A trend radar that **proves itself while it runs**: every approximate answer (HyperLogLog users, Count-Min Sketch top 10, Bloom filter, LSH search) is shown next to its exact answer, and every spike alert is checked against the repo's own 2-day baseline and for star-farm accounts.

## Operating Context

- Live demo on one PC: the full pipeline at 10x replay (one GitHub hour in 6 minutes; a whole day in 2 h 24 min). Data fills in over time; pages must look good half-filled, and say "waiting for data" honestly when empty.
- Also a live mode (today's GH Archive hourly feed, about an hour behind).
- Presented from a laptop, often on a projector: must read at a distance.
- Final submission Mon 14 Dec 2026 23:59, also a ≤5-minute demo video recorded from the app.

## Capabilities and Constraints

- Existing pages and features, all kept: Rising now (top 10 of the latest 5 minutes, people active), Alerts (live via SSE, filters, star-farm warning, LLM reason), Repo detail (attention over the day, baseline, alerts, README, similar repos), Insights (peak hours, trend durations, categories, GitHub Trending vs our alerts), Accuracy (structures' error vs memory vs time), Search (by meaning, LSH + exact cosine). Read-only source badge on every page.
- API: Python FastAPI, **read-only** over MongoDB. New read-only endpoints are allowed (confirmed 14 Dec 2026). Never write to MongoDB; never change the pipeline's contracts or controls.
- Web: React + Vite + TypeScript, React Query, Recharts; served by nginx in Docker. Untrusted text (READMEs, descriptions, LLM reasons) rendered sanitized.
- Every document field except `_id` may be missing; alerts may lack category/reason (no LLM key) and repos may lack README (anonymous GitHub calls).
- Terminology: attention = stars + 2 × forks per 5-minute window; alert = spike episode above the repo's baseline; star farm = accounts that only star.

## Evidence on Hand

- Real data: GH Archive 10–12 March 2025, ~6 million events on 12 March; baselines for 227,764 repos; stress test (documents/stress-test.md in the pipeline repo): 10x sustained, 50x not on one PC.
- Accuracy runs (`eval_runs`) and day insights exist only after their batch jobs run.
- No invented metrics: every number shown comes from MongoDB or is derived from it, with the derivation stated.

## Product Principles

1. **Show the machine working.** The pipeline itself is the subject: make data flow, counts and lag visible.
2. **Approximate next to exact.** Never show an estimate without its error.
3. **Honest when empty.** Half-filled replay states are normal; say what is coming and when.
4. **Readable at a distance.** Every page must make its point to a room in a few seconds.
5. **Nothing controls the pipeline.** The app only reads.

## Accessibility & Inclusion

Keyboard operable, sufficient contrast on a projector, respects reduced motion, charts have a table fallback.
