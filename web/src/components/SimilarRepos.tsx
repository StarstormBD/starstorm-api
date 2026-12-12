import { useSimilar } from "../api/queries";
import type { Repo } from "../api/types";
import { QueryView, Skeleton } from "./QueryView";
import { ResultList } from "./ResultList";

/** US6 scenario 3. Loaded on its own, so a slow search never holds up the repo's page. */
export function SimilarRepos({ repo }: { repo: Repo }) {
  const similar = useSimilar(repo._id, repo.searchable);
  return (
    <section className="panel">
      <h2>Similar repositories</h2>
      {repo.searchable ? (
        <QueryView query={similar} loading={<Skeleton height={420} />}>
          {({ results }) =>
            results.length > 0 ? (
              <ResultList results={results} />
            ) : (
              <p className="muted">Nothing similar found among the repositories StarStorm has read.</p>
            )
          }
        </QueryView>
      ) : (
        <p className="muted">There is no README or description to compare, so nothing to find similar ones by.</p>
      )}
    </section>
  );
}
