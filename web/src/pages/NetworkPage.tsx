import { ArrowRight, ShieldAlert, TriangleAlert } from "lucide-react";
import type { CSSProperties } from "react";
import { Link } from "react-router";
import { useAlerts, usePipeline, useStatus, useTimeline, useTop } from "../api/queries";
import type { PipelineStats, TimelinePoint } from "../api/types";
import { NetworkMap } from "../components/NetworkMap";
import { PageHeader } from "../components/PageHeader";
import { QueryView, Skeleton, WaitingForData } from "../components/QueryView";
import { RepoLink } from "../components/RepoLink";
import { formatNumber, formatPercent, formatTime } from "../lib/format";
import { EVENT_NAMES } from "../lib/insights";
import { EVENT_COLORS, OTHER_EVENTS } from "../lib/lines";

/** The whole pipeline at a glance, live: what flows on each line and where it is now. */
export function NetworkPage() {
  const pipeline = usePipeline();
  const status = useStatus().data;
  const timeline = useTimeline().data?.items;
  const latest = timeline?.at(-1);

  return (
    <>
      <PageHeader title="The network" line="trunk">
        Every public GitHub event, through Kafka and Spark into MongoDB, as it happens. Each line is a Kafka topic, each
        station a job; trains run at the rate measured in MongoDB. Select a station to see what it does.
      </PageHeader>

      <NetworkMap stats={pipeline.data} status={status} latest={latest} />

      <QueryView query={pipeline} loading={<Skeleton height={360} />}>
        {(stats) =>
          stats.windows === 0 ? (
            <WaitingForData>
              No 5-minute window has finished yet. The first one lands within a minute of the replay starting.
            </WaitingForData>
          ) : (
            <div className="grid-main-side">
              <div style={{ display: "grid", gap: "1.5rem", alignContent: "start" }}>
                <LineStatus stats={stats} latest={latest} />
                {latest && <EventMix window={latest} />}
              </div>
              <div style={{ display: "grid", gap: "1.5rem", alignContent: "start" }}>
                <Arrivals />
                <LatestAlerts />
              </div>
            </div>
          )
        }
      </QueryView>
    </>
  );
}

function LineStatus({ stats, latest }: { stats: PipelineStats; latest?: TimelinePoint }) {
  const n = formatNumber;
  const rows = [
    {
      line: "trunk",
      name: "Event line",
      topic: "github-events",
      now: stats.eventsPerSecond !== undefined ? `${n(stats.eventsPerSecond)}/s` : "–",
      nowNote: "latest window",
      total: n(stats.events),
      totalNote: "events counted",
    },
    {
      line: "cobalt",
      name: "Window line",
      topic: "repo-windows",
      now: stats.latestWindowStart ? formatTime(stats.latestWindowStart) : "–",
      nowNote: "latest window, UTC",
      total: n(stats.repoWindows),
      totalNote: "repo × window rows",
    },
    {
      line: "scarlet",
      name: "Alert line",
      topic: "trend-alerts",
      now: n(stats.alerts.active),
      nowNote: "active",
      total: n(stats.alerts.total),
      totalNote: `alerts · ${n(stats.alerts.suspicious)} suspicious`,
    },
    {
      line: "green",
      name: "Enrich line",
      topic: "repos-to-enrich",
      now: n(stats.repos.pending),
      nowNote: "waiting for GitHub",
      total: n(stats.repos.embedded),
      totalNote: `embedded · ${n(stats.repos.fetched)} READMEs`,
    },
    {
      line: "amber",
      name: "Sketches",
      topic: "HyperLogLog++ · Count-Min Sketch",
      now: latest?.hllError !== undefined ? formatPercent(Math.abs(latest.hllError)) : "–",
      nowNote: "HLL error, latest",
      total: latest?.top10Overlap !== undefined ? `${latest.top10Overlap}/10` : "–",
      totalNote: "CMS top 10 = exact",
    },
    {
      line: "batch",
      name: "Batch line",
      topic: "Spark SQL",
      now: n(stats.baselines),
      nowNote: "repo baselines",
      total: n(stats.insights + stats.evalRuns),
      totalNote: "insight docs + accuracy runs",
    },
  ];

  return (
    <section className="board" data-tour="line-status" aria-labelledby="line-status">
      <div className="board-head">
        <h2 className="board-title" id="line-status">
          Line status
        </h2>
        {stats.watermarkLagSeconds !== undefined && (
          <p className="board-meta">
            Q1 is <strong>{n(stats.watermarkLagSeconds / 60)} GitHub min</strong> behind the producer: the watermark
          </p>
        )}
      </div>
      <table className="timetable line-status">
        <thead>
          <tr>
            <th scope="col">Line</th>
            <th scope="col" className="r">
              Now
            </th>
            <th scope="col" className="r">
              So far
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}>
              <td>
                <span className="line-name">
                  <span className={`bullet c-${row.line}`} />
                  <span>
                    {row.name}
                    <small>{row.topic}</small>
                  </span>
                </span>
              </td>
              <td className="r">
                <span className="big-num">{row.now}</span>
                <small style={{ display: "block" }}>{row.nowNote}</small>
              </td>
              <td className="r">
                <span className="big-num">{row.total}</span>
                <small style={{ display: "block" }}>{row.totalNote}</small>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Arrivals() {
  const window = useTop().data?.window;
  if (!window?.top10Approx?.length) return null;
  return (
    <section className="board c-cobalt">
      <div className="board-head">
        <h2 className="board-title">
          <span className="bullet" /> Arriving now
        </h2>
        <span className="board-meta">
          {formatTime(window.windowStart)}–{window.windowEnd ? formatTime(window.windowEnd) : ""} UTC
        </span>
      </div>
      <table className="timetable">
        <tbody>
          {window.top10Approx.slice(0, 3).map((row, index) => (
            <tr key={row.repo}>
              <td style={{ width: "2rem" }} className="big-num">
                {index + 1}
              </td>
              <td>
                <RepoLink repo={row.repo} />
              </td>
              <td className="r big-num">{formatNumber(row.attention)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Link to="/rising" className="button" style={{ marginTop: "1rem" }}>
        The full board <ArrowRight size={16} aria-hidden />
      </Link>
    </section>
  );
}

function LatestAlerts() {
  const alerts = useAlerts({}, 3).data?.items;
  if (!alerts?.length) return null;
  return (
    <section className="board">
      <div className="board-head">
        <h2 className="board-title">
          <span className="bullet c-scarlet" /> Service alerts
        </h2>
      </div>
      <ul className="alert-list">
        {alerts.map((alert) => (
          <li key={alert._id} className="alert-row" style={{ gridTemplateColumns: "28px minmax(0,1fr)" }}>
            <span className="alert-icon">
              {alert.suspicious ? (
                <ShieldAlert size={20} color="var(--amber)" aria-label="Suspicious" />
              ) : (
                <TriangleAlert size={20} color="var(--scarlet)" aria-hidden />
              )}
            </span>
            <span>
              <RepoLink repo={alert.repo} />
              <span className="alert-sub" style={{ display: "block" }}>
                {alert.status === "active" ? "Spiking since" : "Spiked at"} {formatTime(alert.start)} UTC
                {alert.peakScore !== undefined && ` · peak ${formatNumber(alert.peakScore)}`}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What the latest window was made of: one bar, every event type. */
function EventMix({ window }: { window: TimelinePoint }) {
  const entries = Object.entries(window.eventsByType).sort(([, a], [, b]) => b - a);
  const total = entries.reduce((sum, [, value]) => sum + value, 0);
  if (total === 0) return null;
  const named = entries.filter(([type]) => EVENT_COLORS[type]);
  const others = total - named.reduce((sum, [, value]) => sum + value, 0);
  const parts = [...named.map(([type, value]) => ({ type, value, color: EVENT_COLORS[type]! })), { type: "Other", value: others, color: OTHER_EVENTS }];

  return (
    <section className="board">
      <div className="board-head">
        <h2 className="board-title">Event mix</h2>
        <span className="board-meta">
          <strong>{formatNumber(total)}</strong> events, {formatTime(window.windowStart)} UTC
        </span>
      </div>
      <div className="mix" role="img" aria-label="Share of each event type in the latest window">
        {parts.map((part) => (
          <span key={part.type} style={{ "--share": part.value, "--c": part.color } as CSSProperties} />
        ))}
      </div>
      <ul className="mix-legend">
        {parts.map((part) => (
          <li key={part.type}>
            <span className="sw" style={{ "--c": part.color } as CSSProperties} />
            {EVENT_NAMES[part.type] ?? "Other events"}
            <span className="v">{formatPercent(part.value / total)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
