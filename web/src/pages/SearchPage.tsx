import { SearchX } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { useMeaningMap, useMeaningRoute, useSearch } from "../api/queries";
import type { MeaningMap as MapData, MeaningRoute } from "../api/types";
import { MeaningMap } from "../components/MeaningMap";
import { PageHeader } from "../components/PageHeader";
import { Notice, QueryView, Skeleton, WaitingForData } from "../components/QueryView";
import { ResultList } from "../components/ResultList";
import { formatNumber, formatPercent } from "../lib/format";

const LONGEST = 500; // the API's own limit

// From the 20 written queries the search was evaluated with.
const EXAMPLES = [
  "MCP server that lets an LLM query a PostgreSQL database",
  "Flutter app for tracking personal expenses",
  "speech-to-text transcription app using OpenAI Whisper",
  "a vector database written in Rust",
];

/** US6: describe a project, get the closest ones by meaning, and see how LSH found them on the map of meaning.
 * The query is in the address, to share or go back. */
export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const query = (params.get("q") ?? "").trim().slice(0, LONGEST);
  const [text, setText] = useState(query);
  const search = useSearch(query);
  const map = useMeaningMap();
  const route = useMeaningRoute(query);

  useEffect(() => setText(query), [query]); // an example was clicked, or the browser went back

  return (
    <>
      <PageHeader title="Search" line="green">
        Describe a project in your own words. Repositories are compared by meaning, so the words don't have to match. The
        map places every searchable repository by what its README or description says.
      </PageHeader>

      <div>
        <form
          className="planner"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            const typed = text.trim();
            if (typed) setParams({ q: typed });
          }}
        >
          <input
            type="search"
            aria-label="What to search for"
            placeholder="Where to? Describe a project: a vector database written in Rust"
            value={text}
            maxLength={LONGEST}
            autoFocus
            onChange={(event) => setText(event.target.value)}
          />
          <button type="submit" className="button button-primary">
            Find a route
          </button>
        </form>
        <div className="examples">
          <span>Try:</span>
          {EXAMPLES.map((example) => (
            <button key={example} type="button" className="example" onClick={() => setParams({ q: example })}>
              {example}
            </button>
          ))}
        </div>
      </div>

      {route.data && map.data?.ready && <Funnel route={route.data} map={map.data} />}

      <div className="grid-main-side">
        <QueryView query={map} loading={<Skeleton height={520} />}>
          {(data) =>
            data.ready ? (
              <MeaningMap map={data} route={route.data} />
            ) : (
              <WaitingForData>
                The map needs at least 20 repositories with an embedding. The enricher writes them as new repositories
                appear.
              </WaitingForData>
            )
          }
        </QueryView>

        <section className="board c-green" aria-labelledby="results">
          <h2 className="board-title" id="results" style={{ marginBottom: "0.75rem" }}>
            <span className="bullet" /> {query ? "Closest by meaning" : "How a search runs"}
          </h2>
          {query === "" ? (
            <HowItWorks />
          ) : (
            <QueryView query={search} loading={<Skeleton height={480} />}>
              {({ results, candidates }) =>
                results.length > 0 ? (
                  <>
                    <p className="board-note" role="status" style={{ marginBottom: "0.5rem" }}>
                      The {results.length} closest of {formatNumber(candidates)} repositories compared. The number is the
                      similarity: 1 would be the same meaning.
                    </p>
                    <ResultList results={results} />
                  </>
                ) : (
                  <Notice icon={<SearchX aria-hidden />} title="No similar repository found">
                    No repository shares a band key with this description. Try other words, or a little more broadly.
                  </Notice>
                )
              }
            </QueryView>
          )}
        </section>
      </div>
    </>
  );
}

/** How LSH narrowed the search down: all embedded → shared a band key → ranked exactly → top 10. */
function Funnel({ route, map }: { route: MeaningRoute; map: MapData }) {
  const best = route.results[0]?.score;
  return (
    <div className="funnel" aria-label="How the search narrowed down">
      <div>
        <span className="figure-label">Repos with an embedding</span>
        <span className="figure-value">{formatNumber(map.embedded)}</span>
        <p>Every one could be compared, but that grows with GitHub.</p>
      </div>
      <div>
        <span className="figure-label">Shared a band key</span>
        <span className="figure-value" style={{ color: "var(--green-ink)" }}>
          {formatNumber(route.candidates)}
        </span>
        <p>
          {map.embedded ? formatPercent(route.candidates / map.embedded) : "–"} of them: one indexed MongoDB query, no
          scan.
        </p>
      </div>
      <div>
        <span className="figure-label">Best similarity</span>
        <span className="figure-value">{best !== undefined ? best.toFixed(2) : "–"}</span>
        <p>Exact cosine on the candidates only; the top 10 are on the map.</p>
      </div>
      <div>
        <span className="figure-label">The query's 16 band keys</span>
        <div className="bands" title="Band number, then one bit per random hyperplane: which side the query lies on">
          {route.bandKeys.map((key) => (
            <span key={key}>{key.split("-")[1]}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

function HowItWorks() {
  const steps = [
    ["Embed", "The description becomes 384 numbers with all-MiniLM-L6-v2, the same model the enricher used for READMEs."],
    ["Band keys", "128 random hyperplanes, in 16 bands of 8: one bit per hyperplane, for the side the query is on."],
    ["Candidates", "Only repositories that share at least one band key are read: one query on MongoDB's lshBands index."],
    ["Rank", "Exact cosine similarity on those candidates; the 10 closest are the answer."],
  ];
  return (
    <ol className="results">
      {steps.map(([title, text]) => (
        <li key={title} style={{ gridTemplateColumns: "2rem minmax(0,1fr)" }}>
          <span>
            <strong>{title}</strong>
            <small style={{ display: "block" }}>{text}</small>
          </span>
        </li>
      ))}
    </ol>
  );
}
