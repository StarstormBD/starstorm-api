import { BellRing, SearchX } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { useAlerts } from "../api/queries";
import { type AlertFilters, type AlertPage, CATEGORIES } from "../api/types";
import { AlertsTable } from "../components/AlertsTable";
import { DisruptionTimeline } from "../components/DisruptionTimeline";
import { PageHeader } from "../components/PageHeader";
import { Notice, QueryView, Skeleton, WaitingForData } from "../components/QueryView";
import { CATEGORY_NAMES, formatNumber } from "../lib/format";

const PAGE = 100;
const MOST = 500; // the API's own limit

const CATEGORY_FILTERS = [...CATEGORIES, "unexplained"] as const;

/** US2 and US4: the live alert feed. The filters are in the address, so a filtered list can be shared. */
export function AlertsPage() {
  const [params, setParams] = useSearchParams();
  const [limit, setLimit] = useState(PAGE);
  const filters = readFilters(params);
  const alerts = useAlerts(filters, limit);

  const setFilter = (name: keyof AlertFilters, value: string | undefined) => {
    setLimit(PAGE);
    setParams(
      (current) => {
        if (value) current.set(name, value);
        else current.delete(name);
        return current;
      },
      { replace: true },
    );
  };

  return (
    <>
      <PageHeader title="Alerts" line="scarlet">
        An alert opens when a repository's attention jumps far above its own usual level, and closes once it calms down.
        The score is stars + 2 × forks in 5 minutes; the usual level is its mean over the two days before.
      </PageHeader>

      <DisruptionTimeline />

      <form className="filters" aria-label="Filter the alerts" onSubmit={(event) => event.preventDefault()}>
        <fieldset className="segmented">
          <legend className="visually-hidden">Status</legend>
          {([undefined, "active", "closed"] as const).map((status) => (
            <label key={status ?? "all"}>
              <input
                type="radio"
                name="status"
                checked={filters.status === status}
                onChange={() => setFilter("status", status)}
              />
              <span>{status ? (status === "active" ? "Active" : "Closed") : "All"}</span>
            </label>
          ))}
        </fieldset>
        <label className="select">
          <span>Category</span>
          <select
            value={filters.category ?? ""}
            onChange={(event) => setFilter("category", event.target.value || undefined)}
          >
            <option value="">All categories</option>
            {CATEGORY_FILTERS.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_NAMES[category]}
              </option>
            ))}
          </select>
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={filters.suspicious ?? false}
            onChange={(event) => setFilter("suspicious", event.target.checked ? "true" : undefined)}
          />
          Suspicious only
        </label>
        {alerts.data && (
          <p className="result-count" role="status">
            {formatNumber(alerts.data.total)} {alerts.data.total === 1 ? "alert" : "alerts"}
          </p>
        )}
      </form>

      <QueryView query={alerts} loading={<Skeleton height={640} />}>
        {(page) => (
          <div className={alerts.isPlaceholderData ? "refreshing" : undefined}>
            {page.items.length > 0 ? (
              <>
                <div className="board">
                  <AlertsTable alerts={page.items} />
                </div>
                <ShowMore page={page} limit={limit} onMore={() => setLimit(limit + PAGE)} />
              </>
            ) : (
              <NoAlerts filters={filters} onClear={() => setParams({}, { replace: true })} />
            )}
          </div>
        )}
      </QueryView>
    </>
  );
}

function readFilters(params: URLSearchParams): AlertFilters {
  const status = params.get("status");
  const category = CATEGORY_FILTERS.find((name) => name === params.get("category"));
  return {
    ...((status === "active" || status === "closed") && { status }),
    ...(params.get("suspicious") === "true" && { suspicious: true as const }),
    ...(category && { category }),
  };
}

function ShowMore({ page, limit, onMore }: { page: AlertPage; limit: number; onMore: () => void }) {
  const hidden = page.total - page.items.length;
  if (hidden <= 0) return null;
  if (limit >= MOST) {
    return <p className="list-end">The first {MOST} are shown. Use the filters to find the others.</p>;
  }
  return (
    <p className="list-end">
      <button type="button" className="button" onClick={onMore}>
        Show {Math.min(PAGE, hidden)} more
      </button>
    </p>
  );
}

function NoAlerts({ filters, onClear }: { filters: AlertFilters; onClear: () => void }) {
  if (Object.keys(filters).length === 0) {
    return (
      <WaitingForData>No alert has opened yet. The first one appears here by itself, without a reload.</WaitingForData>
    );
  }
  const onlySuspicious = filters.suspicious && !filters.status && !filters.category;
  return onlySuspicious ? (
    <Notice icon={<BellRing aria-hidden />} title="No suspicious alerts">
      An alert is marked suspicious when more than half of its stars come from accounts that star repositories in bulk.{" "}
      <ClearFilters onClear={onClear} />
    </Notice>
  ) : (
    <Notice icon={<SearchX aria-hidden />} title="No alerts match these filters">
      <ClearFilters onClear={onClear} />
    </Notice>
  );
}

function ClearFilters({ onClear }: { onClear: () => void }) {
  return (
    <button type="button" className="link-button" onClick={onClear}>
      Show all alerts
    </button>
  );
}
