import { CheckCircle2, Moon } from "lucide-react";
import type { CSSProperties } from "react";
import { useTop, useWindows } from "../api/queries";
import type { RepoScore, TopWindow } from "../api/types";
import { PageHeader } from "../components/PageHeader";
import { QueryView, Skeleton, WaitingForData } from "../components/QueryView";
import { RepoLink } from "../components/RepoLink";
import { UsersChart } from "../components/UsersChart";
import { formatDate, formatNumber, formatTime } from "../lib/format";

/** US1: the 10 repos gaining the most attention in the latest finished 5-minute window. */
export function RisingNowPage() {
  const top = useTop();
  const windows = useWindows();

  return (
    <>
      <PageHeader title="Rising now">
        The repositories gaining the most attention on GitHub in the latest 5 minutes. A star counts 1, a fork 2.
      </PageHeader>
      <div className="rising-layout">
        <section aria-label="Top 10 repositories">
          <QueryView query={top} loading={<Skeleton height={520} />}>
            {({ window }) =>
              window ? (
                <TopTen window={window} />
              ) : (
                <WaitingForData>
                  The pipeline hasn't finished its first 5-minute window yet. The top 10 appears here by itself.
                </WaitingForData>
              )
            }
          </QueryView>
        </section>
        <section aria-label="People active on GitHub">
          <QueryView query={windows} loading={<Skeleton height={380} />}>
            {({ items }) => items.length > 0 && <UsersChart windows={items} />}
          </QueryView>
        </section>
      </div>
    </>
  );
}

function TopTen({ window }: { window: TopWindow }) {
  const repos = window.top10Approx ?? [];
  const exact = window.top10Exact ?? [];
  const most = Math.max(...repos.map((repo) => repo.attention), 1);

  return (
    <div className="panel">
      <div className="window-facts">
        <h2>
          <time dateTime={window.windowStart}>
            {formatTime(window.windowStart)}
            {window.windowEnd && `–${formatTime(window.windowEnd)}`} UTC
          </time>
          <span>{formatDate(window.windowStart)}</span>
        </h2>
        <dl>
          {window.distinctUsersApprox !== undefined && (
            <div>
              <dt>people active</dt>
              <dd>{formatNumber(window.distinctUsersApprox)}</dd>
            </div>
          )}
          {window.totalEvents !== undefined && (
            <div>
              <dt>events</dt>
              <dd>{formatNumber(window.totalEvents)}</dd>
            </div>
          )}
        </dl>
      </div>

      {window.noActivity ? (
        <p className="no-activity">
          <Moon size={18} aria-hidden /> No activity: no repository got a star or a fork in this window.
        </p>
      ) : (
        <table className="top-ten">
          <thead>
            <tr>
              <th scope="col">
                <span className="visually-hidden">Rank</span>
              </th>
              <th scope="col">Repository</th>
              <th scope="col" className="attention">
                Attention
              </th>
            </tr>
          </thead>
          <tbody>
            {repos.map((repo, index) => (
              <tr key={repo.repo}>
                <td className="rank">{index + 1}</td>
                <td>
                  <RepoLink repo={repo.repo} />
                </td>
                <td className="attention">
                  <Bar share={repo.attention / most} />
                  {formatNumber(repo.attention)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {exact.length > 0 && <MatchesExact approx={repos} exact={exact} />}
    </div>
  );
}

/** A bar as long as its share of the longest one. The number goes after it. */
function Bar({ share }: { share: number }) {
  return <span className="bar" style={{ "--share": share } as CSSProperties} aria-hidden />;
}

/** How good the Count-Min Sketch's list is (SC-002: at least 9 of 10). */
function MatchesExact({ approx, exact }: { approx: RepoScore[]; exact: RepoScore[] }) {
  const listed = new Set(approx.map((repo) => repo.repo));
  const missed = exact.filter((repo) => !listed.has(repo.repo)).map((repo) => repo.repo);
  return (
    <p className="matches-exact">
      <CheckCircle2 size={16} aria-hidden />
      <span>
        Estimated with a Count-Min Sketch. Matches exact: {exact.length - missed.length}/{exact.length}
        {missed.length > 0 && `. The exact list also has ${missed.join(", ")}`}
      </span>
    </p>
  );
}
