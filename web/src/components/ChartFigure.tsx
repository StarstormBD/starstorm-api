import type { ReactNode } from "react";

interface Props {
  title: string;
  note?: ReactNode;
  children: ReactNode;
  /** The chart's numbers: every value must be readable without hovering, or seeing, the chart. Left out
   * only where they are already on the page. */
  table?: { columns: string[]; rows: ReactNode[][] };
}

/** A chart with its title and, behind a link, the same numbers as a table. */
export function ChartFigure({ title, note, children, table }: Props) {
  return (
    <figure className="chart-figure">
      <figcaption>
        <h2>{title}</h2>
        {note && <p>{note}</p>}
      </figcaption>
      {children}
      {table && <ChartTable title={title} table={table} />}
    </figure>
  );
}

function ChartTable({ title, table }: { title: string; table: NonNullable<Props["table"]> }) {
  return (
      <details className="chart-table">
        <summary>Show as a table</summary>
        <div className="chart-table-scroll" tabIndex={0} role="region" aria-label={`${title}, as a table`}>
          <table>
            <thead>
              <tr>
                {table.columns.map((column) => (
                  <th key={column} scope="col">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, index) => (
                <tr key={index}>
                  {row.map((cell, column) => (
                    <td key={column}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
  );
}

export interface TooltipRow {
  name: string;
  value: ReactNode;
  color?: string;
}

/** The box that follows the pointer: the values first, then what they are. */
export function ChartTooltip({ title, rows }: { title: ReactNode; rows: TooltipRow[] }) {
  return (
    <div className="chart-tooltip">
      <p>{title}</p>
      <dl>
        {rows.map((row) => (
          <div key={row.name}>
            <dt>
              {row.color && <span className="line-key" style={{ background: row.color }} />}
              {row.name}
            </dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
