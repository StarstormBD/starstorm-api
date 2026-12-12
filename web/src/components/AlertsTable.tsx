import { Activity, ShieldAlert } from "lucide-react";
import type { Alert } from "../api/types";
import { CATEGORY_NAMES, formatDecimal, formatDuration, formatNumber, formatShortDate, formatTime } from "../lib/format";
import { useLive } from "../live/LiveProvider";
import { RepoLink } from "./RepoLink";

interface Props {
  alerts: Alert[];
  /** On a repo's own page, its name is already in the heading. */
  showRepo?: boolean;
  /** A reason the page already shows. The explainer gives all of a repo's alerts the same one. */
  shownReason?: string;
}

export function AlertsTable({ alerts, showRepo = true, shownReason }: Props) {
  const { justChanged } = useLive();
  return (
    <table className="alerts-table">
      <thead>
        <tr>
          <th scope="col">Alert</th>
          <th scope="col">Started (UTC)</th>
          <th scope="col" className="number">
            Lasted
          </th>
          <th scope="col" className="number">
            Latest score
          </th>
          <th scope="col" className="number">
            Peak score
          </th>
          <th scope="col" className="number">
            Usual score
          </th>
        </tr>
      </thead>
      <tbody>
        {alerts.map((alert) => (
          <AlertRow
            key={alert._id}
            alert={alert}
            showRepo={showRepo}
            showReason={alert.reason !== shownReason}
            changed={justChanged.has(alert._id)}
          />
        ))}
      </tbody>
    </table>
  );
}

interface RowProps {
  alert: Alert;
  showRepo: boolean;
  showReason: boolean;
  changed: boolean;
}

function AlertRow({ alert, showRepo, showReason, changed }: RowProps) {
  const active = alert.status === "active";
  return (
    <tr className={changed ? "just-changed" : undefined}>
      <td className="alert-main">
        <div className="alert-title">
          {showRepo && <RepoLink repo={alert.repo} />}
          {active && (
            <span className="chip chip-active">
              <Activity size={13} aria-hidden /> Active
            </span>
          )}
          {alert.suspicious && (
            <span className="chip chip-warning" title={farmShare(alert)}>
              <ShieldAlert size={13} aria-hidden /> Suspicious stars
            </span>
          )}
          <span className={alert.category ? "chip" : "chip chip-muted"}>
            {CATEGORY_NAMES[alert.category ?? "unexplained"]}
          </span>
        </div>
        {alert.reason && showReason && <p className="alert-reason">{alert.reason}</p>}
      </td>
      <td data-label="Started (UTC)">
        <time dateTime={alert.start}>
          {formatTime(alert.start)} <small>{formatShortDate(alert.start)}</small>
        </time>
      </td>
      <td data-label="Lasted" className="number">
        {alert.durationMinutes !== undefined && formatDuration(alert.durationMinutes)} {active && <small>so far</small>}
      </td>
      <td data-label="Latest score" className="number">
        {alert.latestScore !== undefined && formatNumber(alert.latestScore)}
      </td>
      <td data-label="Peak score" className="number strong">
        {alert.peakScore !== undefined && formatNumber(alert.peakScore)}
      </td>
      <td data-label="Usual score" className="number">
        <Usual alert={alert} />
      </td>
    </tr>
  );
}

/** The repo's baseline (its mean attention per 5 minutes), or why there is none to compare with. */
function Usual({ alert }: { alert: Alert }) {
  if (alert.rule === "fixed") return <small>Fixed threshold</small>;
  if (alert.baseline === undefined) return <small>No baseline</small>;
  return <>{formatDecimal(alert.baseline)}</>;
}

function farmShare(alert: Alert): string {
  const share = Math.round((alert.starFarmShare ?? 0) * 100);
  return `${share}% of its stars come from accounts that star repositories in bulk`;
}
