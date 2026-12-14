import type { SearchResult } from "../api/types";
import { RepoLink } from "./RepoLink";

/** Repos found by meaning, best first, each with how close it is. What was compared (README or description) is
 * said once when every result shares it, else on each row. */
export function ResultList({ results }: { results: SearchResult[] }) {
  const labels = new Set(results.map((result) => result.label));
  const shared = labels.size === 1 ? [...labels][0] : undefined;
  return (
    <>
      {shared && (
        <p className="results-source">
          {shared === "README" ? "Every result compared by its README" : "Every result compared by its description: no README yet"}
        </p>
      )}
      <ol className="results">
        {results.map((result) => (
          <li key={result.repo}>
            <span className="results-name" title={result.repo}>
              <RepoLink repo={result.repo} />
            </span>
            {!shared && <span className="chip">{result.label}</span>}
            <span className="score" title="Similarity: 1 is the same meaning">
              {result.score.toFixed(2)}
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}
