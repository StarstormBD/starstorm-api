import { ArrowRight, X } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import type { PipelineStats, Status, TimelinePoint } from "../api/types";
import { formatNumber, formatPercent, formatTime } from "../lib/format";
import type { LineId } from "../lib/lines";

// The pipeline as a transit diagram. Lines bend only at 45 and 90 degrees; MongoDB is the interchange where
// every line ends. Coordinates are in the SVG's own units.

type Segment = { line: LineId; d: string; feeder?: boolean };

const SEGMENTS: Segment[] = [
  { line: "batch", d: "M70,300 V520 H930 V330" },
  { line: "trunk", d: "M70,300 H390" },
  { line: "trunk", d: "M408,170 H600" },
  { line: "trunk", d: "M408,300 H600" },
  { line: "trunk", d: "M408,430 H600" },
  { line: "trunk", d: "M958,300 H1170" },
  { line: "cobalt", d: "M600,170 H800 L930,300" },
  { line: "cobalt", d: "M600,170 V300" },
  { line: "scarlet", d: "M600,300 H930" },
  { line: "green", d: "M600,430 H800 L930,300" },
  { line: "green", d: "M600,170 L640,210 V390 L680,430", feeder: true },
];

// Trains run on these: one path per line, from where its messages start to MongoDB.
const ROUTES: Partial<Record<LineId, string>> = {
  trunk: "M70,300 H390 M408,300 H600",
  cobalt: "M600,170 H800 L930,300",
  scarlet: "M600,300 H930",
  green: "M600,430 H800 L930,300",
};

const INK: Record<LineId, string> = {
  trunk: "var(--trunk)",
  cobalt: "var(--cobalt)",
  scarlet: "var(--scarlet)",
  green: "var(--green)",
  amber: "var(--amber)",
  batch: "var(--trunk)",
};

type StationId =
  | "archive"
  | "producer"
  | "kafka"
  | "q1"
  | "q2"
  | "q3"
  | "explainer"
  | "enricher"
  | "mongo"
  | "api"
  | "web"
  | "baselines"
  | "batchjobs";

interface StationSpec {
  x: number;
  y: number;
  name: string;
  sub: string;
  /** Where the label goes, from the station. */
  label: { dx: number; dy: number; anchor: "start" | "middle" | "end" };
  techs?: string[];
  /** Pills under the label instead of above it, where a line runs above. */
  techsBelow?: boolean;
  kind?: "interchange" | "capsule" | "here";
}

const STATIONS: Record<StationId, StationSpec> = {
  archive: { x: 70, y: 300, name: "GH Archive", sub: "hourly event files", label: { dx: 0, dy: -64, anchor: "middle" } },
  producer: { x: 230, y: 300, name: "Producer", sub: "replay at set speed", label: { dx: 0, dy: -64, anchor: "middle" } },
  kafka: { x: 390, y: 300, name: "Kafka", sub: "4 topics · 18 partitions", label: { dx: 0, dy: -178, anchor: "middle" }, kind: "capsule" },
  q1: { x: 600, y: 170, name: "Q1 · Windows", sub: "Structured Streaming", label: { dx: 0, dy: -64, anchor: "middle" }, techs: ["HLL++", "CMS top-k"] },
  q2: { x: 600, y: 300, name: "Q2 · Alerts", sub: "baseline + star farms", label: { dx: -18, dy: 34, anchor: "end" }, techs: ["CMS farms"], techsBelow: true },
  q3: { x: 600, y: 430, name: "Q3 · Attention", sub: "sliding 1-hour score", label: { dx: 0, dy: 40, anchor: "middle" } },
  explainer: { x: 770, y: 300, name: "Explainer", sub: "LLM reason + category", label: { dx: 0, dy: -64, anchor: "middle" } },
  enricher: { x: 770, y: 430, name: "Enricher", sub: "GitHub API · embeddings", label: { dx: 0, dy: 40, anchor: "middle" }, techs: ["Bloom", "LSH"] },
  mongo: { x: 930, y: 300, name: "MongoDB", sub: "9 collections", label: { dx: 24, dy: 48, anchor: "start" }, kind: "interchange" },
  api: { x: 1070, y: 300, name: "API", sub: "FastAPI · read-only", label: { dx: 0, dy: -64, anchor: "middle" }, techs: ["LSH search"] },
  web: { x: 1170, y: 300, name: "You are here", sub: "this web app · SSE", label: { dx: 0, dy: 40, anchor: "middle" }, kind: "here" },
  baselines: { x: 470, y: 520, name: "Baselines", sub: "Spark SQL · 10–11 Mar", label: { dx: 0, dy: 40, anchor: "middle" } },
  batchjobs: { x: 770, y: 520, name: "Insights · Eval", sub: "Spark SQL batch", label: { dx: 0, dy: 40, anchor: "middle" } },
};

interface Props {
  stats?: PipelineStats;
  status?: Status;
  latest?: TimelinePoint;
}

/** Live counts per station, from MongoDB. */
function count(id: StationId, stats?: PipelineStats): string | undefined {
  if (!stats) return undefined;
  const n = formatNumber;
  switch (id) {
    case "producer":
      return stats.eventsPerSecond !== undefined ? `${n(stats.eventsPerSecond)} events/s` : undefined;
    case "archive":
      return stats.lastFile ? `sent ${stats.lastFile}` : undefined;
    case "q1":
      return `${n(stats.windows)} windows`;
    case "q2":
      return `${n(stats.alerts.total)} alerts · ${n(stats.alerts.active)} active`;
    case "explainer":
      return `${n(stats.alerts.explained)} explained`;
    case "enricher":
      return `${n(stats.repos.embedded)} embedded`;
    case "mongo":
      return `${n(stats.repos.total)} repos`;
    case "baselines":
      return `${n(stats.baselines)} baselines`;
    case "batchjobs":
      return `${n(stats.insights)} insights · ${n(stats.evalRuns)} runs`;
    default:
      return undefined;
  }
}

export function NetworkMap({ stats, status, latest }: Props) {
  const [selected, setSelected] = useState<StationId>();
  const rates = useLineRates(stats, status);

  return (
    <div className="network" data-tour="network-map">
      <svg viewBox="0 0 1240 600" role="group" aria-label="The StarStorm pipeline as a network map">
        <defs>
          <pattern id="grain" width="4" height="4" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.5" fill="var(--ink)" opacity="0.05" />
          </pattern>
        </defs>
        <rect width="1240" height="600" fill="url(#grain)" />

        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {SEGMENTS.map((segment, index) => (
            <path
              key={index}
              d={segment.d}
              stroke={INK[segment.line]}
              strokeWidth={segment.feeder ? 5 : segment.line === "batch" ? 4 : 9}
              strokeDasharray={segment.line === "batch" ? "10 8" : undefined}
              opacity={segment.feeder ? 0.75 : 1}
            />
          ))}
        </g>

        <Trains rates={rates} />

        {(Object.keys(STATIONS) as StationId[]).map((id) => (
          <StationMark
            key={id}
            id={id}
            spec={STATIONS[id]}
            count={count(id, stats)}
            selected={selected === id}
            onSelect={() => setSelected(selected === id ? undefined : id)}
          />
        ))}
      </svg>

      {selected && (
        <StationCard id={selected} stats={stats} status={status} latest={latest} onClose={() => setSelected(undefined)} />
      )}

      <div className="net-legend" aria-label="Lines">
        <span>
          <i className="bullet c-trunk" /> github-events
        </span>
        <span>
          <i className="bullet c-cobalt" /> repo-windows
        </span>
        <span>
          <i className="bullet c-scarlet" /> trend-alerts
        </span>
        <span>
          <i className="bullet c-green" /> repos-to-enrich
        </span>
        <span>
          <i className="bullet c-batch" /> Spark SQL batch
        </span>
        <span>
          <i className="chip c-amber chip-line">Sketch</i> probabilistic structure
        </span>
        <span style={{ marginLeft: "auto" }}>Trains run at the measured rate · click a station</span>
      </div>
    </div>
  );
}

function StationMark(props: {
  id: StationId;
  spec: StationSpec;
  count?: string;
  selected: boolean;
  onSelect: () => void;
}) {
  const { spec, count: live, selected, onSelect } = props;
  const { x, y, label } = spec;
  const lx = x + label.dx;
  const ly = y + label.dy;
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect();
    }
  };

  let mark: ReactNode;
  if (spec.kind === "capsule") {
    mark = <rect className="net-ring" x={x - 18} y={150} width={36} height={300} rx={18} fill="var(--ground)" stroke="var(--ink)" strokeWidth={5} />;
  } else if (spec.kind === "interchange") {
    mark = <circle className="net-ring" cx={x} cy={y} r={28} fill="var(--ground)" stroke="var(--ink)" strokeWidth={7} />;
  } else if (spec.kind === "here") {
    mark = (
      <>
        <circle cx={x} cy={y} r={20} fill="var(--scarlet)" opacity={0.25}>
          <animate attributeName="r" values="14;26;14" dur="2.4s" repeatCount="indefinite" />
        </circle>
        <circle className="net-ring" cx={x} cy={y} r={12} fill="var(--scarlet)" stroke="var(--ink)" strokeWidth={4} />
      </>
    );
  } else {
    mark = <circle className="net-ring" cx={x} cy={y} r={12} fill="var(--ground)" stroke="var(--ink)" strokeWidth={5} />;
  }

  return (
    <g
      className={selected ? "net-station selected" : "net-station"}
      role="button"
      tabIndex={0}
      aria-label={`${spec.name}: ${spec.sub}${live ? `, ${live}` : ""}`}
      aria-pressed={selected}
      onClick={onSelect}
      onKeyDown={onKey}
    >
      {/* a larger invisible target, easier to hit than the ring */}
      <circle cx={x} cy={y} r={30} fill="transparent" />
      {mark}
      <text x={lx} y={ly} textAnchor={label.anchor} className="net-label" fontSize={19}>
        {spec.name}
      </text>
      <text x={lx} y={ly + 21} textAnchor={label.anchor} className="net-sub" fontSize={15}>
        {spec.sub}
      </text>
      {live && (
        <text x={lx} y={ly + 43} textAnchor={label.anchor} className="net-count" fontSize={19} fill="var(--ink)">
          {live}
        </text>
      )}
      {spec.techs && (
        <Techs x={lx} y={spec.techsBelow ? ly + 72 : ly - 36} anchor={label.anchor} techs={spec.techs} />
      )}
    </g>
  );
}

/** Amber pills: the probabilistic structures used at a station. */
function Techs({ x, y, anchor, techs }: { x: number; y: number; anchor: string; techs: string[] }) {
  const widths = techs.map((tech) => tech.length * 8.2 + 18);
  const total = widths.reduce((sum, width) => sum + width, 0) + (techs.length - 1) * 6;
  let at = anchor === "middle" ? x - total / 2 : anchor === "end" ? x - total : x;
  return (
    <g aria-hidden>
      {techs.map((tech, index) => {
        const left = at;
        at += widths[index]! + 6;
        return (
          <g key={tech}>
            <rect x={left} y={y - 16} width={widths[index]} height={23} rx={11.5} fill="var(--amber)" />
            <text x={left + widths[index]! / 2} y={y + 1} textAnchor="middle" fontSize={13.5} className="net-label" fill="var(--enamel)" style={{ fill: "var(--enamel)", stroke: "none" }}>
              {tech}
            </text>
          </g>
        );
      })}
    </g>
  );
}

const DESCRIPTIONS: Record<StationId, { title: string; text: string; to?: string; techs?: string[] }> = {
  archive: {
    title: "GH Archive",
    text: "Every public GitHub event, one gzipped JSON file per hour. The replay reads 12 March 2025 from disk; live mode downloads each new hour as it is published.",
  },
  producer: {
    title: "Producer",
    text: "Trims each event to the fields StarStorm needs, sorts the hour by time and publishes it to the github-events topic at the replay speed, keyed by repo.",
  },
  kafka: {
    title: "Kafka",
    text: "The broker between every stage. github-events (6 partitions), repo-windows (6), repos-to-enrich (3) and trend-alerts (3). Each job reads at its own pace, so a slow one never stops the others.",
  },
  q1: {
    title: "Q1 · Windows",
    text: "Spark Structured Streaming: 5-minute tumbling windows with a watermark, bots and duplicate ids dropped. Attention per repo, distinct users with HyperLogLog++, and the top 10 with a Count-Min Sketch, each next to its exact answer.",
    to: "/rising",
    techs: ["HyperLogLog++", "Count-Min Sketch"],
  },
  q2: {
    title: "Q2 · Alerts",
    text: "Joins each repo's window with its baseline from the two days before. An alert opens when attention jumps far above that, and closes when it calms down. A Count-Min Sketch of stars per account flags star farms.",
    to: "/alerts",
    techs: ["Count-Min Sketch"],
  },
  q3: {
    title: "Q3 · Attention",
    text: "A sliding 1-hour attention score per repo. Repos that reach it are sent to the enricher, so their README is read while they are still rising.",
  },
  explainer: {
    title: "Explainer",
    text: "Reads trend-alerts and asks an LLM for one sentence on why the repo is trending and a category, from its README. Without an API key it is off, and alerts stay without a reason.",
    to: "/alerts",
  },
  enricher: {
    title: "Enricher",
    text: "Fetches README and topics from the GitHub API once per repo (a Bloom filter remembers which), embeds the text with all-MiniLM-L6-v2 into 384 numbers, and files it under 16 LSH band keys.",
    to: "/search",
    techs: ["Bloom filter", "LSH"],
  },
  mongo: {
    title: "MongoDB",
    text: "Where every line ends: windows, repo_windows, repos, alerts, baselines, insights, eval_runs, lsh_config and status. The pipeline writes; this app only reads.",
  },
  api: {
    title: "API",
    text: "FastAPI over MongoDB, read-only: finds, counts and read-only aggregations, never a write. Search repeats the enricher's LSH steps exactly, then ranks by cosine.",
    to: "/search",
  },
  web: {
    title: "You are here",
    text: "This app. New alerts and windows arrive over Server-Sent Events, so every page updates without a reload.",
  },
  baselines: {
    title: "Baselines",
    text: "A Spark SQL batch job over 10 and 11 March: each repo's mean and spread of attention per 5 minutes, zeros included. Q2 compares every window with it.",
    to: "/alerts",
  },
  batchjobs: {
    title: "Insights · Accuracy runs",
    text: "Spark SQL over the stored day: peak hours, trend durations, categories and GitHub Trending against our alerts; and every sketch run against the exact answer at several settings.",
    to: "/insights",
  },
};

function StationCard(props: {
  id: StationId;
  stats?: PipelineStats;
  status?: Status;
  latest?: TimelinePoint;
  onClose: () => void;
}) {
  const { id, stats, status, latest, onClose } = props;
  const about = DESCRIPTIONS[id];
  const n = formatNumber;
  const rows: [string, string][] = [];
  if (stats) {
    if (id === "archive" || id === "producer") {
      if (status?.githubTime) rows.push(["GitHub time reached", `${formatTime(status.githubTime)} UTC`]);
      if (stats.speed) rows.push(["Replay speed", `${stats.speed}x`]);
      if (stats.lastFile) rows.push(["Last hour sent", stats.lastFile]);
      if (stats.eventsPerSecond !== undefined) rows.push(["Events per second", n(stats.eventsPerSecond)]);
    }
    if (id === "kafka" || id === "q1") {
      rows.push(["Events counted", n(stats.events)]);
      rows.push(["Windows finished", n(stats.windows)]);
      rows.push(["Repo × window rows", n(stats.repoWindows)]);
    }
    if (id === "q1" && latest) {
      if (latest.hllError !== undefined) rows.push(["HyperLogLog error, latest", formatPercent(Math.abs(latest.hllError))]);
      if (latest.top10Overlap !== undefined) rows.push(["Sketch top 10 = exact", `${latest.top10Overlap} of 10`]);
    }
    if (id === "q1" && stats.watermarkLagSeconds !== undefined) {
      rows.push(["Behind the producer", `${n(stats.watermarkLagSeconds / 60)} GitHub min`]);
    }
    if (id === "q2" || id === "explainer") {
      rows.push(["Alerts", n(stats.alerts.total)]);
      rows.push(["Active now", n(stats.alerts.active)]);
      rows.push(["Suspicious", n(stats.alerts.suspicious)]);
      rows.push(["Explained by the LLM", n(stats.alerts.explained)]);
    }
    if (id === "q3" || id === "enricher") {
      rows.push(["Repos embedded", n(stats.repos.embedded)]);
      rows.push(["READMEs fetched", n(stats.repos.fetched)]);
      rows.push(["Waiting for GitHub", n(stats.repos.pending)]);
      rows.push(["Gone from GitHub", n(stats.repos.notFound)]);
    }
    if (id === "mongo" || id === "api" || id === "web") {
      rows.push(["Repos", n(stats.repos.total)]);
      rows.push(["Repos with attention", n(stats.repos.tracked)]);
      rows.push(["Windows", n(stats.windows)]);
      rows.push(["Alerts", n(stats.alerts.total)]);
    }
    if (id === "baselines") rows.push(["Repos with a baseline", n(stats.baselines)]);
    if (id === "batchjobs") {
      rows.push(["Insight documents", n(stats.insights)]);
      rows.push(["Accuracy runs", n(stats.evalRuns)]);
    }
  }

  return (
    <aside className="station-card" aria-label={about.title}>
      <button type="button" className="icon-button close" onClick={onClose} aria-label="Close">
        <X size={16} aria-hidden />
      </button>
      <h3>{about.title}</h3>
      {about.techs && (
        <div className="techs">
          {about.techs.map((tech) => (
            <span key={tech} className="chip chip-line c-amber">
              {tech}
            </span>
          ))}
        </div>
      )}
      <p>{about.text}</p>
      {rows.length > 0 && (
        <dl>
          {rows.map(([name, value]) => (
            <div key={name} style={{ display: "contents" }}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {about.to && (
        <Link to={about.to} className="button">
          Ride this line <ArrowRight size={16} aria-hidden />
        </Link>
      )}
    </aside>
  );
}

// ---- Trains ---------------------------------------------------------------------------------------------

type Rates = Partial<Record<LineId, number>>; // trains per second

/** How busy each line is, from how the counts in MongoDB grow between two polls. Nothing moves when the
 * replay has ended or the pipeline is stopped. */
function useLineRates(stats?: PipelineStats, status?: Status): Rates {
  const previous = useRef<{ at: number; stats: PipelineStats }>(undefined);
  const [rates, setRates] = useState<Rates>({});

  useEffect(() => {
    if (!stats) return;
    const now = Date.now();
    const before = previous.current;
    previous.current = { at: now, stats };
    if (!before || before.stats.generatedAt === stats.generatedAt) return;
    const seconds = Math.max((now - before.at) / 1000, 1);
    const grew = (pick: (s: PipelineStats) => number) => Math.max(pick(stats) - pick(before.stats), 0) / seconds;
    const moving = before.stats.githubTime !== stats.githubTime;
    setRates({
      trunk: moving ? Math.min((stats.eventsPerSecond ?? 0) / 90, 6) : 0,
      cobalt: Math.min(grew((s) => s.repoWindows) / 12, 3),
      scarlet: Math.min(grew((s) => s.alerts.total) * 4 + (moving && stats.alerts.active > 0 ? 0.25 : 0), 2),
      green: Math.min(grew((s) => s.repos.embedded + s.repos.fetched) / 2, 3),
    });
  }, [stats, status]);

  return rates;
}

const SPEED = 150; // units per second

function Trains({ rates }: { rates: Rates }) {
  const layer = useRef<SVGGElement>(null);
  const ratesRef = useRef(rates);
  ratesRef.current = rates;

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const group = layer.current!;
    const namespace = "http://www.w3.org/2000/svg";
    const paths = Object.entries(ROUTES).map(([line, d]) => {
      const path = document.createElementNS(namespace, "path");
      path.setAttribute("d", d!);
      return { line: line as LineId, path, length: path.getTotalLength() };
    });
    // getTotalLength needs the path in the document.
    for (const { path } of paths) {
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", "none");
      group.appendChild(path);
    }
    for (const route of paths) route.length = route.path.getTotalLength();

    const trains: { line: LineId; born: number; dot: SVGCircleElement; route: (typeof paths)[number] }[] = [];
    const due: Partial<Record<LineId, number>> = {};
    let last = performance.now();
    let frame = 0;

    const tick = (now: number) => {
      const elapsed = Math.min((now - last) / 1000, 0.1);
      last = now;
      for (const route of paths) {
        const rate = ratesRef.current[route.line] ?? 0;
        due[route.line] = (due[route.line] ?? Math.random()) + rate * elapsed;
        while ((due[route.line] ?? 0) >= 1 && trains.length < 60) {
          due[route.line]! -= 1;
          const dot = document.createElementNS(namespace, "circle");
          dot.setAttribute("r", route.line === "trunk" ? "4.5" : "5");
          dot.setAttribute("fill", route.line === "trunk" ? "var(--ground)" : "var(--porcelain)");
          dot.setAttribute("stroke", route.line === "trunk" ? "var(--trunk)" : "var(--ground)");
          dot.setAttribute("stroke-width", "2");
          group.appendChild(dot);
          trains.push({ line: route.line, born: now, dot, route });
        }
      }
      for (let index = trains.length - 1; index >= 0; index--) {
        const train = trains[index]!;
        const distance = ((now - train.born) / 1000) * SPEED;
        if (distance >= train.route.length) {
          train.dot.remove();
          trains.splice(index, 1);
          continue;
        }
        const point = train.route.path.getPointAtLength(distance);
        train.dot.setAttribute("cx", point.x.toFixed(1));
        train.dot.setAttribute("cy", point.y.toFixed(1));
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      group.replaceChildren();
    };
  }, []);

  return <g ref={layer} aria-hidden />;
}
