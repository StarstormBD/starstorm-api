import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import type { LineId } from "../lib/lines";
import { Roundel } from "./Roundel";

interface Stop {
  to: string;
  /** The `data-tour` of the part to point at. */
  target: string;
  line: LineId;
  title: string;
  text: string;
}

// The presentation, one stop per component. Every claim is about what this pipeline does and stores.
const STOPS: Stop[] = [
  {
    to: "/",
    target: "network-map",
    line: "trunk",
    title: "The network",
    text: "Every public GitHub event of 12 March 2025, about 6 million, replayed from GH Archive at 10x: one GitHub hour every 6 minutes. The producer publishes to Kafka, three Spark Structured Streaming jobs read it, and MongoDB is where every line meets. Click any station for what it does.",
  },
  {
    to: "/",
    target: "line-status",
    line: "trunk",
    title: "Lines and loads",
    text: "Each Kafka topic is a line. These figures are read from MongoDB as you watch: events Q1 has counted, rows per repo and window, repos enriched and embedded, alerts opened.",
  },
  {
    to: "/rising",
    target: "departures",
    line: "cobalt",
    title: "Rising now: Q1",
    text: "A 5-minute window with a watermark. Attention is stars + 2 × forks. The top 10 comes from a Count-Min Sketch with a top-k heap; the exact top 10 is computed beside it, so every board says whether they match.",
  },
  {
    to: "/rising",
    target: "people",
    line: "amber",
    title: "People active: HyperLogLog++",
    text: "How many different people are active, estimated in a sketch of fixed size instead of a set of every login. The exact count is kept beside it to measure the error, window by window.",
  },
  {
    to: "/alerts",
    target: "gantt",
    line: "scarlet",
    title: "Alerts: Q2",
    text: "An alert opens when a repo's attention jumps far above its own baseline, computed by a Spark SQL batch job over the two days before. When most of the stars come from accounts that star in bulk, it is marked suspicious.",
  },
  {
    to: `/search?${new URLSearchParams({ q: "MCP server that lets an LLM query a PostgreSQL database" })}`,
    target: "meaning-map",
    line: "green",
    title: "Search by meaning: LSH",
    text: "READMEs become 384 numbers (all-MiniLM-L6-v2). Random-hyperplane LSH files similar ones under the same band keys, so a search compares only the candidates that share a key, then ranks them by exact cosine. Lit dots are the candidates; the lines run to the top 10.",
  },
  {
    to: "/accuracy",
    target: "live-accuracy",
    line: "amber",
    title: "Accuracy",
    text: "Every approximation next to its exact answer: the error in every window as it is written, and the batch runs that trade memory for error at several settings.",
  },
  {
    to: "/insights",
    target: "event-mix",
    line: "batch",
    title: "Insights: Spark SQL",
    text: "Queries over the stored day: when GitHub is busiest, how long trends last, what kind of project trends, and GitHub's own Trending page against our alerts.",
  },
];

/** The guided tour for the live presentation: arrow keys move between stops, Escape leaves. */
export function Tour({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const stop = STOPS[index]!;

  useEffect(() => {
    navigate(stop.to);
    let marked: Element | null = null;
    // The page may still be loading its data: look for the part a few times.
    let tries = 0;
    const find = setInterval(() => {
      const element = document.querySelector(`[data-tour="${stop.target}"]`);
      if (element || ++tries > 20) clearInterval(find);
      if (element) {
        marked = element;
        element.classList.add("spotlight");
        element.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 150);
    return () => {
      clearInterval(find);
      marked?.classList.remove("spotlight");
    };
  }, [stop, navigate]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select")) return;
      if (event.key === "ArrowRight" || event.key === "PageDown") setIndex((at) => Math.min(at + 1, STOPS.length - 1));
      if (event.key === "ArrowLeft" || event.key === "PageUp") setIndex((at) => Math.max(at - 1, 0));
      if (event.key === "Escape") onClose();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);

  const last = index === STOPS.length - 1;
  return (
    <section className="tour" aria-label="Guided tour" aria-live="polite">
      <div className="tour-stop">
        Stop
        <b>
          {index + 1}/{STOPS.length}
        </b>
      </div>
      <div>
        <h2>
          <Roundel line={stop.line} size={28} />
          {stop.title}
        </h2>
        <p>{stop.text}</p>
        <div className="tour-track" aria-hidden>
          {STOPS.map((item, at) => (
            <span key={item.title} className={at <= index ? "done" : undefined} />
          ))}
        </div>
      </div>
      <div className="tour-actions">
        <button
          type="button"
          className="icon-button"
          onClick={() => setIndex(index - 1)}
          disabled={index === 0}
          aria-label="Previous stop"
        >
          <ChevronLeft size={20} aria-hidden />
        </button>
        <button
          type="button"
          className="icon-button"
          onClick={() => (last ? onClose() : setIndex(index + 1))}
          aria-label={last ? "End the tour" : "Next stop"}
        >
          {last ? <X size={20} aria-hidden /> : <ChevronRight size={20} aria-hidden />}
        </button>
        {!last && (
          <button type="button" className="icon-button" onClick={onClose} aria-label="End the tour">
            <X size={20} aria-hidden />
          </button>
        )}
      </div>
    </section>
  );
}
