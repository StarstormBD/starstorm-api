import { SearchX } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useSearch } from "../api/queries";
import { PageHeader } from "../components/PageHeader";
import { Notice, QueryView, Skeleton } from "../components/QueryView";
import { ResultList } from "../components/ResultList";
import { formatNumber } from "../lib/format";

const LONGEST = 500; // the API's own limit

// From the 20 written queries the search was evaluated with.
const EXAMPLES = [
  "MCP server that lets an LLM query a PostgreSQL database",
  "Flutter app for tracking personal expenses",
  "speech-to-text transcription app using OpenAI Whisper",
];

/** US6: describe a project, get the closest ones by meaning. The query is in the address, to share or go back. */
export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const query = (params.get("q") ?? "").trim().slice(0, LONGEST);
  const [text, setText] = useState(query);
  const search = useSearch(query);

  useEffect(() => setText(query), [query]); // an example was clicked, or the browser went back

  return (
    <>
      <PageHeader title="Search">
        Describe a project in your own words. Repositories are compared by meaning, so the words don't have to match.
      </PageHeader>
      <form
        className="search-form"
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
          placeholder="A vector database written in Rust"
          value={text}
          maxLength={LONGEST}
          autoFocus
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" className="button button-primary">
          Search
        </button>
      </form>

      {query === "" ? (
        <div>
          <p className="muted">For example:</p>
          <ul className="search-examples">
            {EXAMPLES.map((example) => (
              <li key={example}>
                <Link to={`/search?${new URLSearchParams({ q: example })}`}>{example}</Link>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <QueryView query={search} loading={<Skeleton height={480} />}>
          {({ results, candidates }) =>
            results.length > 0 ? (
              <>
                <p className="results-note" role="status">
                  The {results.length} closest of {formatNumber(candidates)} repositories compared. The number is the
                  similarity: 1 would be the same meaning.
                </p>
                <div className="panel search-results">
                  <ResultList results={results} />
                </div>
              </>
            ) : (
              <Notice icon={<SearchX aria-hidden />} title="No similar repository found">
                Try describing it in other words, or a little more broadly.
              </Notice>
            )
          }
        </QueryView>
      )}
    </>
  );
}
