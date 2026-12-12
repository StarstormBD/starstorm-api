import { NavLink, Outlet, useLocation } from "react-router";
import { ErrorBoundary } from "./ErrorBoundary";
import { SourceBadge } from "./SourceBadge";
import { ThemeToggle } from "./ThemeToggle";

// The sixth page, Repo detail, opens from any repo name.
const PAGES = [
  { to: "/", name: "Rising now" },
  { to: "/alerts", name: "Alerts" },
  { to: "/insights", name: "Insights" },
  { to: "/accuracy", name: "Accuracy" },
  { to: "/search", name: "Search" },
];

/** What every page shares: the navigation and the source badge. */
export function Shell() {
  const { pathname } = useLocation();
  return (
    <>
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <header className="top-bar">
        <div className="top-bar-inner">
          <NavLink to="/" className="brand">
            <img src="/favicon.svg" alt="" width="28" height="28" />
            StarStorm
          </NavLink>
          <nav aria-label="Pages">
            {PAGES.map((page) => (
              <NavLink key={page.to} to={page.to} end={page.to === "/"}>
                {page.name}
              </NavLink>
            ))}
          </nav>
          <SourceBadge />
          <ThemeToggle />
        </div>
      </header>
      <main id="content" tabIndex={-1}>
        <ErrorBoundary key={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
    </>
  );
}
