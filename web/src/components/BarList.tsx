import type { CSSProperties, ReactNode } from "react";

/** A bar as long as its share of the longest one. The number goes after it. */
export function Bar({ share, muted = false }: { share: number; muted?: boolean }) {
  return (
    <span className={muted ? "bar bar-muted" : "bar"} style={{ "--share": share } as CSSProperties} aria-hidden />
  );
}

interface Row {
  key: string;
  name: ReactNode;
  value: number;
  /** Drawn in grey: in the list, but not what it is about. */
  muted?: boolean;
  note?: ReactNode;
}

/** Ranked bars with their names and numbers. Everything is written out, so it needs no table of its own. */
export function BarList({ rows, format }: { rows: Row[]; format: (value: number) => string }) {
  const most = Math.max(...rows.map((row) => row.value), 1);
  return (
    <ul className="bar-list">
      {rows.map((row) => (
        <li key={row.key}>
          <span className="bar-name">
            {row.name}
            {row.note && <small>{row.note}</small>}
          </span>
          <span className="bar-value">
            <Bar share={row.value / most} muted={row.muted} />
            {format(row.value)}
          </span>
        </li>
      ))}
    </ul>
  );
}
