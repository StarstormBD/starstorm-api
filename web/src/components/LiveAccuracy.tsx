import type { CSSProperties } from "react";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useTimeline } from "../api/queries";
import type { TimelinePoint } from "../api/types";
import { baseAxis, cursorLine, grid, valueAxis } from "../lib/chartStyle";
import { formatPercent, formatShortDate, formatTime } from "../lib/format";
import { hourTicks } from "../lib/series";
import { ChartTooltip } from "./ChartFigure";
import { Roundel } from "./Roundel";

const DAY_MS = 24 * 60 * 60_000;

/** The sketches, measured on the live stream: every Q1 window keeps the exact answer beside the estimate, so
 * the error is known per window, not only in the batch accuracy runs below. */
export function LiveAccuracy() {
  const timeline = useTimeline();
  const all = timeline.data?.items ?? [];
  const newest = all.at(-1);
  if (!newest) return null;
  const from = Date.parse(newest.windowStart) - DAY_MS;
  const windows = all.filter((point) => Date.parse(point.windowStart) > from);

  const errors = windows.filter((point) => point.hllError !== undefined);
  const overlaps = windows.filter((point) => point.top10Overlap !== undefined);
  if (errors.length === 0 && overlaps.length === 0) return null;

  const meanError = errors.reduce((sum, point) => sum + Math.abs(point.hllError!), 0) / (errors.length || 1);
  const worstError = Math.max(...errors.map((point) => Math.abs(point.hllError!)), 0);
  const meanOverlap = overlaps.reduce((sum, point) => sum + point.top10Overlap!, 0) / (overlaps.length || 1);
  const perfect = overlaps.filter((point) => point.top10Overlap === 10).length;

  return (
    <section className="board c-amber live-accuracy" data-tour="live-accuracy" aria-labelledby="live-accuracy">
      <div className="board-head">
        <h2 className="board-title" id="live-accuracy">
          <Roundel line="amber" size={22} /> Measured on the live stream
        </h2>
        <span className="board-meta">
          {windows.length} windows, {formatShortDate(windows[0]!.windowStart)} {formatTime(windows[0]!.windowStart)} to{" "}
          {formatTime(newest.windowStart)} UTC
        </span>
      </div>

      <div className="live-accuracy-grid">
        {errors.length > 0 && (
          <div>
            <h3 className="sub-title">HyperLogLog++: distinct users</h3>
            <div className="readout">
              <span>
                <span className="figure-label">Mean error</span>
                <span className="figure-value" style={{ color: "var(--amber-ink)" }}>
                  {formatPercent(meanError)}
                </span>
              </span>
              <span>
                <span className="figure-label">Worst window</span>
                <span className="figure-value">{formatPercent(worstError)}</span>
              </span>
              <span>
                <span className="figure-label">Within 2%</span>
                <span className="figure-value">
                  {errors.filter((point) => Math.abs(point.hllError!) <= 0.02).length} <small>of {errors.length} windows</small>
                </span>
              </span>
            </div>
            <ErrorChart windows={errors} />
            <p className="board-note">
              Each bar is one 5-minute window: how far the estimate was from the exact count of distinct users. Above the
              line the sketch said too many, below it too few. An exact count must keep every user id it has seen; the
              sketch stays the same size however many there are.
            </p>
          </div>
        )}

        {overlaps.length > 0 && (
          <div>
            <h3 className="sub-title">Count-Min Sketch: the top 10</h3>
            <div className="readout">
              <span>
                <span className="figure-label">Mean overlap</span>
                <span className="figure-value" style={{ color: "var(--amber-ink)" }}>
                  {meanOverlap.toFixed(1)} <small>of 10</small>
                </span>
              </span>
              <span>
                <span className="figure-label">All 10 right</span>
                <span className="figure-value">
                  {perfect} <small>of {overlaps.length} windows</small>
                </span>
              </span>
            </div>
            <div
              className="overlap-strip"
              role="img"
              aria-label={`Top-10 overlap per window: ${meanOverlap.toFixed(1)} of 10 on average, all 10 in ${perfect} of ${overlaps.length} windows.`}
              style={{ "--cells": overlaps.length } as CSSProperties}
            >
              {overlaps.map((point) => (
                <span
                  key={point.windowStart}
                  title={`${formatTime(point.windowStart)} UTC: ${point.top10Overlap} of 10${point.topRepo ? `, top: ${point.topRepo}` : ""}`}
                  style={
                    {
                      "--v": point.top10Overlap! / 10,
                      "--c": point.top10Overlap === 10 ? "var(--amber)" : "var(--scarlet)",
                    } as CSSProperties
                  }
                />
              ))}
            </div>
            <p className="board-note">
              Each bar is one window: how many of the sketch's 10 most-starred repos are in the exact top 10. A full amber
              bar means the sketch got all ten; red bars are the windows where it missed some, usually a tie at place 10.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

function ErrorChart({ windows }: { windows: TimelinePoint[] }) {
  const points = windows.map((point) => ({ time: Date.parse(point.windowStart), error: point.hllError!, point }));
  const first = points[0]!.time;
  const last = points.at(-1)!.time;
  const reach = Math.max(...points.map((point) => Math.abs(point.error)), 0.005);
  const step = reach > 0.04 ? 0.02 : reach > 0.02 ? 0.01 : 0.005;
  const edge = Math.ceil(reach / step) * step;
  const ticks = [];
  for (let at = -edge; at <= edge + 1e-9; at += step) ticks.push(Number(at.toFixed(4)));

  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap={0}>
        <CartesianGrid {...grid} vertical={false} />
        <XAxis
          {...baseAxis}
          dataKey="time"
          type="number"
          scale="time"
          domain={[first - 150_000, last + 150_000]}
          ticks={hourTicks(first, last)}
          tickFormatter={formatTime}
        />
        <YAxis {...valueAxis} domain={[-edge, edge]} ticks={ticks} width={52} tickFormatter={(value: number) => formatPercent(value)} />
        <ReferenceLine y={0} stroke="var(--hair-3)" />
        <Tooltip
          cursor={{ fill: "var(--hover)", ...cursorLine }}
          isAnimationActive={false}
          content={({ active, payload }) => {
            const row = payload?.[0]?.payload as (typeof points)[number] | undefined;
            if (!active || !row) return null;
            return (
              <ChartTooltip
                title={`${formatTime(row.point.windowStart)} UTC`}
                rows={[
                  { name: "Estimate", value: row.point.distinctUsersApprox?.toLocaleString() ?? "–" },
                  { name: "Exact", value: row.point.distinctUsersExact?.toLocaleString() ?? "–" },
                  { name: "Error", value: formatPercent(row.error) },
                ]}
              />
            );
          }}
        />
        <Bar dataKey="error" fill="var(--amber)" isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}
