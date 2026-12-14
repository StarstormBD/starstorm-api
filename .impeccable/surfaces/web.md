---
version: 1
slug: "web"
primary_target: "web"
related_targets: []
---

# Surface brief: StarStorm web app (all pages)

Scope: the whole web app in `web/` (Network, Rising now, Alerts, Repo detail, Insights, Accuracy, Search, Meaning map). Mode: Operate, presented live on a projector.

Audience and job: the course examiner watching a live demo; the presenting team. Each page must make one point to a room in seconds and hold up under questions.

Constraints: read-only API; every field may be missing; replay fills over 2 h 24 min so half-filled states are normal; no invented numbers; untrusted text sanitized; keyboard operable; reduced motion respected; chart table fallbacks kept.

## Direction contract

THESIS: StarStorm is a transit network: Kafka topics are coloured lines, Spark jobs and services are stations, MongoDB is the central interchange, and every page is a station on that map. It refuses the dark card-grid observability dashboard (KPI tiles over chart cards).

OWN-WORLD: midnight-blue enamel ground (#0B1230 family), porcelain-white ink and station ticks, four line inks: scarlet = alerts / trend-alerts (Q2), cobalt = windows / repo-windows (Q1), amber = approximate answers (sketches, accuracy), green = enrichment / repos-to-enrich (enricher, embeddings, search); a white dashed line = batch (Spark SQL). Lines bend only at 45/90 degrees; stations are white ticks, interchanges are white rings. Condensed wayfinding sans (Barlow Condensed) for signs and numerals, Barlow for body. Panels are thin porcelain hairline frames with squared, slightly rounded corners; status chips are line-coloured pills.

STORY: the examiner sees the whole pipeline running as a live network, then rides one line per page: the departures board of rising repos, the service alerts with star-farm warnings, a station page per repo, the accuracy timetable where every estimate sits beside its exact answer, the day report, and a map of meaning where a typed query lands as "you are here" and LSH routes it to its nearest repos.

FIRST VIEWPORT: left rail is a vertical line diagram: each page a station on its coloured line, the current one an interchange ring; live counts beside stations; live clock and replay status at the rail foot. Main field (Network page): the pipeline drawn as an octilinear transit map at full width, GH Archive → Producer → Kafka (four topic lines) → Q1/Q2/Q3 → MongoDB interchange → API, enricher and explainer on branches; trains of events move along each line at the measured rate; station boards show live counts. Under it a departures strip: the latest window's top 3 and the newest alert. Primary action: "Where to?" search (Ctrl+K) top right.

FORM: Midnight Transit Diagram (catalog challenger `wayfinding-cartography-signage-midnight-transit-diagram`, picked by the user over the assigned Bench Instrument); my ordered list ranked the seismic observatory first, the instrument third. Seed key 255f064c. Signature interaction: trains moving along the topic lines at the live event rate, and search results routed as octilinear lines from "you are here" on the meaning map. Guided tour rides a train down the rail, one station per step, for the live presentation.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
