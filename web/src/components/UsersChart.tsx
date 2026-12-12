import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { WindowPoint } from "../api/types";
import { baseAxis, cursorLine, fromZero, grid, valueAxis } from "../lib/chartStyle";
import { formatDate, formatNumber, formatShortDate, formatTime } from "../lib/format";
import { hourTicks, lastDay, type TimedPoint, withGaps } from "../lib/series";
import { ChartFigure, ChartTooltip } from "./ChartFigure";

const number = (value?: number) => (value === undefined ? "–" : formatNumber(value));

/** Distinct active users per 5-minute window, over the last day of windows (F2). */
export function UsersChart({ windows: newest }: { windows: WindowPoint[] }) {
  const windows = lastDay(newest);
  const points = withGaps(windows);
  const first = points[0]!.time;
  const last = points.at(-1)!.time;
  const highest = Math.max(...points.map((point) => point.distinctUsersApprox ?? 0));

  return (
    <ChartFigure
      title="People active on GitHub"
      note={`Distinct users per 5 minutes, ${formatShortDate(first)} ${formatTime(first)} to ${formatTime(last)} UTC`}
      table={{
        columns: ["Window (UTC)", "Estimate", "Exact", "Events"],
        rows: windows.map((point) => [
          `${formatShortDate(point.windowStart)} ${formatTime(point.windowStart)}`,
          number(point.distinctUsersApprox),
          number(point.distinctUsersExact),
          number(point.totalEvents),
        ]),
      }}
    >
      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid {...grid} vertical={false} />
          <XAxis
            {...baseAxis}
            dataKey="time"
            type="number"
            domain={["dataMin", "dataMax"]}
            ticks={hourTicks(first, last)}
            tickFormatter={formatTime}
          />
          <YAxis {...valueAxis} {...fromZero(highest)} width={52} tickFormatter={formatNumber} />
          <Tooltip
            cursor={cursorLine}
            isAnimationActive={false}
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as TimedPoint | undefined;
              return active && point ? <PointTooltip point={point} /> : null;
            }}
          />
          <Line
            dataKey="distinctUsersApprox"
            type="linear"
            stroke="var(--series-1)"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            dot={points.length === 1}
            activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </ChartFigure>
  );
}

function PointTooltip({ point }: { point: TimedPoint }) {
  return (
    <ChartTooltip
      title={`${formatDate(point.time)}, ${formatTime(point.time)} UTC`}
      rows={[
        { name: "people, estimated", value: number(point.distinctUsersApprox), color: "var(--series-1)" },
        { name: "people, exact count", value: number(point.distinctUsersExact) },
        { name: "events", value: number(point.totalEvents) },
      ]}
    />
  );
}
