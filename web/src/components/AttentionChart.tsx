import { Area, AreaChart, CartesianGrid, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Alert, Baseline, RepoWindow } from "../api/types";
import { baseAxis, cursorLine, fromZero, grid, valueAxis } from "../lib/chartStyle";
import { formatDate, formatDecimal, formatNumber, formatShortDate, formatTime } from "../lib/format";
import { type HistoryPoint, hourTicks, withQuietWindows } from "../lib/series";
import { ChartFigure, ChartTooltip } from "./ChartFigure";

interface Props {
  history: RepoWindow[];
  alerts: Alert[];
  baseline: Baseline | null;
  latestWindow?: string;
}

/** A repo's attention per 5 minutes, against its usual level, with its alerts shaded. */
export function AttentionChart({ history, alerts, baseline, latestWindow }: Props) {
  const points = withQuietWindows(history, latestWindow);
  const first = points[0]!.time;
  const last = points.at(-1)!.time;
  const usual = baseline?.meanAttention;
  const highest = Math.max(...points.map((point) => point.attention), Math.ceil(usual ?? 0), 2);

  return (
    <ChartFigure
      title="Attention over time"
      note={
        <>
          Stars + 2 × forks per 5 minutes, {formatShortDate(first)}, in UTC.
          {alerts.length > 0 && (
            <>
              {" "}
              <span className="swatch swatch-alert" /> An alert was open
            </>
          )}
        </>
      }
      table={{
        columns: ["Window (UTC)", "Attention", "Stars", "Forks"],
        rows: history.map((row) => [
          `${formatShortDate(row.windowStart)} ${formatTime(row.windowStart)}`,
          formatNumber(row.attention ?? 0),
          formatNumber(row.stars ?? 0),
          formatNumber(row.forks ?? 0),
        ]),
      }}
    >
      <ResponsiveContainer width="100%" height={260}>
        <AreaChart data={points} margin={{ top: 16, right: usual === undefined ? 12 : 76, bottom: 0, left: 0 }}>
          <CartesianGrid {...grid} vertical={false} />
          <XAxis
            {...baseAxis}
            dataKey="time"
            type="number"
            domain={["dataMin", "dataMax"]}
            ticks={hourTicks(first, last)}
            tickFormatter={formatTime}
          />
          <YAxis {...valueAxis} {...fromZero(highest)} width={44} tickFormatter={formatNumber} />
          {alerts.map((alert) => (
            <ReferenceArea
              key={alert._id}
              x1={Math.max(Date.parse(alert.start), first)}
              x2={Math.min(alert.end ? Date.parse(alert.end) : last, last)}
              fill="var(--scarlet)"
              fillOpacity={0.18}
              ifOverflow="hidden"
            />
          ))}
          <Tooltip
            cursor={cursorLine}
            isAnimationActive={false}
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as HistoryPoint | undefined;
              return active && point ? <PointTooltip point={point} usual={usual} /> : null;
            }}
          />
          <Area
            dataKey="attention"
            type="linear"
            stroke="var(--cobalt-ink)"
            strokeWidth={2}
            strokeLinejoin="round"
            fill="var(--cobalt-ink)"
            fillOpacity={0.1}
            activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }}
            isAnimationActive={false}
          />
          {usual !== undefined && (
            <ReferenceLine
              y={usual}
              stroke="var(--ink-2)"
              strokeWidth={1.5}
              strokeDasharray="6 4"
              label={{ value: `usual ${formatDecimal(usual)}`, position: "right", fill: "var(--ink-2)", fontSize: 12 }}
            />
          )}
        </AreaChart>
      </ResponsiveContainer>
    </ChartFigure>
  );
}

function PointTooltip({ point, usual }: { point: HistoryPoint; usual?: number }) {
  const rows = [
    { name: "attention", value: formatNumber(point.attention), color: "var(--cobalt-ink)" },
    { name: "stars", value: formatNumber(point.stars) },
    { name: "forks", value: formatNumber(point.forks) },
  ];
  if (usual !== undefined) rows.push({ name: "usual attention", value: formatDecimal(usual) });
  return <ChartTooltip title={`${formatDate(point.time)}, ${formatTime(point.time)} UTC`} rows={rows} />;
}
