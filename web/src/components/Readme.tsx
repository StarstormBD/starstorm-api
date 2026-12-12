import { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";

const CUT_AT = 560; // pixels, as .readme-cut

interface Props {
  repo: string;
  text: string;
}

/** A repo's README. Anyone can write anything in one, so its HTML is parsed and then cut down to what GitHub
 * itself allows (rehype-sanitize's default): no scripts, styles, frames or event handlers. It becomes React
 * elements, never an HTML string. */
export function Readme({ repo, text }: Props) {
  const content = useRef<HTMLDivElement>(null);
  const [isLong, setIsLong] = useState(false);
  const [open, setOpen] = useState(false);

  // Measured again as it grows: its images arrive later.
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setIsLong((entry?.contentRect.height ?? 0) > CUT_AT));
    observer.observe(content.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div className={isLong && !open ? "readme-cut" : undefined}>
        <div ref={content} className="readme">
        <Markdown
          remarkPlugins={[remarkGfm]}
          rehypePlugins={[rehypeRaw, rehypeSanitize]}
          urlTransform={(url, attribute) => onGitHub(repo, url, attribute)}
          components={{
            a: ({ node: _, ...props }) => <a {...props} target="_blank" rel="noreferrer nofollow" />,
            img: ({ node: _, ...props }) => <img {...props} loading="lazy" referrerPolicy="no-referrer" />,
          }}
        >
          {text}
        </Markdown>
        </div>
      </div>
      {isLong && (
        <button type="button" className="button readme-more" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? "Show less" : "Show the whole README"}
        </button>
      )}
    </>
  );
}

/** README links are often relative to the repo. Only web and mail addresses are let through. */
export function onGitHub(repo: string, url: string, attribute: string): string | undefined {
  if (/^(https?:|mailto:)/i.test(url)) return url;
  if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith("//")) return undefined; // javascript:, data:, ...
  if (url.startsWith("#")) return `https://github.com/${repo}${url}`;
  const path = url.replace(/^(\.?\/)+/, "");
  return attribute === "src"
    ? `https://raw.githubusercontent.com/${repo}/HEAD/${path}`
    : `https://github.com/${repo}/blob/HEAD/${path}`;
}
