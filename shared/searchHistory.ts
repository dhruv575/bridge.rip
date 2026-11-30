import { searchScopeKey, scopeGroups, searchScopeParams } from "./searchScope";
import MiniSearch from "minisearch";
import { queryHistory } from "./localHistory";
type Request = (path: string) => Promise<any>;
type Next = { before: number; beforeId: string } | null;
type Snapshot = {
  id: string;
  revision: string;
  cursor: number;
  next: Next;
  messages: any[];
};
type Entry = Snapshot & {
  index: MiniSearch;
  busy?: Promise<void>;
  error?: string;
};
export type SearchStorage = {
  read: (scope: string) => Promise<Snapshot | undefined>;
  write: (scope: string, value: Snapshot) => Promise<void>;
};
let storage: SearchStorage | undefined,
  epoch = 0,
  active = true;
const entries = new Map<string, Entry>(),
  initializing = new Map<string, Promise<Entry>>();
const listeners = new Map<string, Set<() => void>>();
const persisted = new WeakMap<Entry, string>();
const writes = new Map<string, Promise<void>>();
export function configureSearchStorage(value: SearchStorage) {
  storage = value;
}
export function clearSearchHistory() {
  epoch++;
  entries.clear();
  initializing.clear();
  storage = undefined;
}
export function subscribeSearch(scope: string, callback: () => void) {
  const set = listeners.get(scope) ?? new Set();
  set.add(callback);
  listeners.set(scope, set);
  return () => {
    set.delete(callback);
    if (!set.size) listeners.delete(scope);
  };
}
const emit = (scope: string) => listeners.get(scope)?.forEach((fn) => fn());
export function setSearchActive(value: boolean) {
  active = value;
  if (value) for (const scope of listeners.keys()) emit(scope);
}
const fields = (m: any) => ({
  id: m.id,
  body: m.body ?? "",
  filenames: (m.files ?? []).map((f: any) => f.name).join(" "),
});
async function create(value: Snapshot): Promise<Entry> {
  const index = new MiniSearch({
    fields: ["body", "filenames"],
    searchOptions: { prefix: true, combineWith: "AND" },
  });
  await index.addAllAsync(value.messages.map(fields), { chunkSize: 200 });
  return { ...value, index };
}
function merge(
  entry: Entry,
  messages: any[],
  removed: string[],
  scope: string,
) {
  const byId = new Map(entry.messages.map((m) => [m.id, m]));
  for (const id of removed) {
    if (byId.delete(id)) entry.index.discard(id);
  }
  for (const m of messages) {
    if (scopeGroups(scope) && !scopeGroups(scope)!.includes(m.groupId))
      continue;
    const old = byId.get(m.id);
    if (old && JSON.stringify(old) === JSON.stringify(m)) continue;
    if (old) entry.index.discard(m.id);
    if (m.expires && m.expires <= Date.now()) {
      byId.delete(m.id);
      continue;
    }
    byId.set(m.id, m);
    entry.index.add(fields(m));
  }
  entry.messages = [...byId.values()];
}
async function sync(
  entry: Entry,
  scope: string,
  request: Request,
  run: number,
) {
  for (let page = 0; page < 100; page++) {
    const delta = await request("/vault/changes?cursor=" + entry.cursor);
    if (run !== epoch || delta.id !== entry.id)
      throw Error("History session changed");
    if (delta.reset) throw Error("Search cache needs rebuilding");
    merge(entry, delta.messages, delta.removed, scope);
    entry.messages = entry.messages.map((m) => ({
      ...m,
      senderName: delta.names?.[m.sender] ?? m.senderName,
      groupName: delta.groups?.[m.groupId] ?? m.groupName,
    }));
    entry.cursor = delta.cursor;
    entry.revision = delta.revision;
    if (!delta.hasMore) return;
  }
  throw Error("History is still syncing. Try again shortly.");
}
function persist(scope: string, entry: Entry) {
  const target = storage;
  if (!target) return;
  const { id, revision, cursor, next, messages } = entry,
    signature =
      revision +
      ":" +
      cursor +
      ":" +
      JSON.stringify(next) +
      ":" +
      messages.length;
  if (persisted.get(entry) === signature) return;
  persisted.set(entry, signature);
  const task = (writes.get(scope) ?? Promise.resolve())
    .then(() => target.write(scope, { id, revision, cursor, next, messages }))
    .catch(() => {
      persisted.delete(entry);
    });
  writes.set(scope, task);
  void task.finally(() => {
    if (writes.get(scope) === task) writes.delete(scope);
  });
}
async function get(scope: string, request: Request): Promise<Entry> {
  const waiting = initializing.get(scope);
  if (waiting) return waiting;
  const run = epoch;
  const task = (async () => {
    const version = await request("/vault/revision");
    if (run !== epoch) throw Error("History session changed");
    let entry = entries.get(scope);
    if (!entry) {
      const saved = await storage?.read(scope).catch(() => undefined);
      if (run !== epoch) throw Error("History session changed");
      if (saved && saved.id === version.id && Array.isArray(saved.messages))
        entry = await create(saved);
    }
    if (entry && entry.id === version.id) {
      if (entry.revision !== version.revision) {
        // Serialize with background changes, but never wait for the full archive.
        if (entry.busy) await entry.busy;
        try {
          await sync(entry, scope, request, run);
        } catch (e) {
          if ((e as Error).message !== "Search cache needs rebuilding") throw e;
          entry = undefined;
        }
      }
    } else entry = undefined;
    if (!entry) {
      const page = await request(
        "/vault/search-page" + (scope ? "?" + searchScopeParams(scope) : ""),
      );
      if (run !== epoch || page.id !== version.id)
        throw Error("History session changed");
      entry = await create({
        id: page.id,
        revision: page.revision,
        cursor: page.cursor,
        next: page.next,
        messages: page.messages,
      });
    }
    if (run !== epoch) throw Error("History session changed");
    entries.set(scope, entry);
    while (entries.size > 4) {
      const oldest = [...entries.keys()].find(
        (k) => k !== scope && !listeners.has(k),
      );
      if (oldest === undefined) break;
      entries.delete(oldest);
    }
    return entry;
  })();
  initializing.set(scope, task);
  try {
    return await task;
  } catch (e) {
    if (run === epoch) entries.delete(scope);
    throw e;
  } finally {
    if (initializing.get(scope) === task) initializing.delete(scope);
  }
}
function extend(scope: string, entry: Entry, request: Request) {
  if (!active || entry.busy || !entry.next || !listeners.get(scope)?.size)
    return;
  const run = epoch;
  const task = (async () => {
    // Yield the first result before doing archive work.
    await new Promise((r) => setTimeout(r, 1000));
    if (
      !active ||
      run !== epoch ||
      entries.get(scope) !== entry ||
      !listeners.get(scope)?.size
    )
      return;
    const next = entry.next!;
    const page = await request(
      "/vault/search-page?limit=500&before=" +
        next.before +
        "&beforeId=" +
        encodeURIComponent(next.beforeId) +
        (scope ? "&" + searchScopeParams(scope) : ""),
    );
    if (run !== epoch || page.id !== entry.id || entries.get(scope) !== entry)
      return;
    merge(entry, page.messages, [], scope);
    entry.next = page.next;
    // Replay changes after the older page to prevent a concurrent deletion from
    // being reintroduced by that page. No query terms are sent to the backend.
    if (page.revision !== entry.revision)
      await sync(entry, scope, request, run);
    entry.error = undefined;
  })();
  entry.busy = task;
  void task
    .catch((e) => {
      if (run === epoch) {
        entry.error = (e as Error).message;
        entries.delete(scope);
      }
    })
    .finally(() => {
      entry.busy = undefined;
      if (run !== epoch) return;
      if (
        !entry.error &&
        (!active || !entry.next || !listeners.get(scope)?.size)
      )
        persist(scope, entry);
      emit(scope);
      if (!entry.error) extend(scope, entry, request);
    });
}
export async function searchHistoryQuery(path: string, request: Request) {
  const params = new URL(path, "https://local.invalid").searchParams;
  const requestedScope = searchScopeKey(
    params.get("group") ?? undefined,
    params.has("groups") ? JSON.parse(params.get("groups")!) : undefined,
  );
  const scope =
    requestedScope && entries.get("")?.next === null ? "" : requestedScope;
  const entry = await get(scope, request);
  const result = queryHistory(path, entry.messages, entry.index);
  extend(scope, entry, request);
  if (!entry.next) persist(scope, entry);
  return { ...result, indexing: !!entry.next, indexed: entry.messages.length };
}
// Prepare the encrypted index during idle foreground time, not on the first
// keystroke. The caller cancels on background/logout; each batch yields.
export function warmSearch(request: Request) {
  let stopped = false,
    unsubscribe: (() => void) | undefined;
  const timer = setTimeout(() => {
    if (stopped) return;
    unsubscribe = subscribeSearch("", () => {});
    void searchHistoryQuery("/search", request).catch(() => {});
  }, 5000);
  return () => {
    stopped = true;
    clearTimeout(timer);
    unsubscribe?.();
  };
}
