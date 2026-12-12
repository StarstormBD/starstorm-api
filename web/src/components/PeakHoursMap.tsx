import { type CSSProperties, useState } from "react";
import type { PeakHour } from "../api/types";
import { formatDecimal, formatNumber } from "../lib/format";
import { type EventHours, eventHours } from "../lib/insights";
import { ChartFigure, ChartTooltip } from "./ChartFigure";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const clock = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
const perWindow = (value: number) => (value < 10 ? formatDecimal(value) : formatNumber(value));

interface Hover {
  type: EventHours;
  hour: number;
  x: number;
  y: number;
}

/** When each kind of event peaks. Every row has its own scale: pushes outnumber wiki edits 300 to 1. */
export function PeakHoursMap({ rows }: { rows: PeakHour[] }) {
  const types = eventHours(rows);
  const [hover, setHover] = useState<Hover>();

  return (
    <ChartFigure
      title="When GitHub is busiest"
      note="Events per 5 minutes in each hour of the day (UTC). The stronger the blue, the closer to that row's own peak."
      table={{
        columns: ["Event", ...HOURS.map(clock)],
        rows: types.map((type) => [
          type.name,
          ...type.perWindow.map((value) => (value === undefined ? "–" : perWindow(value))),
        ]),
      }}
    >
      <div className="heatmap" onPointerLeave={() => setHover(undefined)}>
        {types.map((type) => (
          <div key={type.eventType} className="heatmap-row">
            <span className="heatmap-name">{type.name}</span>
            <div className="heatmap-cells">
              {type.perWindow.map((value, hour) => (
                <span
                  key={hour}
                  style={{ "--share": value === undefined ? 0 : value / type.peak } as CSSProperties}
                  onPointerEnter={(event) => {
                    const cell = event.currentTarget;
                    setHover({ type, hour, x: cell.offsetLeft + cell.offsetWidth / 2, y: cell.offsetTop });
                  }}
                />
              ))}
            </div>
            <span className="heatmap-peak">{clock(type.peakHour)}</span>
          </div>
        ))}
        <div className="heatmap-row heatmap-hours" aria-hidden>
          <span />
          <div className="heatmap-cells">
            {HOURS.map((hour) => (
              <span key={hour}>{hour % 4 === 0 && clock(hour)}</span>
            ))}
          </div>
          <span>Peak</span>
        </div>
        {hover && <HourTooltip hover={hover} />}
      </div>
    </ChartFigure>
  );
}

function HourTooltip({ hover: { type, hour, x, y } }: { hover: Hover }) {
  const value = type.perWindow[hour];
  return (
    <div className={hour < 12 ? "heatmap-tooltip" : "heatmap-tooltip heatmap-tooltip-left"} style={{ left: x, top: y }}>
      <ChartTooltip
        title={`${type.name}, ${clock(hour)} to ${clock((hour + 1) % 24)} UTC`}
        rows={
          value === undefined
            ? [{ name: "", value: "No data" }]
            : [
                { name: "per 5 minutes", value: perWindow(value) },
                { name: "of the peak", value: `${Math.round((value / type.peak) * 100)}%` },
              ]
        }
      />
    </div>
  );
}
