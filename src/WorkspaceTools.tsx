import { LoadingRows } from "./LoadingRows";
import { PairPhone } from "./PairPhone";
import { VaultRecovery } from "./VaultControls";
import { PrivateDownload, PrivateImage } from "./PrivateMedia";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@cosign/ui/Button";
import { TextField, TextAreaField } from "@cosign/ui/Field";
import { Avatar } from "./PersonAvatar";
import { StatusMessage } from "@cosign/ui/StatusMessage";
import { api, type Message, type Group } from "./api";
import { RichText, LinkPreviews, LinkCard } from "./RichMessage";
import { MessageMedia } from "./Media";
import { Icon } from "./Icons";
import { QuotedMessage } from "./MessageActions";
export type WorkspaceView =
  "chats" | "search" | "catch-up" | "people" | "saved" | "library" | "settings";
type ResultMessage = Message & {
  groupName: string;
  groupId: string;
  state?: string;
  due?: number | null;
  note?: string;
};
function Evidence({
  m,
  onJump,
  onSave,
  highlight,
  searchResult = false,
}: {
  m: ResultMessage;
  onJump: (id: string) => void;
  onSave?: () => void;
  highlight?: string;
  searchResult?: boolean;
}) {
  return (
    <article className={"evidence-row " + (searchResult ? "search-result" : "")}>
      <Avatar
        identity={m.sender} src={m.senderAvatar}
        name={m.senderName ?? "Signal member"}
        size={32}
        shape="rounded"
        fallback="person"
      />
      <div>
        <header>
          <strong>{m.senderName}</strong>
          <span>{m.groupName}</span>
          <time>
            {new Date(m.timestamp).toLocaleString([], {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })}
          </time>
        </header>
        <QuotedMessage message={m} onJump={onJump} />
        <RichText message={m} highlight={highlight} />
        {searchResult ? (!!m.photos?.length || !!m.files?.length) && (
          <div className="search-attachments">
            {!!m.photos?.length && <span><Icon name="image" />{m.photos.length} {m.photos.length === 1 ? "photo" : "photos"}</span>}
            {!!m.files?.length && <span><Icon name="file" />{m.files.length} {m.files.length === 1 ? "file" : "files"}</span>}
          </div>
        ) : <MessageMedia message={m} />}
        <footer>
          <Button
            variant="quietMuted"
            size="compact"
            onClick={() => onJump(m.id)}
            aria-label={searchResult ? "Jump to message" : "Open message"}
            title={searchResult ? "Jump to message" : "Open message"}
          >
            <Icon name="chat" />
            {searchResult && <span>Jump to message</span>}
          </Button>
          {onSave && (
            <Button variant="quietMuted" size="compact" onClick={onSave} aria-label={m.saved ? "Saved" : "Save for later"} title={m.saved ? "Saved" : "Save for later"}>
              <Icon name={m.saved ? "check" : "bookmark"} />
            </Button>
          )}
        </footer>
      </div>
    </article>
  );
}
export function WorkspaceTools({
  accountActions,
  onEditServer,
  view,
  query,
  onQuery,
  onClose,
  onJump,
  onDM,
  personId,
  onPerson,
  groups,
}: {
  accountActions?: ReactNode;
  onEditServer?: () => void;
  view: WorkspaceView;
  query: string;
  onQuery: (q: string) => void;
  onClose: () => void;
  onJump: (id: string) => void;
  onDM: (id: string) => void;
  personId: string;
  onPerson: (id: string) => void;
  groups: Group[];
}) {
  const [data, setData] = useState<any>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false),
    [revision, setRevision] = useState(0),
    [offset, setOffset] = useState(0),
    [kind, setKind] = useState("all"),
    [days, setDays] = useState(1);
  const refresh = () => setRevision((n) => n + 1);
  useEffect(() => {
    setOffset(0);
    setData(null);
    setError("");
  }, [view, query, kind, days, personId]);
  useEffect(() => {
    if (view === "chats" || view === "settings") { setLoading(false); return; }
    let active = true;
    setLoading(true);
    setError("");
    const timer = setTimeout(
      () => {
        const route =
          view === "search"
            ? "/search?q=" +
              encodeURIComponent(query) +
              "&offset=" +
              offset
            : view === "catch-up"
              ? "/catch-up?days=" + days
              : view === "people"
                ? personId
                  ? "/people/" + encodeURIComponent(personId)
                  : "/people?q=" + encodeURIComponent(query)
                : view === "saved"
                  ? "/saved"
                  : view === "library"
                    ? "/library?q=" +
                      encodeURIComponent(query) +
                      "&kind=" +
                      kind +
                      "&offset=" +
                      offset
                    : "/mcp/tokens";
        void api(route)
          .then((x) => {
            if (active) setData(x);
          })
          .catch((e) => active && setError(e.message))
          .finally(() => active && setLoading(false));
      },
      view === "search" || view === "people" || view === "library" ? 250 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    view,
    query,
    offset,
    kind,
    days,
    revision,
    personId,
  ]);
  useEffect(() => {
    if (loading || view === "settings" || view === "chats") return;
    const t = setInterval(() => { if (!document.hidden) refresh(); }, 15000);
    return () => clearInterval(t);
  }, [loading, view]);
  async function act(fn: () => Promise<void>) {
    setError("");
    try {
      await fn();
      refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function save(m: ResultMessage) {
    void act(async () => {
      await api("/saved/" + m.id, { state: "saved" }, "PUT");
    });
  }
  const titles: Record<string, string> = {
    search: "Search",
    "catch-up": "Catch up",
    people: "People",
    saved: "Follow-ups",
    library: "Library",
    settings: "Settings",
  };
  return (
    <div className={"tools-page tools-" + view}>
      {view !== "search" && <header className="tools-header">
        <div className="tools-title"><h2>{titles[view]}</h2></div>
        <Button variant="quietMuted" size="compact" onClick={onClose} className="tools-back"><Icon name="back" /> Back to chats</Button>
        {view === "people" && personId && (
          <Button
            variant="secondary"
            size="compact"
            onClick={() => onPerson("")}
          >
            All people
          </Button>
        )}
      </header>}
      <div className="tools-controls">
        {["search", "library", "people"].includes(view) && !personId && (
          <div className="tools-search-field"><Icon name="search" /><TextField appearance="plainSearch"
            label={
              view === "search"
                ? "Search all messages"
                : view === "library"
                  ? "Search library"
                  : "Find people"
            }
            labelHidden
            placeholder={
              view === "search"
                ? "Search messages"
                : view === "library"
                  ? "Find a link, file, or image"
                  : "Search names or shared channels"
            }
            value={query}
            onChange={(e) => onQuery(e.target.value)}
          />{query && <button className="search-clear" aria-label="Clear search" onClick={() => onQuery("")}>×</button>}</div>
        )}{" "}
        {view === "catch-up" && (
          <>
            <div className="tool-tabs">
              {[1, 7, 30].map((d) => (
                <Button
                  key={d}
                  variant={days === d ? "secondary" : "quietMuted"}
                  size="compact"
                  aria-pressed={days === d}
                  onClick={() => setDays(d)}
                >
                  {d === 1 ? "24 hours" : d + " days"}
                </Button>
              ))}
              <Button
                variant="quietMuted"
                size="compact"
                disabled={!data?.through || !data?.messages?.length}
                onClick={() =>
                  void act(async () => {
                    await api("/read", { through: data.through });
                  })
                }
              >
                Mark caught up
              </Button>
            </div>
            {data?.due > 0 && (
              <StatusMessage tone="warning">
                {data.due} follow-up{data.due === 1 ? " is" : "s are"} due.
              </StatusMessage>
            )}
          </>
        )}
        {view === "library" && (
          <div className="tool-tabs">
            {["all", "links", "files", "images", "audio", "video"].map((k) => (
              <Button
                key={k}
                size="compact"
                variant={kind === k ? "secondary" : "quietMuted"}
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
              >
                {k[0].toUpperCase() + k.slice(1)}
              </Button>
            ))}
          </div>
        )}
      </div>
      {error && <StatusMessage tone="danger">{error}</StatusMessage>}
      {(loading && !data) && (
        <>
        {(view === "search" || view === "library") && <p className="sidebar-empty">Preparing encrypted history on this device. The first load can take a moment.</p>}
        <LoadingRows label={view === "search" || view === "library" ? "Preparing encrypted history on this device. The first load can take a moment." : "Loading " + titles[view].toLowerCase()} kind={view} />
        </>
      )}
      <div className="tools-results">
        {view === "search" && data && (
          <>
            <p className="results-count">
              {data.total.toLocaleString()} {data.total === 1 ? "message" : "messages"}{query.trim() ? " found" : " in your history"}
            </p>
            {!data.messages.length && !loading && <div className="tools-empty"><Icon name="search" /><h3>No messages found</h3><p>Try another phrase or broaden your filters.</p></div>}
            {data.messages.map((m: ResultMessage) => (
              <Evidence
                key={m.id}
                m={m}
                onJump={onJump}
                onSave={() => save(m)}
                highlight={query.replace(/\b(?:from|in|after|before|has):(?:"[^"]*"|\S+)/gi, " ").trim()}
                searchResult
              />
            ))}
          </>
        )}
        {view === "catch-up" && data && (
          <>
            {data.truncated && (
              <StatusMessage>
                Showing the 500 newest unread messages.
              </StatusMessage>
            )}
            {!data.messages.length && !loading && (
              <div className="tools-empty"><Icon name="check" /><h3>You're all caught up</h3><p>New conversations will be waiting here.</p></div>
            )}
            {data.messages.map((m: ResultMessage) => (
              <Evidence
                key={m.id}
                m={m}
                onJump={onJump}
                onSave={() => save(m)}
              />
            ))}
          </>
        )}
        {view === "people" &&
          data &&
          (personId ? (
            <>
              <div className="person-context-header">
                <Avatar
                  src={
                    "/api/direct/avatar?recipient=" +
                    encodeURIComponent(personId)
                  }
                  identity={personId} name={data.name}
                  size={64}
                  shape="rounded"
                  fallback="person"
                  priority
                />
                <div>
                  <h3>{data.name}</h3>
                  <Button
                    size="compact"
                    variant="secondary"
                    onClick={() => onDM(personId)}
                  >
                    Message on Signal
                  </Button>
                </div>
              </div>
                <h3 className="context-section">Shared context</h3>
              {data.messages?.map((m: ResultMessage) => (
                <Evidence
                  key={m.id}
                  m={m}
                  onJump={onJump}
                  onSave={() => save(m)}
                />
              ))}
            </>
          ) : (
            <><p className="results-count">{Array.isArray(data) ? data.length : 0} people across your servers</p><div className="people-grid">
              {Array.isArray(data) && !data.length && <div className="tools-empty"><Icon name="group" /><h3>No people found</h3><p>Try another name or channel.</p></div>}
              {Array.isArray(data) &&
                data.map((p: any) => (
                  <Button
                    key={p.id}
                    variant="quietPlain"
                    size="media"
                    className="person-card"
                    onClick={() => onPerson(p.id)}
                  >
                    <Avatar
                      identity={p.id} src={p.avatar}
                      name={p.name}
                      size={40}
                      shape="rounded"
                      fallback="person"
                      priority
                    />
                    <span>
                      <strong>{p.name}</strong>
                      <small>
                        {p.channels.map((c: any) => c.name).join("  -  ")}
                      </small>

                    </span><Icon name="chevron" className="person-chevron" />
                  </Button>
                ))}
            </div></>
          ))}
        {view === "saved" && Array.isArray(data) && (
          <>
            {!data.length && !loading && (
              <div className="tools-empty"><Icon name="bookmark" /><h3>A place for your next steps</h3><p>Save a message to set a reminder or keep track of a reply.</p></div>
            )}
            {data.map((m: ResultMessage) => (
              <SavedItem
                key={m.id}
                message={m}
                onJump={onJump}
                onChange={refresh}
                onError={setError}
              />
            ))}
          </>
        )}
        {view === "library" && data && (
          <>
            <p className="results-count">
              {data.total.toLocaleString()} resources
              {data.truncated
                ? "  -  showing resources from the newest 10,000 matching messages"
                : ""}
            </p>
            {!data.items.length && !loading && <div className="tools-empty"><Icon name="file" /><h3>Nothing here yet</h3><p>Links and files from your conversations appear here.</p></div>}
            {data.items.map((r: any) => (
              <article className={"resource-row resource-" + r.kind} key={r.id}>
                {r.kind === "images" ? <PrivateDownload href={r.url} download={r.title} className="resource-thumbnail"><PrivateImage src={r.url} alt={r.title} loading="lazy" /></PrivateDownload> : <span className="resource-type" aria-label={r.kind}><Icon name={r.kind === "links" ? "link" : "file"} /></span>}
                <div>
                  {r.kind === "links" ? <LinkCard messageId={r.sources[0]?.id ?? ""} preview={{ url: r.url, title: r.title === r.url ? undefined : r.title, description: r.description, image: r.image }} /> : <><PrivateDownload
                    href={r.url}
                    target={r.kind === "links" ? "_blank" : undefined}
                    rel="noopener noreferrer"
                    download={r.kind !== "links" ? r.title : undefined}
                  >
                    {r.title}
                  </PrivateDownload>
                  <p>
                    {r.description ||
                      (r.kind === "links"
                        ? new URL(r.url).hostname
                        : Math.max(1, Math.round(r.size / 1024)) + " KB")}
                  </p></>}
                  <div className="resource-sources">
                    {r.sources.slice(0, 3).map((s: any) => (
                      <Button
                        key={s.id}
                        size="compact"
                        variant="quietMuted"
                        onClick={() => onJump(s.id)}
                      >
                        {s.senderName} - {s.groupName}
                      </Button>
                    ))}
                    {r.count > 1 && <small>Shared {r.count} times</small>}
                  </div>
                </div>
              </article>
            ))}
          </>
        )}
        {view === "settings" && (
          <>
            <div className="settings-layout">
              <section className="settings-group"><h3>Your server</h3>
                {onEditServer && <button className="settings-action-row" aria-label="Edit server" onClick={onEditServer}><span className="settings-row-icon"><Icon name="group" /></span><span><strong>Edit server</strong><small>Name, icon and channels</small></span><Icon name="chevron" /></button>}
              </section>
              <section className="settings-group"><h3>Devices and security</h3>
                <details className="settings-disclosure"><summary><span className="settings-row-icon"><Icon name="link" /></span><span><strong>Connect your phone</strong><small>Pair with your existing account</small></span></summary><PairPhone /></details>
                <details className="settings-disclosure"><summary><span className="settings-row-icon"><Icon name="lock" /></span><span><strong>Recovery key</strong><small>Keep a backup of your encrypted history</small></span></summary><VaultRecovery /></details>
              </section>
              {accountActions && <section className="settings-group"><h3>This device</h3><div className="settings-device-actions">{accountActions}</div></section>}
              <p className="settings-privacy-note"><Icon name="lock" /> History is encrypted. Search stays on this device.</p>
            </div>
          </>
        )}
      </div>
      {(view === "search" || view === "library") && data && (data.hasMore || offset > 0) && (
        <div className="tool-pagination">
          <Button
            variant="secondary"
            size="compact"
            disabled={offset === 0 || loading}
            onClick={() => setOffset(Math.max(0, offset - 50))}
          >
            Previous
          </Button>
          <span>Page {Math.floor(offset / 50) + 1}</span>
          <Button
            variant="secondary"
            size="compact"
            disabled={!data.hasMore || loading}
            onClick={() => setOffset(offset + 50)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
function SavedItem({
  message: m,
  onJump,
  onChange,
  onError,
}: {
  message: ResultMessage;
  onJump: (id: string) => void;
  onChange: () => void;
  onError: (s: string) => void;
}) {
  const [note, setNote] = useState(m.note ?? ""),
    [due, setDue] = useState(
      m.due
        ? new Date(m.due - new Date(m.due).getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 16)
        : "",
    ),
    [busy, setBusy] = useState(false);
  async function save(state: string) {
    setBusy(true);
    try {
      await api(
        "/saved/" + m.id,
        { state, note, due: due ? new Date(due).getTime() : null },
        "PUT",
      );
      onChange();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={"saved-item " + (m.state === "done" ? "is-done" : "")}>
      <div className="saved-state">
        {m.state === "waiting"
          ? "Waiting for a reply"
          : m.state === "done"
            ? "Done"
            : "Saved"}
        {m.due && m.due <= Date.now() && m.state !== "done" && (
          <span>Reminder due</span>
        )}
      </div>
      <Evidence m={m} onJump={onJump} />
      <div className="saved-editor">
        <TextField
          label="Private note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={1000}
        />
        <TextField
          label="Remind me"
          type="datetime-local"
          value={due}
          onChange={(e) => setDue(e.target.value)}
        />
      </div>
      <div className="saved-buttons">
        <Button
          size="compact"
          variant="secondary"
          disabled={busy}
          onClick={() => void save("saved")}
        >
          Save reminder
        </Button>
        <Button
          size="compact"
          variant="quietMuted"
          disabled={busy}
          onClick={() => void save("waiting")}
        >
          Waiting for reply
        </Button>
        <Button
          size="compact"
          variant="quietMuted"
          disabled={busy}
          onClick={() => void save(m.state === "done" ? "saved" : "done")}
        >
          {m.state === "done" ? "Reopen" : "Done"}
        </Button>
        <Button
          size="compact"
          variant="quietMuted"
          disabled={busy}
          onClick={() =>
            void api("/saved/" + m.id, undefined, "DELETE")
              .then(onChange)
              .catch((e) => onError(e.message))
          }
        >
          Remove
        </Button>
      </div>
    </section>
  );
}
