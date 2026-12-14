import { LINES, type LineId } from "../lib/lines";

/** A station roundel in a line's ink: a ring with the line passing through it. */
export function Roundel({ line, size = 32 }: { line: LineId; size?: number }) {
  const color = LINES[line].color;
  return (
    <svg className="roundel" width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <line
        x1="0"
        y1="20"
        x2="40"
        y2="20"
        stroke={color}
        strokeWidth="7"
        strokeDasharray={line === "batch" ? "5 3" : undefined}
      />
      <circle cx="20" cy="20" r="11" fill="var(--ground)" stroke="var(--ink)" strokeWidth="5" />
    </svg>
  );
}

/** StarStorm's mark: four lines crossing at one interchange, a star made of the network. */
export function BrandMark({ size = 40 }: { size?: number }) {
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <g strokeWidth="5" strokeLinecap="round">
        <line x1="24" y1="3" x2="24" y2="45" stroke="var(--cobalt)" />
        <line x1="3" y1="24" x2="45" y2="24" stroke="var(--scarlet)" />
        <line x1="9" y1="9" x2="39" y2="39" stroke="var(--amber)" />
        <line x1="39" y1="9" x2="9" y2="39" stroke="var(--green)" />
      </g>
      <circle cx="24" cy="24" r="9" fill="var(--deep)" stroke="var(--ink)" strokeWidth="4.5" />
    </svg>
  );
}
