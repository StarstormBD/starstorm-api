import { ShieldAlert, TriangleAlert } from "lucide-react";
import type { CSSProperties } from "react";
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

/** Service alerts: one row per spike episode, the newest and the active ones first. */
export function AlertsTable({ alerts, showRepo = true, shownReason }: Props) {
  const { justChanged } = useLive();
  return (
    <ul className="alert-list">
      {alerts.map((alert) => (
        <AlertRow
          key={alert._id}
          alert={alert}
          showRepo={showRepo}
          showReason={alert.reason !== shownReason}
          changed={justChanged.has(alert._id)}
        />
      ))}
    </ul>
  );
}

function AlertRow({ alert, showRepo, showReason, changed }: { alert: Alert; showRepo: boolean; showReason: boolean; changed: boolean }) {
  const active = alert.status === "active";
  const multiple =
    alert.rule !== "fixed" && alert.baseline && alert.peakScore !== undefined ? alert.peakScore / alert.baseline : undefined;

  return (
    <li className={changed ? "alert-row just-changed" : "alert-row"}>
      <span className="alert-icon">
        {alert.suspicious ? (
          <ShieldAlert size={24} color="var(--amber)" aria-label="Suspicious" />
        ) : (
          <TriangleAlert size={24} color={active ? "var(--scarlet)" : "var(--ink-3)"} aria-hidden />
        )}
      </span>
      <div>
        <div className="alert-head">
          {showRepo ? <RepoLink repo={alert.repo} /> : <strong>{formatTime(alert.start)} UTC</strong>}
          {active && <span className="chip chip-active">Active</span>}
          {alert.suspicious && (
            <span className="chip chip-warning" title={farmShare(alert)}>
              Suspicious stars
              <span className="farm-bar" aria-hidden>
                <span style={{ "--share": alert.starFarmShare ?? 0 } as CSSProperties} />
              </span>
            </span>
          )}
          <span className={alert.category ? "chip" : "chip chip-muted"}>
            {CATEGORY_NAMES[alert.category ?? "unexplained"]}
          </span>
        </div>
        <p className="alert-sub">
          {active ? "Spiking since" : "Spiked"} <time dateTime={alert.start}>{formatTime(alert.start)}</time> UTC,{" "}
          {formatShortDate(alert.start)}
          {alert.durationMinutes !== undefined &&
            ` · ${active ? "for" : "lasted"} ${formatDuration(alert.durationMinutes)}${active ? " so far" : ""}`}
          {alert.suspicious && ` · ${farmShare(alert)}`}
        </p>
        {alert.reason && showReason && <p className="alert-reason">{alert.reason}</p>}
      </div>
      <div className="alert-figures">
        <span>
          <span className="figure-label">Latest</span>
          <span className="figure-value">{alert.latestScore !== undefined ? formatNumber(alert.latestScore) : "–"}</span>
        </span>
        <span>
          <span className="figure-label">Peak</span>
          <span className="figure-value">{alert.peakScore !== undefined ? formatNumber(alert.peakScore) : "–"}</span>
        </span>
        <span>
          <span className="figure-label">Usual</span>
          <span className="figure-value">
            <Usual alert={alert} />
          </span>
        </span>
        <span>
          <span className="figure-label">Peak vs usual</span>
          {multiple !== undefined ? (
            <span className="figure-value multiple">{multiple >= 100 ? formatNumber(multiple) : formatDecimal(multiple)}×</span>
          ) : (
            <span className="figure-value muted">–</span>
          )}
        </span>
      </div>
    </li>
  );
}

/** The repo's baseline (its mean attention per 5 minutes), or why there is none to compare with. */
function Usual({ alert }: { alert: Alert }) {
  if (alert.rule === "fixed") return <small>fixed rule</small>;
  if (alert.baseline === undefined) return <small>no baseline</small>;
  return <>{formatDecimal(alert.baseline)}</>;
}

function farmShare(alert: Alert): string {
  const share = Math.round((alert.starFarmShare ?? 0) * 100);
  return `${share}% of its stars come from accounts that star repositories in bulk`;
}
