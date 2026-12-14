import { ExternalLink, FileQuestion, SearchX } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { Link, useParams } from "react-router";
import { ApiError } from "../api/client";
import { useRepo, useTop } from "../api/queries";
import type { Repo } from "../api/types";
import { AlertsTable } from "../components/AlertsTable";
import { AttentionChart } from "../components/AttentionChart";
import { PageHeader } from "../components/PageHeader";
import { Notice, QueryView, Skeleton } from "../components/QueryView";
import { Readme } from "../components/Readme";
import { Roundel } from "../components/Roundel";
import { SimilarRepos } from "../components/SimilarRepos";
import { CATEGORY_NAMES, formatDecimal, formatNumber } from "../lib/format";
import type { LineId } from "../lib/lines";

/** US3: what a repo is, why it is trending, and how its attention went. */
export function RepoPage() {
  const { owner = "", name = "" } = useParams();
  const repo = `${owner}/${name}`;
  const query = useRepo(repo);

  if (query.error instanceof ApiError && query.error.code === "repo_not_found") {
    return (
      <>
        <PageHeader title={repo} line="cobalt" />
        <Notice icon={<SearchX aria-hidden />} title="StarStorm hasn't seen this repository">
          It got no star or fork in the data so far. <Link to="/search">Search for another one</Link>
        </Notice>
      </>
    );
  }
  return (
    <QueryView
      query={query}
      loading={
        <>
          <PageHeader title={repo} />
          <Skeleton height={640} />
        </>
      }
    >
      {(data) => <RepoDetail repo={data} />}
    </QueryView>
  );
}

function RepoDetail({ repo }: { repo: Repo }) {
  const latestWindow = useTop().data?.window?.windowStart;
  const onGitHub = repo.enrichStatus !== "not_found";
  const explained = repo.alerts.find((alert) => alert.reason);

  const [owner, name] = repo._id.split("/");
  const served: { line: string; label: string }[] = [];
  if (repo.totalStars !== undefined) served.push({ line: "cobalt", label: "Window line: stars and forks counted" });
  if (repo.alerts.length > 0) served.push({ line: "scarlet", label: `Alert line: ${repo.alerts.length} alerts` });
  if (repo.searchable) served.push({ line: "green", label: "Enrich line: embedded, searchable" });
  if (repo.baseline) served.push({ line: "batch", label: "Batch line: has a baseline" });
  useEffect(() => {
    document.title = `${repo._id} · StarStorm`;
  }, [repo._id]);

  return (
    <div className="repo-detail" style={{ display: "grid", gap: "1.5rem" }}>
      <header className="station-sign">
        <h1>
          <Roundel line={(served[0]?.line ?? "trunk") as LineId} size={44} />
          <span>
            <span className="owner">{owner}/</span>
            {name}
          </span>
        </h1>
        {repo.description && <p>{repo.description}</p>}
        <div className="sign-links">
          {onGitHub ? (
            <a href={`https://github.com/${repo._id}`} target="_blank" rel="noreferrer">
              Open on GitHub <ExternalLink size={14} aria-hidden />
            </a>
          ) : (
            <span className="chip">
              <FileQuestion size={13} aria-hidden /> No longer on GitHub
            </span>
          )}
          {repo.topics?.map((topic) => (
            <span key={topic} className="chip">
              {topic}
            </span>
          ))}
        </div>
        <div className="sign-lines" role="img" aria-label={`Served by: ${served.map((item) => item.label).join("; ") || "no line yet"}`}>
          {served.map((item) => (
            <span key={item.line} className={`c-${item.line}`} title={item.label} />
          ))}
        </div>
      </header>

      {explained && (
        <section className="board why">
          <h2>
            Why it's trending
            {explained.category && <span className="chip">{CATEGORY_NAMES[explained.category]}</span>}
          </h2>
          <p>{explained.reason}</p>
          <small>Written by an AI model from the README or the description.</small>
        </section>
      )}

      <Facts repo={repo} />

      {repo.history.length > 0 ? (
        <AttentionChart
          history={repo.history}
          alerts={repo.alerts}
          baseline={repo.baseline}
          latestWindow={latestWindow}
        />
      ) : (
        <p className="notice">No stars or forks yet, so there is no attention to draw.</p>
      )}

      {repo.alerts.length > 0 && (
        <section className="board c-scarlet">
          <h2 className="board-title" style={{ marginBottom: "0.5rem" }}>
            <span className="bullet" /> {repo.alerts.length === 1 ? "1 alert" : `${repo.alerts.length} alerts`}
          </h2>
          <AlertsTable alerts={repo.alerts} showRepo={false} shownReason={explained?.reason} />
        </section>
      )}

      <div className="readme-and-similar">
        <section className="panel">
          <h2>README</h2>
          {repo.readme ? <Readme repo={repo._id} text={repo.readme} /> : <p className="muted">{whyNoReadme(repo)}</p>}
        </section>
        <SimilarRepos repo={repo} />
      </div>
    </div>
  );
}

function Facts({ repo }: { repo: Repo }) {
  const facts: [string, ReactNode, string?][] = [];
  if (repo.totalStars !== undefined) facts.push(["New stars", formatNumber(repo.totalStars)]);
  if (repo.totalForks !== undefined) facts.push(["New forks", formatNumber(repo.totalForks)]);
  if (repo.peakAttention !== undefined) {
    facts.push(["Highest attention", formatNumber(repo.peakAttention), "in 5 minutes"]);
  }
  const { meanAttention, stddevAttention, days } = repo.baseline ?? {};
  if (meanAttention !== undefined) {
    const spread = stddevAttention === undefined ? "" : `, give or take ${formatDecimal(stddevAttention)}`;
    const period = days?.length ? ` over the ${days.length} days before` : "";
    facts.push(["Usual attention", formatDecimal(meanAttention), `per 5 minutes${period}${spread}`]);
  } else if (repo.totalStars !== undefined) {
    facts.push(["Usual attention", "No baseline", "no stars or forks in the days before"]);
  }
  if (facts.length === 0) return null;

  return (
    <dl className="facts board">
      {facts.map(([name, value, note]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>
            {value}
            {note && <small>{note}</small>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function whyNoReadme(repo: Repo): string {
  switch (repo.enrichStatus) {
    case "not_found":
      return "This repository no longer exists on GitHub. It was deleted, renamed or blocked, so its README is gone.";
    case "fetched":
      return "This repository has no README.";
    case "pending":
      return "The README hasn't been fetched yet.";
    default:
      return "The README hasn't been fetched. StarStorm reads it once a repository draws enough attention.";
  }
}
