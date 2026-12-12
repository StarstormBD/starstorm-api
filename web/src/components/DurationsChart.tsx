import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TrendDuration } from "../api/types";
import { baseAxis, fromZero, grid, valueAxis } from "../lib/chartStyle";
import { formatDuration, formatNumber, formatTime } from "../lib/format";
import { durationGroups, median } from "../lib/insights";
import { ChartFigure, ChartTooltip } from "./ChartFigure";
import { RepoLink } from "./RepoLink";

/** How long a trend lasts: from an alert's first spiking window to its last. */
export function DurationsChart({ rows }: { rows: TrendDuration[] }) {
  if (rows.length === 0) {
    return (
      <ChartFigure title="How long a trend lasts">
        <p className="muted">No alert has closed on this day.</p>
      </ChartFigure>
    );
  }
  const groups = durationGroups(rows);
  const longest = [...rows].sort((a, b) => b.durationMinutes - a.durationMinutes);
  const half = formatDuration(median(rows.map((row) => row.durationMinutes)));

  return (
    <ChartFigure
      title="How long a trend lasts"
      note={`Half of the ${formatNumber(rows.length)} closed alerts lasted ${half} or less. The longest lasted ${formatDuration(longest[0]!.durationMinutes)}.`}
      table={{
        columns: ["Repository", "Started (UTC)", "Lasted"],
        rows: longest.map((row) => [
          <RepoLink key={row.alertId} repo={row.repo} />,
          formatTime(row.start),
          formatDuration(row.durationMinutes),
        ]),
      }}
    >
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={groups} margin={{ top: 20, right: 4, bottom: 16, left: 0 }}>
          <CartesianGrid {...grid} vertical={false} />
          <XAxis
            {...baseAxis}
            dataKey="label"
            interval={0}
            label={{ value: "Minutes", position: "insideBottom", offset: -10, fill: "var(--ink-2)", fontSize: 12 }}
          />
          <YAxis {...valueAxis} {...fromZero(Math.max(...groups.map((group) => group.trends)))} width={40} />
          <Tooltip
            cursor={{ fill: "var(--sunken)" }}
            isAnimationActive={false}
            content={({ active, payload }) => {
              const group = payload?.[0]?.payload as (typeof groups)[number] | undefined;
              if (!active || !group) return null;
              const share = Math.round((group.trends / rows.length) * 100);
              return (
                <ChartTooltip
                  title={`${group.label} minutes`}
                  rows={[
                    { name: "alerts", value: formatNumber(group.trends), color: "var(--series-1)" },
                    { name: "of all", value: `${share}%` },
                  ]}
                />
              );
            }}
          />
          <Bar dataKey="trends" fill="var(--series-1)" maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false}>
            <LabelList dataKey="trends" position="top" fill="var(--ink)" fontSize={12} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartFigure>
  );
}
