import { recoverRead } from "./readRecovery";
import { useEffect, useRef, useState } from "react";
export type HistoryStatus = {
  state: "ready" | "waiting" | "queued" | "running" | "complete" | "error";
  processed: number;
  total: number;
  available: number;
};
export type ChatServer = {
  history?: HistoryStatus;
  id: string;
  name: string;
  icon?: string | null;
  channels: string[];
  people: { id: string; name: string; number?: string | null }[];
};
export type ServerInput = {
  requestId?: string;
  name: string;
  icon?: string | null;
  channels: string[];
};
export type ServerRequest = (
  path: string,
  body?: any,
  method?: string,
) => Promise<any>;
export function useServers(
  request: ServerRequest,
  owner = "active",
  retryReads = false,
) {
  const fetcher = useRef(request);
  fetcher.current = request;
  const [servers, setServers] = useState<ChatServer[]>([]),
    [selected, select] = useState(""),
    [error, setError] = useState("");
  const generation = useRef(0);
  const [loadedOwner, setLoadedOwner] = useState("");
  const mutation = useRef(0),
    writing = useRef(false);
  const reload = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    const epoch = ++generation.current;
    setServers([]);
    select("");
    setError("");
    setLoadedOwner("");
    if (!owner) return;
    let preferred = "";
    try {
      if (typeof localStorage !== "undefined")
        preferred = localStorage.getItem(`coslack.server.${owner}`) ?? "";
    } catch {}
    let reading = false;
    const load = async () => {
      if (writing.current || reading) return;
      reading = true;
      const version = mutation.current;
      try {
        const rows = await (retryReads
          ? recoverRead(
              () => fetcher.current("/servers"),
              () =>
                epoch === generation.current && version === mutation.current,
            )
          : fetcher.current("/servers"));
        if (epoch !== generation.current || version !== mutation.current)
          return;
        setLoadedOwner(owner);
        setServers((previous) =>
          JSON.stringify(previous) === JSON.stringify(rows) ? previous : rows,
        );
        select((id) =>
          rows.some((s: ChatServer) => s.id === id)
            ? id
            : (rows.find((s: ChatServer) => s.id === preferred)?.id ??
              rows[0]?.id ??
              ""),
        );
        setError("");
      } catch (e) {
        if (epoch === generation.current && version === mutation.current)
          setError((e as Error).message);
      } finally {
        reading = false;
      }
    };
    reload.current = load;
    void load();
    const timer = setInterval(() => void load(), 12000);
    return () => {
      ++generation.current;
      clearInterval(timer);
    };
  }, [owner, retryReads]);
  const save = async (value: ServerInput, id?: string) => {
    const epoch = generation.current;
    writing.current = true;
    ++mutation.current;
    try {
      const row: ChatServer = await fetcher.current(
        "/servers" + (id ? "/" + id : ""),
        value,
        id ? "PUT" : "POST",
      );
      if (epoch !== generation.current)
        throw Error("Your session changed. Reopen servers.");
      setServers((old) =>
        old.some((s) => s.id === row.id)
          ? old.map((s) => (s.id === row.id ? row : s))
          : [...old, row],
      );
      select(row.id);
      return row;
    } finally {
      writing.current = false;
      ++mutation.current;
    }
  };
  const remove = async (id: string) => {
    const epoch = generation.current;
    writing.current = true;
    ++mutation.current;
    try {
      await fetcher.current("/servers/" + id, undefined, "DELETE");
      if (epoch !== generation.current)
        throw Error("Your session changed. Reopen servers.");
      setServers((old) => old.filter((s) => s.id !== id));
      select(servers.find((s) => s.id !== id)?.id ?? "");
    } finally {
      writing.current = false;
      ++mutation.current;
    }
  };
  const choose = (id: string) => {
    select(id);
    try {
      if (typeof localStorage !== "undefined")
        localStorage.setItem(`coslack.server.${owner}`, id);
    } catch {}
  };
  return {
    loaded: !!owner && loadedOwner === owner,
    servers,
    selected,
    select: choose,
    current: servers.find((s) => s.id === selected),
    save,
    remove,
    error,
    refresh: () => reload.current(),
    availableChannels: () => fetcher.current("/groups/available"),
  };
}
