import { GroupPicture, Photos } from "./Media";
import { Avatar } from "@cosign/ui/Avatar";
import { Button } from "@cosign/ui/Button";
import { CheckboxField, TextAreaField, TextField } from "@cosign/ui/Field";
import { StatusMessage } from "@cosign/ui/StatusMessage";
import { CosignLoader } from "@cosign/ui/CosignLoader";
import { useEffect, useRef, useState } from "react";
import type { Group, Message } from "./api";
import { Icon } from "./Icons";
export function ConnectView({
  link,
  busy,
  onConnect,
}: {
  link?: { status: string; qr?: string; error?: string };
  busy: boolean;
  onConnect: () => void;
}) {
  const waiting = link?.status === "waiting";
  return (
    <main className="connect-page">
      <section className="connect-panel">
        <CosignLoader size={48} settled={!busy} />
        <h1>{waiting ? "Link this device" : "Connect Signal"}</h1>
        {waiting ? (
          <>
            <div className="qr-frame">
              <img
                src={link.qr}
                alt="Signal linking QR code"
                width={240}
                height={240}
              />
            </div>
            <ol className="link-steps">
              <li>Open Signal on your phone.</li>
              <li>
                Go to <strong>Settings → Linked devices</strong>.
              </li>
              <li>
                Tap <strong>Link new device</strong> and scan this code.
              </li>
            </ol>
            <p className="connection-status">
              <span className="status-dot" />
              Waiting for Signal
            </p>
          </>
        ) : (
          <>
            <p className="connect-description">
              Bring the Signal chats you choose into Cosign Bridge.
            </p>
            <Button
              size="comfortableRounded"
              pending={busy}
              successFeedback={false}
              onClick={onConnect}
              className="connect-action"
            >
              {link?.status === "error"
                ? "Generate a new QR code"
                : "Connect Signal"}
            </Button>
            <p className="connect-note">No separate account or password.</p>
          </>
        )}
        {link?.error && (
          <StatusMessage tone="danger">{link.error}</StatusMessage>
        )}
        <details className="privacy-note">
          <summary>How your messages are handled</summary>
          <p>
            Connecting lets this server act as a linked Signal device and
            decrypt incoming messages. Text and supported photos from your
            selected chats are saved. Signal temporarily downloads attachments
            before filtering; other attachments are deleted after processing.
            Signal account metadata remains on the server.
          </p>
          <p>
            Each device keeps a private session. You can revoke the bridge in
            Signal’s Linked devices settings.
          </p>
        </details>
      </section>
    </main>
  );
}
export function ChooseChats({
  groups,
  busy,
  onSave,
  onBack,
}: {
  groups: Group[];
  busy: boolean;
  onSave: (ids: string[]) => void;
  onBack?: () => void;
}) {
  const [selected, setSelected] = useState(
      () => new Set(groups.filter((g) => g.allowed).map((g) => g.id)),
    ),
    [query, setQuery] = useState("");
  return (
    <main className="choose-page">
      <section className="choose-panel">
        <div className="section-heading">
          <h1>Choose your chats</h1>
          {onBack && (
            <Button variant="quietMuted" size="compact" onClick={onBack}>
              Cancel
            </Button>
          )}
        </div>
        <p className="selection-help">
          Only these chats will appear in your inbox.
        </p>
        <TextField
          label="Search Signal chats"
          labelHidden
          appearance="box"
          placeholder="Search chats"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="chat-choices">
          {groups
            .filter((g) => g.name.toLowerCase().includes(query.toLowerCase()))
            .map((g) => (
              <div key={g.id} className="chat-choice">
                <GroupPicture src={g.avatar} />
                <CheckboxField
                  label={g.name}
                  appearance="plain"
                  checked={selected.has(g.id)}
                  onChange={(e) =>
                    setSelected((old) => {
                      const next = new Set(old);
                      e.target.checked ? next.add(g.id) : next.delete(g.id);
                      return next;
                    })
                  }
                />
              </div>
            ))}
          {!groups.length && (
            <StatusMessage bordered={false}>
              No Signal groups found yet. They may take a moment to sync.
            </StatusMessage>
          )}
        </div>
        <div className="selection-footer">
          <span>{selected.size} selected</span>
          <Button
            size="comfortableRounded"
            pending={busy}
            successFeedback={false}
            onClick={() => onSave([...selected])}
          >
            Open inbox
          </Button>
        </div>
      </section>
    </main>
  );
}
const messageDay = (timestamp: number) =>
  new Date(timestamp).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
export function InboxView({
  groups,
  selected,
  messages,
  busy,
  onSelect,
  onManage,
  onSend,
  hasOlder = false,
  onOlder,
}: {
  groups: Group[];
  selected: string;
  messages: Message[];
  busy: boolean;
  onSelect: (id: string) => void;
  onManage: () => void;
  onSend: (body: string, requestId: string) => Promise<void>;
  hasOlder?: boolean;
  onOlder?: () => Promise<void>;
}) {
  const [query, setQuery] = useState(""),
    [drafts, setDrafts] = useState<Record<string, string>>({}),
    [mobileDetail, setMobileDetail] = useState(false);
  const scroll = useRef<HTMLDivElement>(null),
    nearBottom = useRef(true),
    lastGroup = useRef("");
  const pendingRequest = useRef<{
    body: string;
    group: string;
    id: string;
  } | null>(null);
  const group = groups.find((g) => g.id === selected);
  const body = drafts[selected] ?? "";
  useEffect(() => {
    const el = scroll.current;
    if (el && (lastGroup.current !== selected || nearBottom.current))
      el.scrollTop = el.scrollHeight;
    lastGroup.current = selected;
  }, [selected, messages]);
  async function send() {
    const draft = body.trim();
    if (!draft || busy) return;
    const request =
      pendingRequest.current?.body === draft &&
      pendingRequest.current.group === selected
        ? pendingRequest.current
        : { body: draft, group: selected, id: crypto.randomUUID() };
    pendingRequest.current = request;
    await onSend(draft, request.id);
    pendingRequest.current = null;
    setDrafts((d) => ({ ...d, [request.group]: "" }));
  }
  return (
    <main className={"workspace " + (mobileDetail ? "show-detail" : "")}>
      <aside className="conversation-list" aria-label="Conversations">
        <div className="list-heading">
          <h1>Chats</h1>
          <Button
            variant="quietMutedSurface"
            size="compactIcon"
            aria-label="Choose chats"
            onClick={onManage}
          >
            <Icon name="settings" />
          </Button>
        </div>
        <div className="search-chats">
          <TextField
            label="Search chats"
            labelHidden
            appearance="box"
            placeholder="Search chats"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <nav className="conversation-rows">
          {groups
            .filter((g) => g.name.toLowerCase().includes(query.toLowerCase()))
            .map((g) => (
              <Button
                key={g.id}
                variant="quietPlain"
                size="media"
                className={
                  "conversation-row " + (g.id === selected ? "is-selected" : "")
                }
                aria-current={g.id === selected ? "page" : undefined}
                onClick={() => {
                  onSelect(g.id);
                  setMobileDetail(true);
                }}
              >
                <GroupPicture src={g.avatar} />
                <span className="conversation-copy">
                  <span className="conversation-title">{g.name}</span>
                  <span className="conversation-preview">
                    {g.preview || "No messages yet"}
                  </span>
                </span>
                {g.updated && (
                  <time className="conversation-time">
                    {new Date(g.updated).toLocaleTimeString([], {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </time>
                )}
              </Button>
            ))}
        </nav>
        <div className="list-footer">
          <Icon name="phone" />
          <span>Connected to Signal</span>
        </div>
      </aside>
      <section
        className="conversation-detail"
        aria-label={group?.name ?? "Conversation"}
      >
        {group ? (
          <>
            <header className="conversation-header">
              <Button
                className="back-to-chats"
                variant="quietMuted"
                size="compactIcon"
                aria-label="Back to chats"
                onClick={() => setMobileDetail(false)}
              >
                <Icon name="back" />
              </Button>
              <GroupPicture src={group.avatar} small />
              <h2>{group.name}</h2>
              <Button
                variant="quietMutedSurface"
                size="compactIcon"
                aria-label="Manage chats"
                onClick={onManage}
              >
                <Icon name="settings" />
              </Button>
            </header>
            <div
              className="message-list"
              onLoadCapture={() => {
                const el = scroll.current;
                if (el && nearBottom.current) el.scrollTop = el.scrollHeight;
              }}
              ref={scroll}
              onScroll={() => {
                const el = scroll.current;
                if (el)
                  nearBottom.current =
                    el.scrollHeight - el.scrollTop - el.clientHeight < 100;
              }}
              role="log"
              aria-live="polite"
            >
              {hasOlder && onOlder && (
                <Button
                  variant="quietMuted"
                  size="compact"
                  disabled={busy}
                  onClick={() => {
                    const el = scroll.current,
                      height = el?.scrollHeight ?? 0,
                      top = el?.scrollTop ?? 0;
                    nearBottom.current = false;
                    void onOlder()
                      .then(() =>
                        requestAnimationFrame(() => {
                          if (el) el.scrollTop = top + el.scrollHeight - height;
                        }),
                      )
                      .catch(() => {});
                  }}
                >
                  Load older messages
                </Button>
              )}
              {!messages.length ? (
                <div className="empty-conversation">
                  <Icon name="chat" width={28} height={28} />
                  <p>No messages yet</p>
                  <span>New messages from this chat will appear here.</span>
                </div>
              ) : (
                messages.map((m, i) => (
                  <div key={m.id}>
                    {(i === 0 ||
                      messageDay(m.timestamp) !==
                        messageDay(messages[i - 1].timestamp)) && (
                      <div className="date-divider">
                        <span>{messageDay(m.timestamp)}</span>
                      </div>
                    )}
                    <article
                      className={"message " + (m.outgoing ? "outgoing" : "")}
                    >
                      <div className="message-content">
                        <div className="message-meta">
                          <Avatar
                            priority
                            src={m.senderAvatar}
                            name={m.senderName ?? "Signal member"}
                            size={24}
                          />
                          <strong>
                            {m.outgoing
                              ? "You"
                              : (m.senderName ?? "Signal member")}
                          </strong>
                          <time>
                            {new Date(m.timestamp).toLocaleTimeString([], {
                              hour: "numeric",
                              minute: "2-digit",
                            })}
                          </time>
                          {m.expires && <span>Disappearing</span>}
                        </div>
                        {m.photos?.length ? <Photos photos={m.photos} /> : null}
                        {m.body ? (
                          <p>{m.body}</p>
                        ) : !m.photos?.length ? (
                          <p>Photo unavailable</p>
                        ) : null}
                      </div>
                    </article>
                  </div>
                ))
              )}
            </div>
            <form
              className="composer"
              onSubmit={(e) => {
                e.preventDefault();
                void send().catch(() => {});
              }}
            >
              <TextAreaField
                label="Message"
                labelHidden
                appearance="messageComposer"
                showCount={false}
                rows={1}
                autoGrow
                resizable={false}
                value={body}
                onChange={(e) =>
                  setDrafts((d) => ({ ...d, [selected]: e.target.value }))
                }
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    void send().catch(() => {});
                  }
                }}
                placeholder="Message"
                maxLength={10000}
              />
              <Button
                type="submit"
                size="compactIcon"
                aria-label="Send message"
                pending={busy}
                successFeedback={false}
                disabled={!body.trim()}
              >
                <Icon name="send" />
              </Button>
            </form>
            <div className="composer-note">
              Text messages · Enter to send, Shift + Enter for a new line
            </div>
          </>
        ) : (
          <div className="empty-conversation">
            <Icon name="chat" width={28} height={28} />
            <p>Your selected chats appear here</p>
            <Button
              variant="secondary"
              size="comfortableRounded"
              onClick={onManage}
            >
              Choose chats
            </Button>
          </div>
        )}
      </section>
    </main>
  );
}
