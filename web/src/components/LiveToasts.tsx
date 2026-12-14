import { ShieldAlert, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { repoPath } from "../api/queries";
import type { Alert } from "../api/types";
import { formatNumber, formatTime } from "../lib/format";

const SHOWN_MS = 6_000;
const MOST = 2;
const FIRST_WINDOW_MS = 5 * 60_000;

/** A service announcement for every alert that opens while the app is open, on any page. Listens to the same
 * live stream as the rest of the app: LiveProvider passes each alert on as a window event. */
export function LiveToasts({ paused = false }: { paused?: boolean }) {
  const [toasts, setToasts] = useState<Alert[]>([]);

  useEffect(() => {
    const seen = new Set<string>();
    const onAlert = (event: Event) => {
      const alert = (event as CustomEvent<Alert>).detail;
      // Only an episode's opening: the change made by its first spiking window.
      const opening = alert.updatedAt && Date.parse(alert.updatedAt) - Date.parse(alert.start) <= FIRST_WINDOW_MS;
      if (alert.status !== "active" || !opening || seen.has(alert._id)) return;
      seen.add(alert._id);
      setToasts((shown) => [alert, ...shown].slice(0, MOST));
      setTimeout(() => setToasts((shown) => shown.filter((item) => item._id !== alert._id)), SHOWN_MS);
    };
    addEventListener("starstorm:alert", onAlert);
    return () => removeEventListener("starstorm:alert", onAlert);
  }, []);

  // During the tour the spotlight has the floor: alerts still reach the Alerts page, just not as pop-ups.
  if (paused) return null;
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((alert) => (
        <Link key={alert._id} to={repoPath(alert.repo)} className={alert.suspicious ? "toast suspicious" : "toast"}>
          {alert.suspicious ? (
            <ShieldAlert size={20} color="var(--amber)" aria-hidden />
          ) : (
            <TriangleAlert size={20} color="var(--scarlet)" aria-hidden />
          )}
          <span>
            <span className="toast-title">{alert.suspicious ? "Suspicious spike" : "Service alert"}</span>
            <span className="toast-repo">{alert.repo}</span>
            <small>
              Spiking since {formatTime(alert.start)} UTC
              {alert.peakScore !== undefined && ` · peak ${formatNumber(alert.peakScore)}`}
              {alert.baseline !== undefined && ` · usual ${alert.baseline.toFixed(1)}`}
            </small>
          </span>
        </Link>
      ))}
    </div>
  );
}
