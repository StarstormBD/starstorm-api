import { CheckCircle2, CircleAlert, ShieldAlert } from "lucide-react";
import type { CSSProperties } from "react";
import { useLeaderboard, useTop, useWindows } from "../api/queries";
import type { Leader, TopWindow } from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { QueryView, Skeleton, WaitingForData } from "../components/QueryView";
import { RepoLink } from "../components/RepoLink";
import { UsersChart } from "../components/UsersChart";
import { CATEGORY_NAMES, formatDate, formatNumber, formatTime } from "../lib/format";

/** US1: the 10 repos gaining the most attention in the latest finished 5-minute window. */
export function RisingNowPage() {
  const top = useTop();
  const windows = useWindows();

  return (
    <>
      <PageHeader title="Rising now" line="cobalt">
        The repositories gaining the most attention on GitHub in the latest 5 minutes, as Q1 finishes each window. A star
        counts 1, a fork 2.
      </PageHeader>

      <div className="grid-main-side">
        <QueryView query={top} loading={<Skeleton height={640} />}>
          {({ window }) =>
            window ? (
              <Departures window={window} />
            ) : (
              <WaitingForData>
                The pipeline hasn't finished its first 5-minute window yet. The board fills in by itself.
              </WaitingForData>
            )
          }
        </QueryView>
        <QueryView query={windows} loading={<Skeleton height={420} />}>
          {({ items }) => items.length > 0 && <UsersChart windows={items} />}
        </QueryView>
      </div>

      <Busiest />
    </>
  );
}

/** The departures board: the top 10 of one window. The rows flap in when a new window lands. */
function Departures({ window }: { window: TopWindow }) {
  const repos = window.top10Approx ?? [];
  const exact = new Map((window.top10Exact ?? []).map((row) => [row.repo, row.attention]));
  const matching = repos.filter((row) => exact.has(row.repo)).length;
  const most = Math.max(...repos.map((row) => row.attention), 1);

  return (
    <section className="board c-cobalt" data-tour="departures" aria-labelledby="departures">
      <div className="board-head">
        <div>
          <h2 className="board-title" id="departures">
            <span className="bullet" /> Departures
          </h2>
          <div className="window-time" style={{ marginTop: "0.6rem" }}>
            <time dateTime={window.windowStart}>
              {formatTime(window.windowStart)}
              {window.windowEnd && `–${formatTime(window.windowEnd)}`}
            </time>{" "}
            <small style={{ whiteSpace: "nowrap" }}>UTC · {formatDate(window.windowStart)}</small>
          </div>
        </div>
        <div className="window-facts">
          {window.distinctUsersApprox !== undefined && (
            <span>
              <strong>{formatNumber(window.distinctUsersApprox)}</strong>people active
            </span>
          )}
          {window.totalEvents !== undefined && (
            <span>
              <strong>{formatNumber(window.totalEvents)}</strong>events
            </span>
          )}
        </div>
      </div>

      {window.noActivity ? (
        <p className="muted">No repository got a star or a fork in this window.</p>
      ) : (
        <table className="timetable departures">
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Repository</th>
              <th scope="col" className="r">
                Attention
              </th>
            </tr>
          </thead>
          <tbody key={window.windowStart}>
            {repos.map((row, index) => {
              const exactValue = exact.get(row.repo);
              return (
                <tr key={row.repo}>
                  <td className="rank">
                    <span className="flap" style={{ "--i": index } as CSSProperties}>
                      {index + 1}
                    </span>
                  </td>
                  <td className="dest">
                    <span className="flap" style={{ "--i": index } as CSSProperties}>
                      <RepoLink repo={row.repo} />
                    </span>
                  </td>
                  <td className="att">
                    <div className="attention-cell">
                      <span className="attention-bar" style={{ "--share": row.attention / most } as CSSProperties} />
                      <span>
                        <span className="attention-num flap" style={{ "--i": index } as CSSProperties}>
                          {formatNumber(row.attention)}
                        </span>
                        <span className="exact-note">
                          {exactValue === undefined ? "not in exact top 10" : `exact ${formatNumber(exactValue)}`}
                        </span>
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {repos.length > 0 && (
        <p className="sketch-check">
          {matching === repos.length ? <CheckCircle2 size={18} aria-hidden /> : <CircleAlert size={18} aria-hidden />}
          <span>
            Estimated with a Count-Min Sketch and a top-k heap.{" "}
            <span className={matching === repos.length ? "matches-exact" : undefined}>
              {matching} of {repos.length} are in the exact top 10.
            </span>
          </span>
        </p>
      )}
    </section>
  );
}

/** The repos with the most attention over everything replayed so far, each with its day as a strip. */
function Busiest() {
  const leaders = useLeaderboard(15);
  const now = useTop().data?.window?.windowStart;
  const scale = Math.max(1, ...(leaders.data?.items ?? []).flatMap((leader) => leader.history.map(([, value]) => value)));
  return (
    <QueryView query={leaders} loading={<Skeleton height={520} />}>
      {({ items }) =>
        items.length > 0 && (
          <section className="board c-cobalt" aria-labelledby="busiest">
            <div className="board-head">
              <h2 className="board-title" id="busiest">
                <span className="bullet" /> Busiest today
              </h2>
              <p className="board-note">
                Attention over every window so far. Each strip is a repo's day, one cell per 5 minutes, all on one
                scale: the brighter, the more attention. The white tick is now.
              </p>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table className="timetable">
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Repository</th>
                    <th scope="col" style={{ width: "38%" }}>
                      Service pattern, 00:00–24:00 UTC
                    </th>
                    <th scope="col" className="r">
                      Stars
                    </th>
                    <th scope="col" className="r">
                      Forks
                    </th>
                    <th scope="col" className="r">
                      Attention
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((leader, index) => (
                    <LeaderRow key={leader.repo} leader={leader} rank={index + 1} scale={scale} now={now} />
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )
      }
    </QueryView>
  );
}

const DAY_MS = 24 * 60 * 60_000;
const WINDOW_MS = 5 * 60_000;

function LeaderRow({ leader, rank, scale, now }: { leader: Leader; rank: number; scale: number; now?: string }) {
  const alerts = leader.alerts;
  return (
    <tr>
      <td className="rank big-num" style={{ color: "var(--ink-3)", width: "2.5rem" }}>
        {rank}
      </td>
      <td>
        <span style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
          <RepoLink repo={leader.repo} />
          {alerts?.active && <span className="chip chip-active">Spiking</span>}
          {alerts?.suspicious && (
            <span className="chip chip-warning">
              <ShieldAlert size={12} aria-hidden /> Suspicious
            </span>
          )}
          {alerts && !alerts.active && (
            <span className="chip">
              {alerts.count} {alerts.count === 1 ? "alert" : "alerts"}
            </span>
          )}
          {alerts?.category && <span className="chip">{CATEGORY_NAMES[alerts.category]}</span>}
        </span>
        {leader.description && (
          <small style={{ display: "block", maxWidth: "52ch", marginTop: "0.2rem" }}>{leader.description}</small>
        )}
      </td>
      <td>
        <Pattern history={leader.history} scale={scale} now={now} />
      </td>
      <td className="r num">{formatNumber(leader.totalStars)}</td>
      <td className="r num">{formatNumber(leader.totalForks)}</td>
      <td className="r big-num">{formatNumber(leader.attention)}</td>
    </tr>
  );
}

/** A repo's day as 288 cells. */
/** A repo's day, one cell per window. One scale for every row (the busiest window of any of them), square-rooted
 * so a quiet repo's activity still shows, and a tick at the latest window. */
function Pattern({ history, scale, now }: { history: [string, number][]; scale: number; now?: string }) {
  const first = history[0];
  if (!first) return null;
  const dayStart = Math.floor(Date.parse(first[0]) / DAY_MS) * DAY_MS;
  const cells = new Array<number>(288).fill(0);
  for (const [start, attention] of history) {
    const index = Math.floor((Date.parse(start) - dayStart) / WINDOW_MS);
    if (index >= 0 && index < 288) cells[index] = attention;
  }
  const peak = Math.max(...cells, 1);
  const busiest = cells.indexOf(peak);
  return (
    <div
      className="pattern"
      role="img"
      aria-label={`Busiest at ${formatTime(dayStart + busiest * WINDOW_MS)} UTC with ${peak} in 5 minutes`}
      title={`Peak ${peak} at ${formatTime(dayStart + busiest * WINDOW_MS)} UTC`}
    >
      {cells.map((value, index) => (
        <span key={index} data-zero={value === 0 ? "" : undefined} style={{ "--v": Math.sqrt(value / scale) } as CSSProperties} />
      ))}
      {now && Date.parse(now) >= dayStart && Date.parse(now) < dayStart + DAY_MS && (
        <i className="pattern-now" style={{ left: `${((Date.parse(now) - dayStart) / DAY_MS) * 100}%` }} />
      )}
    </div>
  );
}
