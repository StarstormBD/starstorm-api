import { Play, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { useHealth, usePipeline, useStatus } from "../api/queries";
import { formatDate, formatNumber, formatTime } from "../lib/format";
import { LINES, type LineId } from "../lib/lines";
import { CommandPalette } from "./CommandPalette";
import { ErrorBoundary } from "./ErrorBoundary";
import { LiveToasts } from "./LiveToasts";
import { BrandMark } from "./Roundel";
import { SourceBadge } from "./SourceBadge";
import { ThemeToggle } from "./ThemeToggle";
import { Tour } from "./Tour";

interface Station {
  to: string;
  name: string;
  sub: string;
  line: LineId;
}

// Repo detail is reached from any repo name; it is a station of whichever line brought you there.
const STATIONS: Station[] = [
  { to: "/", name: "Network", sub: "The whole pipeline, live", line: "trunk" },
  { to: "/rising", name: "Rising now", sub: "Q1 · top 10 every 5 min", line: "cobalt" },
  { to: "/alerts", name: "Alerts", sub: "Q2 · spikes over baseline", line: "scarlet" },
  { to: "/search", name: "Search", sub: "Map of meaning · LSH", line: "green" },
  { to: "/accuracy", name: "Accuracy", sub: "Every sketch vs exact", line: "amber" },
  { to: "/insights", name: "Insights", sub: "Spark SQL · the whole day", line: "batch" },
];

/** What every page shares: the line diagram that navigates, the source badge, search, the tour. */
export function Shell() {
  const { pathname } = useLocation();
  const [palette, setPalette] = useState(false);
  const [touring, setTouring] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLElement && event.target.closest("input, textarea, select");
      if ((event.key === "k" && (event.ctrlKey || event.metaKey)) || (event.key === "/" && !typing)) {
        event.preventDefault();
        setPalette(true);
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="shell">
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <Rail />
      <div className="main">
        <header className="topbar">
          <div className="topbar-status">
            <SourceBadge />
          </div>
          <button type="button" className="where-to" onClick={() => setPalette(true)} aria-haspopup="dialog">
            <Search size={18} aria-hidden />
            <span>Where to?</span>
            <kbd>Ctrl K</kbd>
          </button>
          <button
            type="button"
            className="icon-button tour-button"
            onClick={() => setTouring(true)}
            aria-label="Start the guided tour"
            title="Guided tour"
          >
            <Play size={18} aria-hidden />
          </button>
          <ThemeToggle />
        </header>
        <main id="content" tabIndex={-1} className="content">
          <ErrorBoundary key={pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
      {palette && <CommandPalette onClose={() => setPalette(false)} />}
      {touring && <Tour onClose={() => setTouring(false)} />}
      <LiveToasts paused={touring} />
    </div>
  );
}

function Rail() {
  const pipeline = usePipeline().data;
  const counts: Partial<Record<string, { value: number; hot?: boolean; label: string }>> = !pipeline ? {} : {
    "/alerts": {
      value: pipeline.alerts.active,
      hot: pipeline.alerts.active > 0,
      label: `${pipeline.alerts.active} active alerts`,
    },
    "/search": { value: pipeline.repos.embedded, label: `${pipeline.repos.embedded} searchable repos` },
    "/rising": { value: pipeline.windows, label: `${pipeline.windows} windows finished` },
  };

  return (
    <nav className="rail" aria-label="Pages">
      <NavLink to="/" className="brand" aria-label="StarStorm, the network">
        <BrandMark />
        <span>
          <span className="brand-name">StarStorm</span>
          <span className="brand-line">GitHub trend radar</span>
        </span>
      </NavLink>
      <ul className="stations">
        {STATIONS.map((station) => {
          const count = counts?.[station.to];
          return (
            <li key={station.to} className={`station c-${station.line}`}>
              <NavLink to={station.to} end={station.to === "/"} data-tour={`rail-${station.to}`}>
                <span className="station-dot" aria-hidden />
                <span className="station-name">
                  {station.name}
                  <small>{station.sub}</small>
                </span>
                {count && count.value > 0 && (
                  <span className={count.hot ? "station-count hot" : "station-count"} aria-label={count.label}>
                    {formatNumber(count.value)}
                  </span>
                )}
              </NavLink>
            </li>
          );
        })}
      </ul>
      <RailFoot />
    </nav>
  );
}

/** Service status and GitHub's clock: the time the replay has reached, like a station clock. */
function RailFoot() {
  const health = useHealth();
  const status = useStatus().data;

  let tone = "";
  let title = "Good service";
  let detail = "All lines running";
  if (health.isError) {
    [tone, title, detail] = ["down", "Suspended", "The API or MongoDB isn't answering"];
  } else if (health.data && !health.data.status) {
    [tone, title, detail] = ["warn", "Not started", "Waiting for the producer's first hour"];
  } else if (health.data && !health.data.search) {
    [tone, title, detail] = ["warn", "Part closed", "Search waits for the enricher"];
  } else if (status?.delayed) {
    [tone, title, detail] = ["warn", "Delayed", "GH Archive's next hour is late"];
  }

  return (
    <div className="rail-foot">
      <div className="service" role="status">
        <span className={`service-dot ${tone}`} aria-hidden />
        <span className="service-title">{title}</span>
        <span className="service-detail">{detail}</span>
      </div>
      {status?.githubTime && (
        <div>
          <div className="clock">{formatTime(status.githubTime)}</div>
          <div className="clock-label">GitHub time · {formatDate(status.githubTime)}</div>
        </div>
      )}
      <div className="served" aria-hidden>
        {(["trunk", "cobalt", "scarlet", "green", "amber"] as const).map((line) => (
          <span key={line} className={`bullet c-${line}`} title={LINES[line].name} />
        ))}
      </div>
    </div>
  );
}
