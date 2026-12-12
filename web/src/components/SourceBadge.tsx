import { Clock, Radio, Rewind, TriangleAlert, WifiOff } from "lucide-react";
import { useStatus } from "../api/queries";
import type { Status } from "../api/types";
import { formatDate, formatTime } from "../lib/format";
import { useLive } from "../live/LiveProvider";

/** Where the data comes from and the GitHub time reached (FR-011). It only shows: nothing here is a control. */
export function SourceBadge() {
  const { data: status } = useStatus();
  const { connection } = useLive();

  return (
    <div className="source-badge" role="status" aria-label="Data source">
      {connection === "lost" && (
        <span className="badge-chip">
          <WifiOff size={14} aria-hidden /> Reconnecting
        </span>
      )}
      {status?.delayed && (
        <span className="badge-chip badge-warning">
          <TriangleAlert size={14} aria-hidden /> GH Archive file delayed
        </span>
      )}
      {status && <Source status={status} />}
    </div>
  );
}

function Source({ status }: { status: Status }) {
  if (!status.available) {
    return (
      <span className="badge-source">
        <Clock size={16} aria-hidden />
        <span className="badge-label">Waiting for the pipeline</span>
      </span>
    );
  }
  const live = status.source === "live";
  return (
    <span className="badge-source">
      {live ? <Radio size={16} aria-hidden /> : <Rewind size={16} aria-hidden />}
      <span>
        <span className="badge-label">{status.label}</span>
        <span className="badge-detail">{live ? <LiveTimes status={status} /> : <ReplayDay status={status} />}</span>
      </span>
    </span>
  );
}

function ReplayDay({ status }: { status: Status }) {
  return status.githubTime && <>GitHub activity of {formatDate(status.githubTime)}</>;
}

function LiveTimes({ status }: { status: Status }) {
  const times = [];
  if (status.githubTime) times.push(`Last updated: GitHub time ${formatTime(status.githubTime)}`);
  if (status.nextFileExpectedAt) times.push(`next file expected ~${formatTime(status.nextFileExpectedAt)}`);
  return <>{times.join(" · ")}</>;
}
