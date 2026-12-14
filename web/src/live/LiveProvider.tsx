// The one live connection of the app: Server-Sent Events from /stream/alerts, shared by every page.

import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { keys } from "../api/queries";
import type { Alert, AlertFilters, AlertPage, Status } from "../api/types";
import { applyAlert } from "./applyAlert";

type Connection = "connecting" | "open" | "lost";

interface Live {
  connection: Connection;
  /** Alerts that changed in the last few seconds, to highlight their rows. */
  justChanged: ReadonlySet<string>;
}

const RECONNECT_MS = 2_000;
const HIGHLIGHT_MS = 4_000;

const LiveContext = createContext<Live>({ connection: "connecting", justChanged: new Set() });

export const useLive = () => useContext(LiveContext);

export function LiveProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [connection, setConnection] = useState<Connection>("connecting");
  const [justChanged, setJustChanged] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    let source: EventSource;
    let reconnect: ReturnType<typeof setTimeout> | undefined;
    let refetch: ReturnType<typeof setTimeout> | undefined;

    const connect = () => {
      source = new EventSource("/api/stream/alerts");

      // The stream only sends changes, so whatever happened before it opened has to be loaded.
      source.onopen = () => {
        setConnection("open");
        for (const queryKey of [keys.status, keys.top, keys.windows, keys.alerts, keys.repos]) {
          void client.invalidateQueries({ queryKey });
        }
      };

      // The browser reconnects by itself after a dropped connection, but gives up when the answer is an
      // error, e.g. from nginx while the API restarts.
      source.onerror = () => {
        setConnection("lost");
        if (source.readyState === EventSource.CLOSED) reconnect = setTimeout(connect, RECONNECT_MS);
      };

      source.addEventListener("status", (event) => {
        client.setQueryData<Status>(keys.status, JSON.parse(event.data));
      });

      source.addEventListener("window", () => {
        void client.invalidateQueries({ queryKey: keys.top });
        void client.invalidateQueries({ queryKey: keys.windows });
        void client.invalidateQueries({ queryKey: keys.repos }); // an open repo's history may have grown
      });

      source.addEventListener("alert", (event) => {
        const alert: Alert = JSON.parse(event.data);
        showAlert(client, alert);
        dispatchEvent(new CustomEvent("starstorm:alert", { detail: alert })); // for the announcements
        void client.invalidateQueries({ queryKey: keys.repo(alert.repo) });
        setJustChanged((ids) => new Set(ids).add(alert._id));
        setTimeout(() => setJustChanged((ids) => new Set([...ids].filter((id) => id !== alert._id))), HIGHLIGHT_MS);

        // Once a burst of alerts is over, load the list again: a request that was already on its way when
        // an alert changed would otherwise put the old row back.
        clearTimeout(refetch);
        refetch = setTimeout(() => void client.invalidateQueries({ queryKey: keys.alerts }), 1_000);
      });
    };

    connect();
    return () => {
      source.close();
      clearTimeout(reconnect);
      clearTimeout(refetch);
    };
  }, [client]);

  return <LiveContext value={{ connection, justChanged }}>{children}</LiveContext>;
}

/** Puts the alert into every alert list that is loaded, each with its own filters. */
function showAlert(client: QueryClient, alert: Alert) {
  for (const query of client.getQueryCache().findAll({ queryKey: keys.alerts })) {
    const [, filters, limit] = query.queryKey as [string, AlertFilters, number];
    client.setQueryData<AlertPage>(query.queryKey, (page) => page && applyAlert(page, alert, filters, limit));
  }
}
