import { CornerDownLeft, GitFork, Search, Sparkles } from "lucide-react";
import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { repoPath, useLookup } from "../api/queries";
import { formatNumber } from "../lib/format";
import type { LineId } from "../lib/lines";
import { Roundel } from "./Roundel";

interface Item {
  key: string;
  group: string;
  icon: ReactNode;
  title: ReactNode;
  detail?: string;
  go: string;
}

const PAGES: { to: string; name: string; line: LineId; words: string }[] = [
  { to: "/", name: "Network", line: "trunk", words: "pipeline kafka spark mongodb home map" },
  { to: "/rising", name: "Rising now", line: "cobalt", words: "top 10 window departures busiest today leaderboard" },
  { to: "/alerts", name: "Alerts", line: "scarlet", words: "spikes star farm suspicious disruption" },
  { to: "/search", name: "Search · map of meaning", line: "green", words: "lsh similar embeddings meaning" },
  { to: "/accuracy", name: "Accuracy", line: "amber", words: "hyperloglog count-min bloom error memory" },
  { to: "/insights", name: "Insights", line: "batch", words: "peak hours categories trending batch sql" },
];

/** "Where to?": jump to a page, a repo by name, or search by meaning. Ctrl+K or / from anywhere. */
export function CommandPalette({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const lookup = useLookup(text);

  const items = useMemo<Item[]>(() => {
    const typed = text.trim().toLowerCase();
    const pages = PAGES.filter(
      (page) => !typed || page.name.toLowerCase().includes(typed) || page.words.includes(typed),
    ).map((page) => ({
      key: page.to,
      group: "Stations",
      icon: <Roundel line={page.line} size={24} />,
      title: page.name,
      go: page.to,
    }));
    const repos = (typed.length >= 2 ? (lookup.data?.items ?? []) : []).map((hit) => ({
      key: hit.repo,
      group: "Repositories",
      icon: <GitFork size={18} aria-hidden />,
      title: hit.repo,
      detail: [
        hit.peakAttention !== undefined && `peak ${formatNumber(hit.peakAttention)} in 5 min`,
        hit.description,
      ]
        .filter(Boolean)
        .join(" · "),
      go: repoPath(hit.repo),
    }));
    const meaning = typed
      ? [
          {
            key: "meaning",
            group: "By meaning",
            icon: <Sparkles size={18} aria-hidden />,
            title: <>Search by meaning: “{text.trim()}”</>,
            detail: "LSH finds the candidates, exact cosine ranks them",
            go: `/search?${new URLSearchParams({ q: text.trim() })}`,
          },
        ]
      : [];
    return [...pages, ...repos, ...meaning];
  }, [text, lookup.data]);

  useEffect(() => input.current?.focus(), []);
  useEffect(() => setActive(0), [text]);

  const choose = (item?: Item) => {
    if (!item) return;
    navigate(item.go);
    onClose();
  };

  let group = "";
  return (
    <div className="palette-backdrop" onMouseDown={onClose}>
      <div
        className="palette"
        role="dialog"
        aria-modal="true"
        aria-label="Where to?"
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((index) => Math.min(index + 1, items.length - 1));
          }
          if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((index) => Math.max(index - 1, 0));
          }
          if (event.key === "Enter") choose(items[active]);
        }}
      >
        <div className="palette-input">
          <Search size={22} aria-hidden />
          <input
            ref={input}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Where to? A page, a repo, or describe a project"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={items[active] ? `${listId}-${active}` : undefined}
            maxLength={100}
          />
        </div>
        <ul className="palette-list" id={listId} role="listbox" aria-label="Destinations">
          {items.map((item, index) => {
            const heading = item.group !== group ? (group = item.group) : null;
            return (
              <li key={item.key} role="presentation">
                {heading && <div className="palette-group">{heading}</div>}
                <div
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === active}
                  className="palette-item"
                  onMouseEnter={() => setActive(index)}
                  onClick={() => choose(item)}
                >
                  {item.icon}
                  <span className="what">
                    {item.title}
                    {item.detail && <small>{item.detail}</small>}
                  </span>
                  {index === active && <CornerDownLeft size={16} aria-hidden />}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="palette-foot">
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> to move
          </span>
          <span>
            <kbd>Enter</kbd> to go
          </span>
          <span>
            <kbd>Esc</kbd> to close
          </span>
        </div>
      </div>
    </div>
  );
}
