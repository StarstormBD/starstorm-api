import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TimelinePoint } from "../api/types";
import { baseAxis, cursorLine, fromZero, grid, valueAxis } from "../lib/chartStyle";
import { formatNumber, formatPercent, formatShortDate, formatTime } from "../lib/format";
import { EVENT_NAMES } from "../lib/insights";
import { EVENT_COLORS, OTHER_EVENTS } from "../lib/lines";
import { hourTicks } from "../lib/series";
import { ChartFigure, ChartTooltip } from "./ChartFigure";

const DAY_MS = 24 * 60 * 60_000;
const TYPES = Object.keys(EVENT_COLORS);
const name = (type: string) => EVENT_NAMES[type] ?? (type === "Other" ? "Other events" : type);

/** What GitHub did across the last 24 hours, window by window: the event types stacked. From Q1's windows, so
 * it is there as soon as the stream runs, before the day's batch insights. */
export function EventMixChart({ timeline }: { timeline: TimelinePoint[] }) {
  const newest = timeline.at(-1);
  if (!newest) return null;
  const from = Date.parse(newest.windowStart) - DAY_MS;
  const windows = timeline.filter((point) => Date.parse(point.windowStart) > from && point.totalEvents);
  if (windows.length < 2) return null;

  const points = windows.map((window) => {
    const row: Record<string, number> = { time: Date.parse(window.windowStart) };
    let named = 0;
    for (const type of TYPES) {
      row[type] = window.eventsByType[type] ?? 0;
      named += row[type]!;
    }
    row.Other = Math.max((window.totalEvents ?? 0) - named, 0);
    return row;
  });
  const first = points[0]!.time!;
  const last = points.at(-1)!.time!;
  const highest = Math.max(...windows.map((window) => window.totalEvents ?? 0));
  const totals = [...TYPES, "Other"].map((type) => [type, points.reduce((sum, row) => sum + (row[type] ?? 0), 0)] as const);
  const all = totals.reduce((sum, [, value]) => sum + value, 0);
  const color = (type: string) => EVENT_COLORS[type] ?? OTHER_EVENTS;

  return (
    <div data-tour="event-mix">
      <ChartFigure
        title="What GitHub did, window by window"
        note={`Events per 5 minutes by type, ${formatShortDate(first)} ${formatTime(first)} to ${formatTime(last)} UTC, from the stream's own windows. Stars and forks are what StarStorm turns into attention.`}
        table={{
          columns: ["Event type", "Events", "Share"],
          rows: totals.map(([type, value]) => [name(type), formatNumber(value), formatPercent(value / (all || 1))]),
        }}
      >
        <ul className="mix-legend" style={{ marginTop: 0, marginBottom: "1rem" }}>
          {totals.map(([type, value]) => (
            <li key={type}>
              <span className="sw" style={{ background: color(type) }} />
              {name(type)}
              <span className="v">{formatPercent(value / (all || 1))}</span>
            </li>
          ))}
        </ul>
        <ResponsiveContainer width="100%" height={300}>
          <AreaChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid {...grid} vertical={false} />
            <XAxis
              {...baseAxis}
              dataKey="time"
              type="number"
              domain={["dataMin", "dataMax"]}
              ticks={hourTicks(first, last)}
              tickFormatter={formatTime}
            />
            <YAxis {...valueAxis} {...fromZero(highest)} width={56} tickFormatter={formatNumber} />
            <Tooltip
              cursor={cursorLine}
              isAnimationActive={false}
              content={({ active, payload }) => {
                const row = payload?.[0]?.payload as Record<string, number> | undefined;
                if (!active || !row) return null;
                return (
                  <ChartTooltip
                    title={`${formatTime(row.time!)} UTC`}
                    rows={[...TYPES, "Other"].map((type) => ({
                      name: name(type),
                      value: formatNumber(row[type] ?? 0),
                      color: color(type),
                    }))}
                  />
                );
              }}
            />
            {[...TYPES, "Other"].map((type) => (
              <Area
                key={type}
                type="linear"
                dataKey={type}
                stackId="mix"
                stroke="none"
                fill={color(type)}
                fillOpacity={1}
                isAnimationActive={false}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </ChartFigure>
    </div>
  );
}
