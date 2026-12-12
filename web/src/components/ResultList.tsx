import type { SearchResult } from "../api/types";
import { RepoLink } from "./RepoLink";

/** Repos found by meaning, best first, each with what was compared and how close it is. */
export function ResultList({ results }: { results: SearchResult[] }) {
  return (
    <ol className="results">
      {results.map((result) => (
        <li key={result.repo}>
          <RepoLink repo={result.repo} />
          <span className="chip">{result.label}</span>
          <span className="score" title="Similarity: 1 is the same meaning">
            {result.score.toFixed(2)}
          </span>
        </li>
      ))}
    </ol>
  );
}
