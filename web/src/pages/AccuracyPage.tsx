import { CheckCircle2, CircleDashed, XCircle } from "lucide-react";
import { useEvaluation } from "../api/queries";
import type { Cost, EvalRun, StructureName } from "../api/types";
import { AccuracyChart } from "../components/AccuracyChart";
import { LiveAccuracy } from "../components/LiveAccuracy";
import { PageHeader } from "../components/PageHeader";
import { Roundel } from "../components/Roundel";
import { QueryView, Skeleton } from "../components/QueryView";
import { formatBytes, formatDate, formatMs } from "../lib/format";
import { type Structure, STRUCTURES, seriesOf } from "../lib/structures";

/** US5: how good each approximation is, what it costs, and what the exact answer would cost. */
export function AccuracyPage() {
  const evaluation = useEvaluation();
  return (
    <>
      <PageHeader title="Accuracy" line="amber">
        StarStorm estimates where an exact answer needs memory that grows with
        GitHub's traffic. Each estimate is compared here with the exact answer:
        live, in every window the stream writes, and in batch runs at several
        settings.
      </PageHeader>
      <LiveAccuracy />
      <QueryView query={evaluation} loading={<Skeleton height={900} />}>
        {({ items }) =>
          items.every((item) => item.runs.length === 0) ? (
            <NoBatchRuns names={items.map((item) => item.structure)} />
          ) : (
            <div className="accuracy-layout">
              <Measured runs={items.flatMap((item) => item.runs)} />
              {items.map(({ structure, runs }) => (
                <StructureSection
                  key={structure}
                  structure={structure}
                  runs={runs}
                />
              ))}
            </div>
          )
        }
      </QueryView>
    </>
  );
}

/** Before the Spark accuracy job has run: one panel, the structures it will measure as stops on the batch line. */
function NoBatchRuns({ names }: { names: StructureName[] }) {
  return (
    <section className="board batch-waiting" aria-labelledby="batch-runs">
      <h2 className="board-title" id="batch-runs">
        <Roundel line="batch" size={22} /> Batch runs
      </h2>
      <p className="board-note">
        The Spark accuracy job (<code>batch-eval</code>) hasn't run on this
        database yet. When it has, each structure below gets its error against
        memory at several settings, beside the cost of the exact answer. The
        panel above doesn't need it: it is measured from the stream itself.
      </p>
      <ol className="batch-stops">
        {names.map((name) => (
          <li key={name}>
            <strong>{STRUCTURES[name].name}</strong>
            <small>{STRUCTURES[name].job}</small>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Measured({ runs }: { runs: EvalRun[] }) {
  const days = [...new Set(runs.flatMap((run) => run.dataset ?? []))].sort();
  if (days.length === 0) return null;
  return (
    <p className="muted">
      Measured on GitHub's events of {days.map(formatDate).join(" and ")}. The
      times depend on the PC, so compare them only with each other.
    </p>
  );
}

function StructureSection({
  structure: name,
  runs,
}: {
  structure: StructureName;
  runs: EvalRun[];
}) {
  const structure = STRUCTURES[name];
  return (
    <section className="board c-amber structure" aria-labelledby={name}>
      <h2 className="board-title" id={name}>
        <span className="bullet" /> {structure.name}
      </h2>
      <p className="muted">{structure.job}</p>
      {runs.length > 0 ? (
        <>
          <Verdict structure={structure} runs={runs} />
          <div className="structure-body">
            <figure aria-label={`${structure.measure}, against memory`}>
              <figcaption>
                {structure.measure}, against memory.{" "}
                {structure.better === "low" ? "Lower" : "Higher"} is better.
              </figcaption>
              <AccuracyChart
                structure={structure}
                series={seriesOf(name, runs)}
              />
            </figure>
            <RunsTable name={name} runs={runs} />
          </div>
        </>
      ) : (
        <p className="structure-empty">
          <CircleDashed size={18} aria-hidden />
          No accuracy runs are recorded in this database yet.
        </p>
      )}
    </section>
  );
}

/** Which settings meet the target, in words. */
function Verdict({
  structure,
  runs,
}: {
  structure: Structure;
  runs: EvalRun[];
}) {
  const { target } = structure;
  if (!target) return null;
  const met = runs.filter(target.meets).length;
  return (
    <p className="verdict">
      {met > 0 ? (
        <CheckCircle2 size={16} aria-hidden />
      ) : (
        <XCircle size={16} aria-hidden />
      )}
      <span>
        Target: {target.text}.{" "}
        {met === 0
          ? "No setting meets it."
          : `${met} of ${runs.length} settings meet it.`}
      </span>
    </p>
  );
}

function RunsTable({ name, runs }: { name: StructureName; runs: EvalRun[] }) {
  const structure = STRUCTURES[name];
  const series = seriesOf(name, runs);
  const extras = structure.extras.filter((extra) =>
    runs.some((run) => run.extraMetrics[extra.key] !== undefined),
  );

  return (
    <div
      className="runs-table-scroll"
      tabIndex={0}
      role="region"
      aria-label={`${structure.name}, every run`}
    >
      <table className="runs-table">
        <thead>
          <tr>
            <th scope="col">Setting</th>
            <th scope="col">
              {structure.better === "low" ? "Error" : "Found"}
            </th>
            {extras.map((extra) => (
              <th key={extra.key} scope="col">
                {extra.name}
              </th>
            ))}
            <th scope="col">Memory</th>
            <th scope="col">Time</th>
          </tr>
        </thead>
        {series.map((group) => (
          <tbody key={group.name}>
            {group.name && (
              <tr className="runs-group">
                <th scope="rowgroup" colSpan={4 + extras.length}>
                  {group.name}
                </th>
              </tr>
            )}
            {group.runs.map((run) => (
              <tr key={run._id}>
                <th scope="row">
                  {structure.setting(run.params)}
                  {structure.target?.meets(run) && (
                    <CheckCircle2
                      size={14}
                      role="img"
                      aria-label="Meets the target"
                    />
                  )}
                </th>
                <td>
                  {run.error === undefined ? "–" : structure.format(run.error)}
                </td>
                {extras.map((extra) => {
                  const value = run.extraMetrics[extra.key];
                  return (
                    <td key={extra.key}>
                      {value === undefined ? "–" : extra.format(value)}
                    </td>
                  );
                })}
                <CostCells cost={run.approx} />
              </tr>
            ))}
            <tr className="exact-row">
              <th scope="row">Exact answer</th>
              <td colSpan={1 + extras.length} />
              <CostCells cost={group.runs[0]?.exact} />
            </tr>
          </tbody>
        ))}
      </table>
    </div>
  );
}

function CostCells({ cost }: { cost?: Cost }) {
  return (
    <>
      <td>
        {cost?.memoryBytes === undefined ? "–" : formatBytes(cost.memoryBytes)}
      </td>
      <td>{cost?.timeMs === undefined ? "–" : formatMs(cost.timeMs)}</td>
    </>
  );
}
