import { CartesianGrid, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";
import type { EvalRun } from "../api/types";
import { baseAxis, cursorLine, fromZero, grid, valueAxis } from "../lib/chartStyle";
import { formatBytes, formatDecimal, formatMs, formatPercent } from "../lib/format";
import { memoryTicks, type Series, type Structure } from "../lib/structures";
import { ChartTooltip } from "./ChartFigure";

// The sketches' amber first, then the trunk's white in steps: the Accuracy page uses no other line's ink.
const COLORS = [
  "var(--amber)",
  "var(--trunk)",
  "color-mix(in srgb, var(--amber) 55%, var(--ground))",
  "color-mix(in srgb, var(--trunk) 50%, var(--ground))",
  "color-mix(in srgb, var(--amber) 30%, var(--ground))",
];

interface Point {
  memory: number;
  error: number;
  setting: string;
  run: EvalRun;
}

/** Error against memory, one point per setting. The exact answer's memory is a line across it. */
export function AccuracyChart({ structure, series }: { structure: Structure; series: Series[] }) {
  const lines = series.map((line) => ({
    name: line.name,
    exact: line.runs[0]?.exact?.memoryBytes,
    points: line.runs.flatMap((run): Point[] => {
      const memory = run.approx?.memoryBytes;
      if (memory === undefined || run.error === undefined) return [];
      return [{ memory, error: run.error, setting: structure.setting(run.params), run }];
    }),
  }));
  const sizes = lines.flatMap((line) => [...line.points.map((point) => point.memory), line.exact ?? []].flat());
  const domain: [number, number] = [Math.min(...sizes) / 1.8, Math.max(...sizes) * 1.8];
  const errors = lines.flatMap((line) => line.points.map((point) => point.error));
  // A share or a count out of 10 has a natural end; an error doesn't.
  const best = Math.max(...errors) > 1 ? 10 : 1;
  const highest = structure.better === "high" ? best : Math.max(...errors, structure.target?.error ?? 0);
  // The lines' own labels go where the points aren't: good values are at the top of one kind of chart and
  // at the bottom of the other.
  const atTop = structure.better === "low";

  return (
    <>
      {lines.length > 1 && (
        <p className="legend">
          {lines.map((line, index) => (
            <span key={line.name}>
              <span className="line-key" style={{ background: COLORS[index] }} /> {line.name}
            </span>
          ))}
        </p>
      )}
      <ResponsiveContainer width="100%" height={280}>
        <ScatterChart margin={{ top: 24, right: 24, bottom: 16, left: 8 }}>
          <CartesianGrid {...grid} vertical={false} />
          <XAxis
            {...baseAxis}
            dataKey="memory"
            type="number"
            scale="log"
            domain={domain}
            allowDataOverflow
            ticks={memoryTicks(...domain)}
            tickFormatter={formatBytes}
            label={{ value: "Memory (logarithmic)", position: "insideBottom", offset: -10, fill: "var(--ink-2)", fontSize: 12 }}
          />
          <YAxis
            {...valueAxis}
            dataKey="error"
            type="number"
            width={44}
            {...fromZero(highest)}
            tickFormatter={highest > 1 ? formatDecimal : formatPercent}
          />
          {structure.target && (
            <ReferenceLine
              y={structure.target.error}
              stroke="var(--ink-2)"
              strokeWidth={1.5}
              strokeDasharray="6 4"
              label={{
                value: `target: ${structure.format(structure.target.error)}`,
                position: atTop ? "insideBottomLeft" : "insideTopLeft",
                fill: "var(--ink-2)",
                fontSize: 12,
              }}
            />
          )}
          {lines.map(
            (line, index) =>
              line.exact !== undefined && (
                <ReferenceLine
                  key={line.name}
                  x={line.exact}
                  stroke="var(--ink-2)"
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                  label={
                    index === 0
                      ? {
                          value: `exact: ${formatBytes(line.exact)}`,
                          position: atTop ? "top" : "insideBottomRight",
                          fill: "var(--ink-2)",
                          fontSize: 12,
                        }
                      : undefined
                  }
                />
              ),
          )}
          <Tooltip
            cursor={cursorLine}
            isAnimationActive={false}
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as Point | undefined;
              return active && point ? <RunTooltip point={point} structure={structure} /> : null;
            }}
          />
          {lines.map((line, index) => (
            <Scatter
              key={line.name}
              name={line.name}
              data={line.points}
              fill={COLORS[index]}
              line={{ stroke: COLORS[index], strokeWidth: 2 }}
              shape={(dot: { cx?: number; cy?: number; payload?: Point }) => (
                <g>
                  <circle cx={dot.cx} cy={dot.cy} r={14} fill="transparent" />
                  <circle cx={dot.cx} cy={dot.cy} r={5} fill={COLORS[index]} stroke="var(--surface)" strokeWidth={2} />
                  {dot.payload && (
                    <text x={(dot.cx ?? 0) + 9} y={(dot.cy ?? 0) - 9} fill="var(--ink)" fontSize={12}>
                      {structure.label(dot.payload.run.params)}
                    </text>
                  )}
                </g>
              )}
              isAnimationActive={false}
            />
          ))}
        </ScatterChart>
      </ResponsiveContainer>
    </>
  );
}

function RunTooltip({ point: { setting, run }, structure }: { point: Point; structure: Structure }) {
  return (
    <ChartTooltip
      title={setting}
      rows={[
        { name: structure.measure.toLowerCase(), value: structure.format(run.error ?? 0) },
        { name: "memory", value: formatBytes(run.approx?.memoryBytes ?? 0) },
        ...(run.approx?.timeMs === undefined ? [] : [{ name: "time", value: formatMs(run.approx.timeMs) }]),
      ]}
    />
  );
}
