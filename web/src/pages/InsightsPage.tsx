import { useSearchParams } from "react-router";
import { useInsightDays, useInsights, useTimeline } from "../api/queries";
import type { CategoryCount, DayInsights, TrendingLead } from "../api/types";
import { BarList } from "../components/BarList";
import { ChartFigure } from "../components/ChartFigure";
import { DurationsChart } from "../components/DurationsChart";
import { EventMixChart } from "../components/EventMixChart";
import { PageHeader } from "../components/PageHeader";
import { PeakHoursMap } from "../components/PeakHoursMap";
import { QueryView, Skeleton, WaitingForData } from "../components/QueryView";
import { RepoLink } from "../components/RepoLink";
import { CATEGORY_NAMES, formatDate, formatNumber, formatShortDate, formatTime } from "../lib/format";

/** US7: the day's four insights from the Spark SQL batch job. */
export function InsightsPage() {
  const [params, setParams] = useSearchParams();
  const days = useInsightDays().data?.items ?? [];
  const day = params.get("day") ?? undefined;
  const insights = useInsights(day);
  const timeline = useTimeline().data?.items ?? [];

  return (
    <>
      <PageHeader title="Insights" line="batch">
        What one whole day of GitHub looks like, worked out by Spark SQL once the day is over
        {insights.data?.day && days.length < 2 && `: ${formatDate(insights.data.day)}`}. The first chart comes straight
        from the stream, so it is there while the day is still running.
      </PageHeader>
      <EventMixChart timeline={timeline} />
      {days.length > 1 && (
        <form className="filters" onSubmit={(event) => event.preventDefault()}>
          <label className="select">
            <span>Day</span>
            <select
              value={insights.data?.day ?? ""}
              onChange={(event) => setParams({ day: event.target.value }, { replace: true })}
            >
              {days.map((option) => (
                <option key={option} value={option}>
                  {formatDate(option)}
                </option>
              ))}
            </select>
          </label>
        </form>
      )}
      <QueryView query={insights} loading={<Skeleton height={720} />}>
        {(data) => (
          <div className={insights.isPlaceholderData ? "refreshing" : undefined}>
            <Charts insights={data} />
          </div>
        )}
      </QueryView>
    </>
  );
}

function Charts({ insights }: { insights: DayInsights }) {
  const { peak_hours, trend_duration, top_categories, trending_lead } = insights;
  if (!peak_hours && !trend_duration && !top_categories && !trending_lead) {
    return (
      <WaitingForData>The insights are computed by a batch job, after the day's data is in. There are none yet.</WaitingForData>
    );
  }
  return (
    <div className="insights-layout">
      {peak_hours && peak_hours.rows.length > 0 && (
        <div className="wide">
          <PeakHoursMap rows={peak_hours.rows} />
        </div>
      )}
      {trend_duration && <DurationsChart rows={trend_duration.rows} />}
      {top_categories && <Categories rows={top_categories.rows} />}
      {trending_lead && (
        <div className="wide">
          <Trending rows={trending_lead.rows} />
        </div>
      )}
    </div>
  );
}

function Categories({ rows }: { rows: CategoryCount[] }) {
  const alerts = rows.reduce((sum, row) => sum + row.alerts, 0);
  const unexplained = rows.find((row) => row.category === "unexplained")?.alerts ?? 0;
  // What the categories say comes first; the alerts without one go last, in grey.
  const ranked = [...rows].sort(
    (a, b) => Number(a.category === "unexplained") - Number(b.category === "unexplained") || b.alerts - a.alerts,
  );
  return (
    <ChartFigure
      title="What kind of project trends"
      note={`${formatNumber(alerts - unexplained)} of ${formatNumber(alerts)} alerts have a category. The others had no README or description to judge, or are still waiting.`}
    >
      <BarList
        format={formatNumber}
        rows={ranked.map((row) => ({
          key: row.category,
          name: CATEGORY_NAMES[row.category] ?? row.category,
          value: row.alerts,
          muted: row.category === "unexplained",
        }))}
      />
    </ChartFigure>
  );
}

/** GitHub's own Trending page against our alerts (SC-005). */
function Trending({ rows }: { rows: TrendingLead[] }) {
  const alerted = rows.filter((row) => row.alertStart !== undefined);
  const earlier = alerted.filter((row) => (row.hoursEarlier ?? 0) > 0);
  const at = (time: string) => `${formatShortDate(time)} ${formatTime(time)}`;

  return (
    <ChartFigure
      title="GitHub Trending against our alerts"
      note={
        <>
          {alerted.length} of the {rows.length} repositories on GitHub's Trending page also set off an alert,{" "}
          {earlier.length || "none"} of them before they were on that page. Trending rewards stars spread over a day; an alert needs a burst within 5
          minutes. The bars show each repository's highest attention in 5 minutes.{" "}
          <span className="swatch swatch-series" /> Alerted <span className="swatch swatch-muted" /> Not alerted
        </>
      }
      table={{
        columns: ["Repository", "First on Trending (UTC)", "Our first alert (UTC)", "Hours earlier", "Highest attention"],
        rows: rows.map((row) => [
          <RepoLink key={row.repo} repo={row.repo} />,
          `${row.alreadyTrending ? "before the day, seen " : ""}${at(row.firstTrendingAt)}`,
          row.alertStart ? at(row.alertStart) : "–",
          row.hoursEarlier === undefined ? "–" : row.hoursEarlier.toFixed(1),
          formatNumber(row.peakAttention),
        ]),
      }}
    >
      <div className="bar-columns">
        <BarList
          format={formatNumber}
          rows={[...rows]
            .sort((a, b) => b.peakAttention - a.peakAttention || a.repo.localeCompare(b.repo))
            .map((row) => ({
              key: row.repo,
              name: <RepoLink repo={row.repo} />,
              value: row.peakAttention,
              muted: row.alertStart === undefined,
            }))}
        />
      </div>
    </ChartFigure>
  );
}
