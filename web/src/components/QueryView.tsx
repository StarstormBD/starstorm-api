import type { UseQueryResult } from "@tanstack/react-query";
import { Hourglass, PlugZap, SearchX } from "lucide-react";
import type { ReactNode } from "react";
import { ApiError } from "../api/client";
import { isOutage } from "../api/queries";

interface Props<T> {
  query: UseQueryResult<T>;
  /** Shown while the first answer is on its way. Takes up the space the answer will. */
  loading: ReactNode;
  children: (data: T) => ReactNode;
}

/** What a query has to show: its answer, the space for it, or what went wrong. */
export function QueryView<T>({ query, loading, children }: Props<T>) {
  if (query.data !== undefined) {
    return (
      <>
        {query.isError && isOutage(query.error) && (
          <p className="notice notice-inline">
            <PlugZap size={16} aria-hidden /> Can't reach the data right now. Showing the last results and trying again.
          </p>
        )}
        {children(query.data)}
      </>
    );
  }
  if (query.error instanceof ApiError && query.error.code === "search_unavailable") {
    return (
      <Notice icon={<SearchX aria-hidden />} title="Search isn't ready yet">
        It needs the enricher to have run once, and the embedding model in place. This page tries again by itself.
      </Notice>
    );
  }
  if (query.isError) {
    return isOutage(query.error) ? (
      <Notice icon={<PlugZap aria-hidden />} title="Can't reach the data right now">
        The API or its database isn't answering. This page tries again every few seconds.
      </Notice>
    ) : (
      <Notice icon={<PlugZap aria-hidden />} title="That didn't work">
        {query.error.message}
      </Notice>
    );
  }
  return loading;
}

export function Notice({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="notice">
      {icon}
      <div>
        <h2>{title}</h2>
        {children && <p>{children}</p>}
      </div>
    </div>
  );
}

/** An empty database isn't an error: the pipeline just hasn't got there yet. */
export function WaitingForData({ children }: { children: ReactNode }) {
  return (
    <Notice icon={<Hourglass aria-hidden />} title="Waiting for data">
      {children}
    </Notice>
  );
}

export function Skeleton({ height }: { height: number }) {
  return <div className="skeleton" style={{ height }} role="status" aria-label="Loading" />;
}
