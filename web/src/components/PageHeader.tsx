import { type ReactNode, useEffect } from "react";
import type { LineId } from "../lib/lines";
import { Roundel } from "./Roundel";

interface Props {
  title: string;
  /** The line this page is a station on. */
  line?: LineId;
  /** Controls or figures on the right of the heading. */
  aside?: ReactNode;
  children?: ReactNode;
}

/** The page's heading, the line it belongs to, and one line under it. Also names the browser tab. */
export function PageHeader({ title, line, aside, children }: Props) {
  useEffect(() => {
    document.title = `${title} · StarStorm`;
  }, [title]);

  return (
    <header className="page-head">
      <div>
        <h1>
          {line && <Roundel line={line} size={40} />}
          {title}
        </h1>
        {children && <p className="lede">{children}</p>}
      </div>
      {aside && <div className="page-head-aside">{aside}</div>}
    </header>
  );
}
