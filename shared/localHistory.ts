import MiniSearch from "minisearch";

let snapshot:
  | { id: string; revision: string; cursor?: number; messages: any[] }
  | undefined;
let pending: Promise<any[]> | undefined;
let generation = 0;
let indexedMessages: any[] | undefined, searchIndex: MiniSearch | undefined;
export function clearLocalHistory() {
  snapshot = undefined;
  pending = undefined;
  indexedMessages = undefined;
  searchIndex = undefined;
  ++generation;
}
async function history(request: (path: string) => Promise<any>) {
  if (pending) return pending;
  const epoch = generation;
  const load = (async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const version = await request("/vault/revision");
      if (epoch !== generation) throw Error("History session changed");
      if (
        snapshot &&
        snapshot.id === version.id &&
        snapshot.revision === version.revision
      )
        return snapshot.messages;
      let all: any[] =
        snapshot &&
        snapshot.id === version.id &&
        typeof snapshot.cursor === "number" &&
        typeof version.cursor === "number"
          ? [...snapshot.messages]
          : [];
      const incremental = all.length > 0;
      const fromCursor = incremental ? snapshot!.cursor : version.cursor;
      let cursor: string | null = "";
      if (!incremental)
        do {
          if (epoch !== generation) throw Error("History session changed");
          const page = await request(
            "/vault/messages?after=" + encodeURIComponent(cursor ?? ""),
          );
          if (!Array.isArray(page.messages))
            throw Error("Encrypted history is unavailable");
          all.push(...page.messages);
          cursor = page.next;
        } while (cursor);
      if (typeof fromCursor === "number") {
        let changeCursor = fromCursor;
        const byId = new Map(all.map((m) => [m.id, m]));
        let reset = false;
        for (let page = 0; page < 100; page++) {
          const delta = await request("/vault/changes?cursor=" + changeCursor);
          if (epoch !== generation || delta.id !== version.id)
            throw Error("History session changed");
          if (delta.reset) {
            snapshot = undefined;
            reset = true;
            break;
          }
          for (const id of delta.removed) byId.delete(id);
          for (const m of delta.messages) byId.set(m.id, m);
          changeCursor = delta.cursor;
          if (!delta.hasMore) {
            all = [...byId.values()].map((m) => ({
              ...m,
              senderName: delta.names?.[m.sender] ?? m.senderName,
              groupName:
                delta.groups?.[m.groupId] ?? m.groupName ?? "Direct message",
            }));
            snapshot = {
              id: delta.id,
              revision: delta.revision,
              cursor: changeCursor,
              messages: all,
            };
            return all;
          }
        }
        if (reset) continue;
        throw Error("History is still syncing. Please try again shortly.");
      }
      const checked = await request("/vault/revision");
      if (epoch !== generation) throw Error("History session changed");
      if (checked.id === version.id && checked.revision === version.revision) {
        snapshot = { ...version, messages: all };
        return all;
      }
    }
    throw Error("History is changing. Please try again shortly.");
  })();
  pending = load;
  try {
    return await load;
  } catch (e) {
    if (epoch === generation) clearLocalHistory();
    throw e;
  } finally {
    if (pending === load) pending = undefined;
  }
}
// Memory-only history. Validate authorization and revision before every use.
// Neither decrypted history nor the index is written to persistent storage.
export async function localHistoryQuery(
  path: string,
  request: (path: string) => Promise<any>,
) {
  return queryHistory(path, await history(request));
}
export function queryHistory(
  path: string,
  all: any[],
  providedIndex?: MiniSearch,
) {
  const url = new URL(path, "https://local.invalid");
  const scope = url.searchParams.get("group");
  const scopes = url.searchParams.has("groups")
    ? new Set<string>(JSON.parse(url.searchParams.get("groups")!))
    : undefined;
  const messages = all
    .filter(
      (m) =>
        (!m.expires || m.expires > Date.now()) &&
        (!scope || m.groupId === scope) &&
        (!scopes || scopes.has(m.groupId)),
    )
    .sort((a, b) => b.timestamp - a.timestamp);
  const q = url.searchParams.get("q") ?? "";
  const offset = Math.max(0, Number(url.searchParams.get("offset")) || 0);
  if (url.pathname === "/library") {
    const resources = new Map<string, any>();
    const add = (key: string, item: any, m: any) => {
      const old = resources.get(key);
      if (old) {
        old.count++;
        if (!old.sources.some((s: any) => s.id === m.id)) old.sources.push(m);
      } else resources.set(key, { id: key, ...item, sources: [m], count: 1 });
    };
    for (const m of messages) {
      const links = new Map<string, any>(
        (m.previews ?? []).map((p: any) => [p.url, p]),
      );
      for (const found of m.body.matchAll(/https?:\/\/[^\s<>]+/g)) {
        const link = found[0].replace(/[.,!?;:)]+$/, "");
        if (!links.has(link)) links.set(link, { url: link, title: link });
      }
      for (const p of links.values())
        add("link:" + p.url, { ...p, kind: "links" }, m);
      for (const f of m.files ?? [])
        add(
          "file:" + f.id,
          {
            ...f,
            title: f.name,
            kind: f.mime.startsWith("image/")
              ? "images"
              : f.mime.startsWith("audio/")
                ? "audio"
                : f.mime.startsWith("video/")
                  ? "video"
                  : "files",
          },
          m,
        );
    }
    const kind = url.searchParams.get("kind") ?? "all";
    const items = [...resources.values()].filter(
      (r) =>
        (kind === "all" ||
          r.kind === kind ||
          (kind === "files" && r.kind !== "links")) &&
        (!q ||
          [
            r.title,
            r.url,
            r.description,
            ...r.sources.map((s: any) => s.senderName + " " + s.groupName),
          ]
            .join(" ")
            .toLowerCase()
            .includes(q.toLowerCase())),
    );
    return {
      items: items.slice(offset, offset + 50),
      total: items.length,
      hasMore: offset + 50 < items.length,
    };
  }
  const filters: Record<string, string> = {};
  const words: string[] = [];
  for (const m of q.matchAll(
    /(?:(from|in|after|before|has):)?("[^"]*"|\S+)/g,
  )) {
    if (m[1]) filters[m[1]] = m[2].replace(/^"|"$/g, "");
    else words.push(m[2]);
  }
  for (const field of ["after", "before"])
    if (filters[field] && !Number.isFinite(Date.parse(filters[field])))
      throw Error("Use dates such as after:2026-10-01");
  let filtered = messages.filter(
    (m) =>
      (!filters.from ||
        [m.sender, m.senderName]
          .join(" ")
          .toLowerCase()
          .includes(filters.from.toLowerCase())) &&
      (!filters.in ||
        [m.groupId, m.groupName]
          .join(" ")
          .toLowerCase()
          .includes(filters.in.toLowerCase())) &&
      (!filters.after || m.timestamp >= Date.parse(filters.after)) &&
      (!filters.before || m.timestamp < Date.parse(filters.before)) &&
      (filters.has !== "file" || m.files?.length) &&
      (filters.has !== "link" || /https?:\/\//.test(m.body)),
  );
  if (words.length) {
    if (!providedIndex && (indexedMessages !== all || !searchIndex)) {
      searchIndex = new MiniSearch({
        fields: ["body", "filenames"],
        searchOptions: { prefix: true, combineWith: "AND" },
      });
      searchIndex.addAll(
        all.map((m) => ({
          id: m.id,
          body: m.body,
          filenames: (m.files ?? []).map((f: any) => f.name).join(" "),
        })),
      );
      indexedMessages = all;
    }
    const ids = new Set(
      (providedIndex ?? searchIndex!)
        .search(words.join(" ").replaceAll('"', ""))
        .map((r) => r.id),
    );
    filtered = filtered.filter(
      (m) =>
        ids.has(m.id) &&
        words
          .filter((w) => w.startsWith('"'))
          .every((w) =>
            (m.body + " " + (m.files ?? []).map((f: any) => f.name).join(" "))
              .toLowerCase()
              .includes(w.slice(1, -1).toLowerCase()),
          ),
    );
  }
  return {
    messages: filtered.slice(offset, offset + 50),
    total: filtered.length,
    hasMore: offset + 50 < filtered.length,
  };
}
