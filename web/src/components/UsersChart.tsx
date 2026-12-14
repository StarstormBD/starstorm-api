import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { WindowPoint } from "../api/types";
import { baseAxis, cursorLine, fromZero, grid, valueAxis } from "../lib/chartStyle";
import { formatDate, formatNumber, formatPercent, formatShortDate, formatTime } from "../lib/format";
import { hourTicks, lastDay, type TimedPoint, withGaps } from "../lib/series";
import { ChartFigure, ChartTooltip } from "./ChartFigure";

const number = (value?: number) => (value === undefined ? "–" : formatNumber(value));
const error = (point: Partial<WindowPoint>) =>
  point.distinctUsersApprox !== undefined && point.distinctUsersExact
    ? (point.distinctUsersApprox - point.distinctUsersExact) / point.distinctUsersExact
    : undefined;

/** Distinct active users per 5-minute window (F2): the HyperLogLog++ estimate on the exact count. */
export function UsersChart({ windows: newest }: { windows: WindowPoint[] }) {
  const windows = lastDay(newest);
  const points = withGaps(windows);
  const first = points[0]!.time;
  const last = points.at(-1)!.time;
  const highest = Math.max(...points.map((point) => Math.max(point.distinctUsersApprox ?? 0, point.distinctUsersExact ?? 0)));
  const errors = windows.map(error).filter((value): value is number => value !== undefined);
  const mean = errors.length ? errors.reduce((sum, value) => sum + Math.abs(value), 0) / errors.length : undefined;
  const latest = windows.at(-1);

  return (
    <div data-tour="people">
      <ChartFigure
        title="People active on GitHub"
        note={`Distinct users per 5 minutes, ${formatShortDate(first)} ${formatTime(first)} to ${formatTime(last)} UTC. The amber line is the HyperLogLog++ estimate; the thin white line through it is the exact count, kept beside it to measure the error.`}
        table={{
          columns: ["Window (UTC)", "Estimate", "Exact", "Error", "Events"],
          rows: windows.map((point) => {
            const value = error(point);
            return [
              `${formatShortDate(point.windowStart)} ${formatTime(point.windowStart)}`,
              number(point.distinctUsersApprox),
              number(point.distinctUsersExact),
              value === undefined ? "–" : formatPercent(value),
              number(point.totalEvents),
            ];
          }),
        }}
      >
        <div className="readout">
          <span>
            <span className="figure-label">Now, estimated</span>
            <span className="figure-value">{number(latest?.distinctUsersApprox)}</span>
          </span>
          <span>
            <span className="figure-label">Exact</span>
            <span className="figure-value">{number(latest?.distinctUsersExact)}</span>
          </span>
          {mean !== undefined && (
            <span>
              <span className="figure-label">Mean error, {errors.length} windows</span>
              <span className="figure-value" style={{ color: "var(--amber-ink)" }}>
                {formatPercent(mean)}
              </span>
            </span>
          )}
        </div>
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
              stroke="var(--amber)"
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
              dot={points.length === 1}
              activeDot={{ r: 5, stroke: "var(--surface)", strokeWidth: 2 }}
              isAnimationActive={false}
            />
            <Line
              dataKey="distinctUsersExact"
              type="linear"
              stroke="var(--trunk)"
              strokeOpacity={0.9}
              strokeWidth={1}
              dot={false}
              activeDot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </ChartFigure>
    </div>
  );
}

function PointTooltip({ point }: { point: TimedPoint }) {
  const value = error(point);
  return (
    <ChartTooltip
      title={`${formatDate(point.time)}, ${formatTime(point.time)} UTC`}
      rows={[
        { name: "people, HyperLogLog++", value: number(point.distinctUsersApprox), color: "var(--amber)" },
        { name: "people, exact count", value: number(point.distinctUsersExact), color: "var(--trunk)" },
        { name: "error", value: value === undefined ? "–" : formatPercent(value) },
        { name: "events", value: number(point.totalEvents) },
      ]}
    />
  );
}
