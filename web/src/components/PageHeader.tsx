import { type ReactNode, useEffect } from "react";

/** The page's heading, and one line under it. Also names the browser tab. */
export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  useEffect(() => {
    document.title = `${title} · StarStorm`;
  }, [title]);

  return (
    <header className="page-header">
      <h1>{title}</h1>
      {children && <p>{children}</p>}
    </header>
  );
}
