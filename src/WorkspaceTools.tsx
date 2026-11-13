import { LoadingRows } from "./LoadingRows";
import { useEffect, useState } from "react";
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
}: {
  m: ResultMessage;
  onJump: (id: string) => void;
  onSave?: () => void;
}) {
  return (
    <article className="evidence-row">
      <Avatar
        identity={m.sender} src={m.senderAvatar}
        name={m.senderName ?? "Signal member"}
        size={32}
        shape="rounded"
        fallback="person"
        priority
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
        <RichText message={m} />
        <MessageMedia message={m} />
        <footer>
          <Button
            variant="quietMuted"
            size="compact"
            onClick={() => onJump(m.id)}
            aria-label="Open message"
            title="Open message"
          >
            <Icon name="chat" />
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
    [days, setDays] = useState(1),
    [answer, setAnswer] = useState<any>(null),
    [thinking, setThinking] = useState(false),
    [aiSettings, setAI] = useState<any>(null),
    [token, setToken] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filterGroup, setFilterGroup] = useState(""),
    [filterSender, setFilterSender] = useState("");
  const refresh = () => setRevision((n) => n + 1);
  useEffect(() => {
    let active = true;
    void api("/ai/settings")
      .then((x) => active && setAI(x))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [view]);
  useEffect(() => {
    setOffset(0);
    setData(null);
    setAnswer(null);
    setError("");
    setToken("");
  }, [view, query, kind, days, personId, filterGroup, filterSender]);
  useEffect(() => {
    if (view === "chats") return;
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
              offset +
              (filterGroup ? "&group=" + encodeURIComponent(filterGroup) : "") +
              (filterSender
                ? "&sender=" + encodeURIComponent(filterSender)
                : "")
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
    filterGroup,
    filterSender,
  ]);
  useEffect(() => {
    const t = setInterval(refresh, 15000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!answer?.id) return;
    let active = true;
    const t = setInterval(() => {
      void api("/ai/results/" + answer.id).catch(() => {
        if (active) {
          setAnswer(null);
          setError(
            "That answer expired or its sources changed. Generate it again.",
          );
        }
      });
    }, 5000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [answer?.id]);
  async function act(fn: () => Promise<void>) {
    setError("");
    try {
      await fn();
      refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function ask() {
    setThinking(true);
    setAnswer(null);
    await act(async () => {
      const result = await api("/ai/answer", {
        kind:
          view === "people"
            ? "person"
            : view === "catch-up"
              ? "catch-up"
              : "search",
        q: query,
        person: personId || undefined,
        days,
        group: filterGroup || undefined,
        sender: filterSender || undefined,
      });
      setAnswer(result);
    });
    setThinking(false);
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
  const aiControl = (
    <div className="ai-control" data-enabled={Boolean(aiSettings?.enabled)}>
      {aiSettings?.enabled ? (
        <Button
          variant="quietMuted"
          size="compact"
          disabled={
            thinking ||
            !aiSettings?.configured ||
            (view === "search" && !query.trim())
          }
          onClick={() => void ask()}
        >
          {thinking
            ? "Luna is reading..."
            : view === "catch-up"
              ? "Summarize with Luna"
              : view === "people"
                ? "Summarize context"
                : "Ask Luna"}
        </Button>
      ) : (
        <Button
          variant="secondary"
          size="compact"
          onClick={() =>
            void act(async () => {
              const x = await api("/ai/settings", { enabled: true }, "PUT");
              setAI({ ...aiSettings, ...x });
            })
          }
        >
          Enable Luna
        </Button>
      )}
      <span>
        {aiSettings?.enabled
          ? "Answers cite your retained messages."
          : "Enabling sends relevant message excerpts to OpenAI when you ask."}
      </span>
    </div>
  );
  return (
    <div className={"tools-page tools-" + view}>
      <header className="tools-header">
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
      </header>
      <div className="tools-controls">
        {["search", "library", "people"].includes(view) && !personId && (
          <div className="tools-search-field"><Icon name="search" /><TextField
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
                ? "Search messages or ask a question"
                : view === "library"
                  ? "Find a link, file, or image"
                  : "Search names or shared channels"
            }
            value={query}
            onChange={(e) => onQuery(e.target.value)}
          /></div>
        )}{" "}
        {view === "search" && (
          <>
            <div className="search-actions"><Button variant="quietMuted" size="compact" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(v => !v)}><Icon name="settings" />Filters{filterGroup || filterSender ? " (active)" : ""}</Button>{aiControl}</div>
            {filtersOpen && <div className="search-filter-panel"><div className="tool-filters">
              <TextField
                label="Channel or DM"
                placeholder="All conversations"
                value={filterGroup}
                onChange={(e) => setFilterGroup(e.target.value)}
              />
              <TextField
                label="Person"
                placeholder="Anyone"
                value={filterSender}
                onChange={(e) => setFilterSender(e.target.value)}
              />
            </div><p className="search-help">Try <code>from:"Maya"</code>, <code>in:"Builders"</code>, <code>after:2026-10-01</code>, <code>has:file</code> or <code>has:link</code>.</p></div>}
          </>
        )}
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
                    setAnswer(null);
                  })
                }
              >
                Mark caught up
              </Button>
            </div>
            {aiControl}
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
      {((loading && !data) || (view === "settings" && !aiSettings)) && (
        <LoadingRows label={"Loading " + titles[view].toLowerCase()} kind={view} />
      )}
      {thinking && <LoadingRows label="Luna is reading" count={2} />}
      {answer && (
        <section className="ai-answer">
          <header>
            <h3>Luna</h3>
            <Button
              variant="quietMuted"
              size="compact"
              onClick={() => setAnswer(null)}
            >
              Dismiss
            </Button>
          </header>
          {answer.items.map((item: any, i: number) => (
            <div key={i}>
              <p>{item.text}</p>
              <div className="answer-sources">
                {item.sourceIds.map((id: string, j: number) => (
                  <Button
                    key={id}
                    variant="quietMuted"
                    size="compact"
                    onClick={() => onJump(id)}
                  >
                    {answer.sources.find((s: any) => s.id === id)?.senderName ??
                      "Source"}{" "}
                    - {j + 1}
                  </Button>
                ))}
              </div>
            </div>
          ))}
          <small>{answer.notice}</small>
        </section>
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
              {aiControl}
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
            <><p className="results-count">{Array.isArray(data) ? data.length : 0} people in your selected conversations</p><div className="people-grid">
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
              <article className="resource-row" key={r.id}>
                <span className="resource-type" aria-label={r.kind}><Icon name={r.kind === "links" ? "link" : r.kind === "images" ? "image" : "file"} /></span>
                <div>
                  {r.kind === "links" ? <LinkCard messageId={r.sources[0]?.id ?? ""} preview={{ url: r.url, title: r.title === r.url ? undefined : r.title, description: r.description }} /> : <><a
                    href={r.url}
                    target={r.kind === "links" ? "_blank" : undefined}
                    rel="noopener noreferrer"
                    download={r.kind !== "links" ? r.title : undefined}
                  >
                    {r.title}
                  </a>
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
        {view === "settings" && data && aiSettings && (
          <>
            <section className="settings-section">
              <h3>Luna</h3>
              <p>
                Relevant message excerpts are sent to OpenAI only when you
                request an answer or summary. Search, saved messages, and the
                library work without AI.
              </p>
              <Button
                variant="secondary"
                size="compact"
                onClick={() =>
                  void act(async () => {
                    const x = await api(
                      "/ai/settings",
                      { enabled: !aiSettings?.enabled },
                      "PUT",
                    );
                    setAI({ ...aiSettings, ...x });
                    setAnswer(null);
                  })
                }
              >
                {aiSettings?.enabled ? "Disable Luna" : "Enable Luna"}
              </Button>
              <p className="settings-note">
                Model: {aiSettings?.model ?? "gpt-5.6-luna"}
              </p>
            </section>
            <section className="settings-section">
              <h3>Connect your assistant</h3>
              <p>
                The read-only MCP can search your selected conversations and
                read context. Tokens expire after 30 days and can be revoked
                here.
              </p>
              <Button
                size="compact"
                onClick={() =>
                  void act(async () => {
                    const x = await api("/mcp/tokens", {
                      label: "My assistant",
                    });
                    setToken(x.token);
                  })
                }
              >
                Create MCP token
              </Button>
              {token && (
                <div className="mcp-config">
                  <TextAreaField
                    label="MCP connection"
                    rows={6}
                    readOnly
                    value={JSON.stringify(
                      {
                        url: location.origin + "/api/mcp",
                        headers: { Authorization: "Bearer " + token },
                      },
                      null,
                      2,
                    )}
                  />
                  <Button
                    variant="secondary"
                    size="compact"
                    onClick={() =>
                      void navigator.clipboard
                        .writeText(
                          JSON.stringify(
                            {
                              url: location.origin + "/api/mcp",
                              headers: { Authorization: "Bearer " + token },
                            },
                            null,
                            2,
                          ),
                        )
                        .catch(() =>
                          setError("Select the connection text to copy it."),
                        )
                    }
                  >
                    Copy connection
                  </Button>
                  <p>Copy this now. The token is only shown once.</p>
                </div>
              )}
              {Array.isArray(data) &&
                data.map((t: any) => (
                  <div className="token-row" key={t.id}>
                    <span>
                      {t.label} - expires{" "}
                      {new Date(t.expires).toLocaleDateString()}
                    </span>
                    <Button
                      variant="quietMuted"
                      size="compact"
                      onClick={() =>
                        void act(async () => {
                          await api("/mcp/tokens/" + t.id, undefined, "DELETE");
                          setToken("");
                        })
                      }
                    >
                      Revoke
                    </Button>
                  </div>
                ))}
            </section>
            <section className="settings-section">
              <h3>Shared profile pictures</h3>
              <p>
                Backend-managed pictures follow each person's stable Signal ID
                across Coslack sessions. Signal pictures are used when no shared
                picture is set.
              </p>
            </section>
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
