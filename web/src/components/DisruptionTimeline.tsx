import { useNavigate } from "react-router";
import { repoPath, useAlerts, useStatus } from "../api/queries";
import type { Alert } from "../api/types";
import { formatDuration, formatNumber, formatTime } from "../lib/format";

const DAY_MS = 24 * 60 * 60_000;
const WINDOW_MS = 5 * 60_000;
const LANE = 14; // px per lane

/** Every alert of the day as a bar across 24 hours, packed into as few lanes as they fit. */
export function DisruptionTimeline() {
  const alerts = useAlerts({}, 500).data?.items ?? [];
  const githubTime = useStatus().data?.githubTime;
  const navigate = useNavigate();
  if (alerts.length === 0) return null;

  const firstStart = Math.min(...alerts.map((alert) => Date.parse(alert.start)));
  const dayStart = Math.floor(firstStart / DAY_MS) * DAY_MS;
  const span = (alert: Alert) => {
    const start = Date.parse(alert.start);
    const end = alert.end
      ? Date.parse(alert.end)
      : start + Math.max((alert.durationMinutes ?? 5) * 60_000, WINDOW_MS);
    return [start, end] as const;
  };

  // Greedy lanes: each alert goes in the first lane free at its start.
  const lanes: number[] = [];
  const placed = [...alerts]
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
    .map((alert) => {
      const [start, end] = span(alert);
      let lane = lanes.findIndex((free) => free <= start);
      if (lane === -1) lane = lanes.push(0) - 1;
      lanes[lane] = end + WINDOW_MS;
      return { alert, start, end, lane };
    });
  const at = (time: number) => `${((time - dayStart) / DAY_MS) * 100}%`;
  const now = githubTime ? Date.parse(githubTime) : undefined;
  const active = alerts.filter((alert) => alert.status === "active").length;

  return (
    <section className="board c-scarlet" data-tour="gantt" aria-labelledby="disruptions">
      <div className="board-head">
        <h2 className="board-title" id="disruptions">
          <span className="bullet" /> Disruptions over the day
        </h2>
        <p className="board-meta">
          <strong>{formatNumber(alerts.length)}</strong> alerts · <strong>{active}</strong> active ·{" "}
          <span style={{ color: "var(--amber-ink)" }}>amber</span> = suspicious stars
        </p>
      </div>
      <div className="gantt">
        <div className="gantt-lanes" style={{ height: lanes.length * LANE + 8 }}>
          {placed.map(({ alert, start, end, lane }) => (
            <button
              key={alert._id}
              type="button"
              className={`gantt-bar ${alert.status === "active" ? "active" : "closed"}${alert.suspicious ? " suspicious" : ""}`}
              style={{ left: at(start), width: `max(6px, ${((end - start) / DAY_MS) * 100}%)`, top: lane * LANE + 4 }}
              onClick={() => navigate(repoPath(alert.repo))}
              title={`${alert.repo} · ${formatTime(alert.start)} UTC · ${formatDuration(alert.durationMinutes ?? 5)} · peak ${alert.peakScore ?? "–"}`}
              aria-label={`${alert.repo}, from ${formatTime(alert.start)} UTC for ${formatDuration(alert.durationMinutes ?? 5)}${alert.status === "active" ? ", still active" : ""}`}
            />
          ))}
          {now !== undefined && now > dayStart && now < dayStart + DAY_MS && (
            <span className="gantt-now" style={{ left: at(now) }} aria-hidden>
              <span>NOW {formatTime(now)}</span>
            </span>
          )}
        </div>
        <div className="gantt-axis" aria-hidden>
          {Array.from({ length: 24 }, (_, hour) => (
            <span key={hour}>{hour % 3 === 0 ? `${String(hour).padStart(2, "0")}:00` : ""}</span>
          ))}
        </div>
      </div>
    </section>
  );
}
