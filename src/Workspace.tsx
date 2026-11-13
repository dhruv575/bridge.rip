import { LoadingRows } from "./LoadingRows";
import type { ReactNode } from "react";
import { MessageActions, QuotedMessage } from "./MessageActions";
import type { WorkspaceView } from "./WorkspaceTools";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@cosign/ui/Button";
import { TextAreaField, TextField } from "@cosign/ui/Field";
import { Avatar } from "./PersonAvatar";
import { StatusMessage } from "@cosign/ui/StatusMessage";
import { MessageMedia } from "./Media";
import { Icon } from "./Icons";
import {
  RichText,
  LinkPreviews,
  editMentions,
  fileSize,
  safeLink,
} from "./RichMessage";
import type {
  Group,
  Message,
  Member,
  Mention,
  Upload,
  SendOptions,
} from "./api";
type Draft = {
  body: string;
  mentions: Mention[];
  files: Upload[];
  preview?: SendOptions["preview"];
  reply?: Message;
};
const empty: Draft = { body: "", mentions: [], files: [] };
const day = (n: number) =>
  new Date(n).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
export function InboxView({
  panel,
  toolView = "chats",
  onToolView,
  onReact,
  onSave,
  onJump,
  focusId,
  groups,
  selected,
  messages,
  loading = false,
  busy,
  onSelect,
  onManage,
  onSend,
  hasOlder = false,
  onOlder,
  onMembers,
  onPerson,
  onUpload,
  onRemoveUpload,
  search = "",
  onSearch,
}: {
  panel?: ReactNode;
  toolView?: WorkspaceView;
  onToolView?: (v: WorkspaceView) => void;
  onReact?: (
    id: string,
    emoji: string,
    remove: boolean,
    requestId: string,
  ) => Promise<void>;
  onSave?: (m: Message) => Promise<void>;
  onJump?: (id: string) => void;
  focusId?: string;
  groups: Group[];
  selected: string;
  messages: Message[];
  loading?: boolean;
  busy: boolean;
  onSelect: (id: string) => void;
  onManage: () => void;
  onSend: (
    body: string,
    requestId: string,
    options?: SendOptions,
  ) => Promise<void>;
  hasOlder?: boolean;
  onOlder?: () => Promise<void>;
  onMembers?: (id: string) => Promise<Member[]>;
  onPerson?: (id: string) => void;
  onUpload?: (file: File, group: string) => Promise<Upload>;
  onRemoveUpload?: (id: string) => void;
  search?: string;
  onSearch?: (value: string) => void;
}) {
  const [sentIn, setSentIn] = useState("");
  useEffect(() => {
    if (!sentIn) return;
    const timer = setTimeout(() => setSentIn(""), 1600);
    return () => clearTimeout(timer);
  }, [sentIn]);
  useEffect(() => setSentIn(""), [selected]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({}),
    [mobileDetail, setMobileDetail] = useState(false),
    [mode, setMode] = useState<"home" | "dm">("home"),
    [tab, setTab] = useState<"messages" | "files">("messages"),
    [members, setMembers] = useState<Member[]>([]),
    [people, setPeople] = useState(false),
    [channelsOpen, setChannelsOpen] = useState(true),
    [dmsOpen, setDmsOpen] = useState(true),
    [localSearch, setLocalSearch] = useState(""),
    [error, setError] = useState(""),
    [uploading, setUploading] = useState(0),
    [dragging, setDragging] = useState(false),
    [mentionQuery, setMentionQuery] = useState<string | null>(null),
    [mentionIndex, setMentionIndex] = useState(0),
    [linkOpen, setLinkOpen] = useState(false),
    [linkUrl, setLinkUrl] = useState(""),
    [linkTitle, setLinkTitle] = useState("");
  const [showLatest, setShowLatest] = useState(false),
    [newMessages, setNewMessages] = useState(0);
  const lastTail = useRef<{ group: string; timestamp: number } | null>(null);
  const content = useRef<HTMLDivElement>(null);
  const [membersLoading, setMembersLoading] = useState(false);
  const scroll = useRef<HTMLDivElement>(null),
    nearBottom = useRef(true),
    lastGroup = useRef(""),
    textarea = useRef<HTMLTextAreaElement>(null),
    fileInput = useRef<HTMLInputElement>(null),
    cursor = useRef(0),
    pending = useRef<{ key: string; id: string } | null>(null);
  const group = groups.find((g) => g.id === selected),
    draft = drafts[selected] ?? empty,
    query = search;
  const update = (patch: Partial<Draft>, id = selected) =>
    setDrafts((d) => ({ ...d, [id]: { ...(d[id] ?? empty), ...patch } }));
  useEffect(() => {
    setTab("messages");
    setPeople(false);
    setMentionQuery(null);
    setMembers([]);
    setError("");
    let alive = true;
    setMembersLoading(!!selected && !!onMembers);
    if (selected && onMembers)
      void onMembers(selected)
        .then((m) => {
          if (alive) setMembers(m);
        })
        .catch(() => {})
        .finally(() => { if (alive) setMembersLoading(false); });
    return () => {
      alive = false;
    };
  }, [selected, onMembers]);
  useEffect(() => {
    const element = content.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      if (nearBottom.current && scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [selected, toolView]);
  function jumpToLatest() {
    const el = scroll.current;
    if (el) el.scrollTop = el.scrollHeight;
    nearBottom.current = true;
    setShowLatest(false);
    setNewMessages(0);
  }
  const lastMessageId = useRef<string | undefined>(undefined);
  const loadingFinished = useRef(false);
  useLayoutEffect(() => {
    const el = scroll.current,
      tail = messages.at(-1),
      previous = lastTail.current;
    if (el && (lastGroup.current !== selected || (nearBottom.current && (tail?.id !== lastMessageId.current || loadingFinished.current)))) {
      el.scrollTop = el.scrollHeight;
      nearBottom.current = true;
      setShowLatest(false);
      setNewMessages(0);
    } else if (
      previous?.group === selected &&
      tail &&
      tail.timestamp > previous.timestamp
    ) {
      setNewMessages(
        (n) =>
          n + messages.filter((m) => m.timestamp > previous.timestamp).length,
      );
    }
    lastMessageId.current = tail?.id;
    loadingFinished.current = loading;
    lastGroup.current = selected;
    if (tail) lastTail.current = { group: selected, timestamp: tail.timestamp };
  }, [selected, messages, loading]);
  useEffect(() => {
    if (toolView !== "chats") setMobileDetail(true);
  }, [toolView]);
  const focusedElement = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!focusId) {
      focusedElement.current = null;
      return;
    }
    const el = document.getElementById("message-" + focusId);
    if (el && focusedElement.current !== el) {
      focusedElement.current = el;
      nearBottom.current = false;
      setShowLatest(true);
      document
        .querySelectorAll(".message-focused")
        .forEach((n) => n.classList.remove("message-focused"));
      el.scrollIntoView({ block: "center" });
      el.classList.add("message-focused");
    }
  }, [focusId, messages]);
  const matching = members
    .filter((m) =>
      m.name.toLowerCase().includes((mentionQuery ?? "").toLowerCase()),
    )
    .slice(0, 8);
  function insertMention(member: Member) {
    const pos = cursor.current,
      match = /(?:^|\s)@([^\s@]*)$/.exec(draft.body.slice(0, pos)),
      start = match ? pos - match[1].length - 1 : pos,
      label = "@" + member.name;
    const body =
      draft.body.slice(0, start) + label + " " + draft.body.slice(pos);
    update({
      body,
      mentions: [
        ...editMentions(draft.body, body, draft.mentions),
        {
          start,
          length: label.length,
          recipient: member.id,
          name: member.name,
        },
      ],
    });
    setMentionQuery(null);
    setTimeout(() => {
      textarea.current?.focus();
      textarea.current?.setSelectionRange(
        start + label.length + 1,
        start + label.length + 1,
      );
    }, 0);
  }
  async function addFiles(files: FileList | File[]) {
    if (!onUpload || !group) return;
    const id = selected;
    setError("");
    const list = Array.from(files);
    if (
      list.length + draft.files.length > 10 ||
      list.reduce((n, f) => n + f.size, 0) +
        draft.files.reduce((n, f) => n + f.size, 0) >
        25 * 1024 * 1024
    ) {
      setError("Attach up to 10 files, totaling 25 MB.");
      return;
    }
    setUploading((n) => n + 1);
    try {
      for (const file of list) {
        const uploaded = await onUpload(file, id);
        setDrafts((d) => ({
          ...d,
          [id]: {
            ...(d[id] ?? empty),
            files: [...(d[id]?.files ?? []), uploaded],
          },
        }));
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading((n) => n - 1);
      if (fileInput.current) fileInput.current.value = "";
    }
  }
  async function send() {
    if (busy || uploading || (!draft.body.trim() && !draft.files.length))
      return;
    const id = selected,
      options = {
        uploads: draft.files.map((f) => f.id),
        mentions: draft.mentions,
        preview: draft.preview,
        replyTo: draft.reply?.id,
      },
      key = JSON.stringify([id, draft.body, options]);
    const request =
      pending.current?.key === key
        ? pending.current
        : { key, id: crypto.randomUUID() };
    pending.current = request;
    try {
      await onSend(draft.body, request.id, options);
      pending.current = null;
      setSentIn(id);
      jumpToLatest();
      setDrafts((d) => ({ ...d, [id]: empty }));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const visible = messages.filter(
    (m) =>
      (tab !== "files" || m.files?.length || m.photos?.length) &&
      (!query ||
        m.body.toLowerCase().includes(query.toLowerCase()) ||
        m.senderName?.toLowerCase().includes(query.toLowerCase()) ||
        m.files?.some((f) =>
          f.name.toLowerCase().includes(query.toLowerCase()),
        )),
  );
  function conversation(g: Group) {
    return (
      <Button
        key={g.id}
        variant="quietPlain"
        size="media"
        className={"channel-row " + (g.id === selected ? "is-selected" : "")}
        aria-label={g.name}
        aria-current={g.id === selected ? "page" : undefined}
        onClick={() => {
          onSelect(g.id);
          setMobileDetail(true);
          if (onSearch) onSearch("");
          setLocalSearch("");
        }}
      >
        {g.kind === "direct" ? (
          <Avatar
            identity={g.id} src={g.avatar}
            name={g.name}
            size={22}
            shape="rounded"
            fallback="person"
            priority
          />
        ) : (
          <Icon name="hash" />
        )}
        <span>{g.name}</span>
        {!!(
          drafts[g.id]?.body ||
          drafts[g.id]?.files.length ||
          drafts[g.id]?.reply
        ) && <small className="channel-draft">Draft</small>}
      </Button>
    );
  }
  return (
    <main className={"slack-workspace " + (mobileDetail ? "show-detail" : "")}>
      <nav className="workspace-rail" aria-label="Workspace navigation">
        <span className="workspace-mark">C</span>
        <Button
          variant="quietPlain"
          size="media"
          className={
            "rail-item " +
            (mode === "home" && toolView === "chats" ? "active" : "")
          }
          onClick={() => {
            onToolView?.("chats");
            setMode("home");
            setMobileDetail(false);
          }}
        >
          <Icon name="home" />
          <span>Home</span>
        </Button>
        <Button
          variant="quietPlain"
          size="media"
          className={
            "rail-item " +
            (mode === "dm" && toolView === "chats" ? "active" : "")
          }
          onClick={() => {
            onToolView?.("chats");
            setMode("dm");
            setMobileDetail(false);
          }}
        >
          <Icon name="chat" />
          <span>DMs</span>
        </Button>
        {onToolView &&
          (
            [
              ["catch-up", "home", "Catch up"],
              ["search", "search", "Search"],
              ["people", "group", "People"],
              ["saved", "bookmark", "Later"],
              ["library", "file", "Library"],
              ["settings", "settings", "Settings"],
            ] as const
          ).map(([v, icon, label]) => (
            <Button
              key={v}
              variant="quietPlain"
              size="media"
              className={"rail-item " + (toolView === v ? "active" : "")}
              onClick={() => onToolView(v)}
            >
              <Icon name={icon} />
              <span>{label}</span>
            </Button>
          ))}
        <div className="rail-spacer" />
        <Button
          variant="quietPlain"
          size="media"
          className="rail-item"
          aria-label="Signal channel settings"
          onClick={onManage}
        >
          <Icon name="phone" />
          <span>Signal</span>
        </Button>
      </nav>
      <aside className="slack-sidebar" aria-label="Conversations">
        <div className="workspace-heading">
          <h1>Coslack</h1>
          <Button
            variant="quietPlain"
            size="compactIcon"
            aria-label="Choose chats"
            onClick={onManage}
          >
            <Icon name="settings" />
          </Button>
        </div>
        <div className="workspace-status">
          <span />
          Connected to Signal
        </div>
        <div className="sidebar-search">
          <TextField
            label="Search chats"
            labelHidden
            appearance="menuSearch"
            placeholder="Find a conversation"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
          />
        </div>
        <div className="sidebar-scroll">
          {mode === "home" && (
            <>
              <div className="sidebar-section-heading">
                <Button
                  variant="quietPlain"
                  size="media"
                  onClick={() => setChannelsOpen(!channelsOpen)}
                  aria-expanded={channelsOpen}
                >
                  <Icon name="chevron" />
                  <span>Channels</span>
                </Button>
                <Button
                  variant="quietPlain"
                  size="compactIcon"
                  aria-label="Add channels"
                  onClick={onManage}
                >
                  <Icon name="plus" />
                </Button>
              </div>
              {channelsOpen &&
                groups
                  .filter(
                    (g) =>
                      g.kind !== "direct" &&
                      g.name.toLowerCase().includes(localSearch.toLowerCase()),
                  )
                  .map(conversation)}
              <Button
                variant="quietPlain"
                size="media"
                className="channel-row add-channel"
                onClick={onManage}
              >
                <Icon name="plus" />
                <span>Add channels</span>
              </Button>
            </>
          )}
          <div className="sidebar-section-heading">
            <Button
              variant="quietPlain"
              size="media"
              onClick={() => setDmsOpen(!dmsOpen)}
              aria-expanded={dmsOpen}
            >
              <Icon name="chevron" />
              <span>Direct messages</span>
            </Button>
          </div>
          {dmsOpen &&
            groups
              .filter(
                (g) =>
                  g.kind === "direct" &&
                  g.name.toLowerCase().includes(localSearch.toLowerCase()),
              )
              .map(conversation)}
          {!groups.some((g) => g.kind === "direct") && (
            <p className="sidebar-empty">
              Conversations with your channel members appear here.
            </p>
          )}
        </div>
        <div className="sidebar-footer">
          <Icon name="lock" />
          Your selected Signal conversations
        </div>
      </aside>
      <section
        className={
          "slack-conversation " + (panel ? "conversation-covered" : "")
        }
        aria-label={group?.name ?? "Conversation"}
      >
        {group ? (
          <>
            <header className="conversation-header">
              <Button
                className="mobile-back"
                variant="quietPlain"
                size="compactIcon"
                aria-label="Back to chats"
                onClick={() => setMobileDetail(false)}
              >
                <Icon name="back" />
              </Button>
              {group.kind === "direct" ? (
                <Avatar
                  identity={group.id} src={group.avatar}
                  name={group.name}
                  size={28}
                  shape="rounded"
                  fallback="person"
                  priority
                />
              ) : (
                <Icon name="hash" width={25} height={25} />
              )}
              <h2>{group.name}</h2>
              <div className="conversation-header-actions">
                <Button
                  variant="secondary"
                  size="compact"
                  onClick={() => setPeople(!people)}
                  aria-expanded={people}
                >
                  <Icon name="group" />
                  <span>{members.length || "Members"}</span>
                </Button>
                <Button
                  variant="quietPlain"
                  size="compactIcon"
                  aria-label="Conversation Signal settings"
                  onClick={onManage}
                >
                  <Icon name="settings" />
                </Button>
              </div>
            </header>
            <nav className="conversation-tabs" aria-label="Conversation views">
              <Button
                variant="quietPlain"
                size="media"
                className={tab === "messages" ? "active" : ""}
                onClick={() => setTab("messages")}
              >
                <Icon name="chat" />
                Messages
              </Button>
              <Button
                variant="quietPlain"
                size="media"
                className={tab === "files" ? "active" : ""}
                onClick={() => setTab("files")}
              >
                <Icon name="file" />
                Files
              </Button>
              <span>
                Signal {group.kind === "direct" ? "direct message" : "group"}
              </span>
            </nav>
            <div className="conversation-body">
              <div className="conversation-main">
                <div
                  className="slack-messages"
                  role="log"
                  aria-label="Messages"
                  aria-live="polite"
                  ref={scroll}
                  onWheel={event => { if (event.deltaY < 0) nearBottom.current = false; }}
                  onTouchMove={() => { nearBottom.current = false; }}
                  onScroll={() => {
                    const el = scroll.current!;
                    nearBottom.current =
                      el.scrollHeight - el.scrollTop - el.clientHeight < 4;
                    setShowLatest(!nearBottom.current);
                    if (nearBottom.current) setNewMessages(0);
                  }}

                >
                  <div ref={content} className="message-list-content">
                  {hasOlder && onOlder && (
                    <div className="older-row">
                      <Button
                        variant="secondary"
                        size="compact"
                        disabled={busy}
                        onClick={() => {
                          const el = scroll.current!,
                            height = el.scrollHeight,
                            top = el.scrollTop;
                          nearBottom.current = false;
                          void onOlder()
                            .then(() =>
                              requestAnimationFrame(() => {
                                el.scrollTop = top + el.scrollHeight - height;
                              }),
                            )
                            .catch(() => {});
                        }}
                      >
                        Load older messages
                      </Button>
                    </div>
                  )}
                  {loading && <LoadingRows label="Loading messages" />}
                  {!loading && !visible.length && (
                    <div className="conversation-intro">
                      <span className="intro-symbol">
                        <Icon
                          name={group.kind === "direct" ? "chat" : "hash"}
                          width={38}
                          height={38}
                        />
                      </span>
                      <h3>
                        {query
                          ? "No matching messages"
                          : tab === "files"
                            ? "Files shared here"
                            : group.name}
                      </h3>
                      <p>
                        {query
                          ? "Try another name, phrase, or filename."
                          : tab === "files"
                            ? "Shared files appear here. Load older messages to see more."
                            : group.kind === "direct"
                              ? "Your Signal conversation with this channel member."
                              : "This is the beginning of your selected Signal conversation."}
                      </p>
                    </div>
                  )}
                  {visible.map((m, i) => {
                    const previous = visible[i - 1],
                      newDay =
                        !previous ||
                        day(previous.timestamp) !== day(m.timestamp),
                      compact =
                        !newDay &&
                        previous?.sender === m.sender &&
                        m.timestamp - previous.timestamp < 300000;
                    return (
                      <div key={m.id}>
                        {newDay && (
                          <div className="slack-day">
                            <span>{day(m.timestamp)}</span>
                          </div>
                        )}
                        <article
                          tabIndex={i === visible.length - 1 ? 0 : -1}
                          aria-keyshortcuts="R E"
                          onKeyDown={(e) => {
                            if (
                              e.target !== e.currentTarget ||
                              e.metaKey ||
                              e.ctrlKey ||
                              e.altKey
                            )
                              return;
                            if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                              e.preventDefault();
                              const rows = [
                                  ...scroll.current!.querySelectorAll<HTMLElement>(
                                    "article.message",
                                  ),
                                ],
                                index = rows.indexOf(e.currentTarget);
                              rows[
                                index + (e.key === "ArrowDown" ? 1 : -1)
                              ]?.focus();
                            } else if (e.key.toLowerCase() === "r") {
                              e.preventDefault();
                              update({ reply: m });
                              textarea.current?.focus();
                            } else if (e.key.toLowerCase() === "e") {
                              e.preventDefault();
                              e.currentTarget
                                .querySelector<HTMLButtonElement>(
                                  '[aria-label="React to message"]',
                                )
                                ?.click();
                            }
                          }}
                          id={"message-" + m.id}
                          className={
                            "slack-message message " +
                            (compact ? "compact" : "")
                          }
                        >
                          <div className="message-avatar">
                            {!compact ? (
                              <Avatar
                                priority
                                identity={m.sender} src={m.senderAvatar}
                                name={m.senderName ?? "Signal member"}
                                size={36}
                                shape="rounded"
                                fallback="person"
                              />
                            ) : (
                              <time>
                                {new Date(m.timestamp).toLocaleTimeString([], {
                                  hour: "numeric",
                                  minute: "2-digit",
                                })}
                              </time>
                            )}
                          </div>
                          <div className="slack-message-content">
                            {!compact && (
                              <div className="message-meta">
                                <Button
                                  variant="quietPlain"
                                  size="media"
                                  className="sender-name"
                                  disabled={!!m.outgoing}
                                  onClick={() => onPerson?.(m.sender)}
                                >
                                  {m.outgoing
                                    ? "You"
                                    : (m.senderName ?? "Signal member")}
                                </Button>
                                <time>
                                  {new Date(m.timestamp).toLocaleTimeString(
                                    [],
                                    { hour: "numeric", minute: "2-digit" },
                                  )}
                                </time>
                                {m.expires && (
                                  <span className="expiry-note">
                                    Disappearing
                                  </span>
                                )}
                              </div>
                            )}
                            <QuotedMessage message={m} onJump={onJump} />
                            {m.body &&
                              !(
                                m.files?.length &&
                                m.body === "[Attachment in Signal Desktop]"
                              ) && <RichText message={m} onPerson={onPerson} />}
                            <LinkPreviews message={m} />
                            <MessageMedia message={m} />
                            <MessageActions
                              message={m}
                              onReact={onReact}
                              onSave={onSave}
                              onReply={(m) => {
                                update({ reply: m });
                                textarea.current?.focus();
                              }}
                            />
                          </div>
                        </article>
                      </div>
                    );
                  })}
                  </div>
                </div>
                {showLatest && tab === "messages" && (
                  <div className="latest-container">
                    <Button
                      variant="secondary"
                      size="compact"
                      className="jump-latest"
                      onClick={jumpToLatest}
                    >
                      <Icon name="down" />
                      {newMessages
                        ? `${newMessages} new message${newMessages === 1 ? "" : "s"}`
                        : "Jump to latest"}
                    </Button>
                  </div>
                )}
                <div
                  className={
                    "composer-container " + (dragging ? "dragging" : "")
                  }
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    void addFiles(e.dataTransfer.files);
                  }}
                >
                  {error && (
                    <StatusMessage tone="danger">{error}</StatusMessage>
                  )}
                  {dragging && (
                    <div className="drop-hint">
                      Drop files to share in {group.name}
                    </div>
                  )}
                  <form
                    className="slack-composer"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void send();
                    }}
                  >
                    {draft.reply && (
                      <div className="composer-reply">
                        <span>
                          Replying to{" "}
                          <strong>
                            {draft.reply.senderName ?? "Signal member"}
                          </strong>
                          <small>{draft.reply.body || "Attachment"}</small>
                        </span>
                        <Button
                          variant="quietMuted"
                          size="compact"
                          aria-label="Cancel reply"
                          onClick={() => update({ reply: undefined })}
                        >
                          Cancel
                        </Button>
                      </div>
                    )}
                    {draft.files.length > 0 && (
                      <div className="pending-files">
                        {draft.files.map((f) => (
                          <div className="pending-file" key={f.id}>
                            <Icon name="file" />
                            <span>
                              <strong>{f.name}</strong>
                              <small>{fileSize(f.size)}</small>
                            </span>
                            <Button
                              variant="quietPlain"
                              size="compactIcon"
                              aria-label={"Remove " + f.name}
                              disabled={busy}
                              onClick={() => {
                                update({
                                  files: draft.files.filter(
                                    (x) => x.id !== f.id,
                                  ),
                                });
                                onRemoveUpload?.(f.id);
                              }}
                            >
                              <Icon name="close" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                    <TextAreaField
                      ref={textarea}
                      label="Message"
                      labelHidden
                      appearance="messageComposerPlain"
                      placeholder={
                        "Message " + group.name
                      }
                      value={draft.body}
                      rows={1}
                      autoGrow
                      maxLength={10000}
                      showCount={false}
                      disabled={busy}
                      onPaste={(e) => {
                        if (e.clipboardData.files.length) {
                          e.preventDefault();
                          void addFiles(e.clipboardData.files);
                        }
                      }}
                      onChange={(e) => {
                        const body = e.target.value;
                        cursor.current = e.target.selectionStart;
                        update({
                          body,
                          mentions: editMentions(
                            draft.body,
                            body,
                            draft.mentions,
                          ),
                          preview:
                            draft.preview && body.includes(draft.preview.url)
                              ? draft.preview
                              : undefined,
                        });
                        const match = /(?:^|\s)@([^\s@]*)$/.exec(
                          body.slice(0, cursor.current),
                        );
                        setMentionQuery(
                          group.kind !== "direct" && match ? match[1] : null,
                        );
                        setMentionIndex(0);
                      }}
                      onSelect={(e) => {
                        cursor.current = e.currentTarget.selectionStart;
                      }}
                      onKeyDown={(e) => {
                        if (mentionQuery !== null && matching.length) {
                          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                            e.preventDefault();
                            setMentionIndex(
                              (n) =>
                                (n +
                                  (e.key === "ArrowDown"
                                    ? 1
                                    : matching.length - 1)) %
                                matching.length,
                            );
                            return;
                          }
                          if (e.key === "Enter") {
                            e.preventDefault();
                            insertMention(
                              matching[mentionIndex % matching.length],
                            );
                            return;
                          }
                          if (e.key === "Escape") {
                            setMentionQuery(null);
                            return;
                          }
                        }
                        if (e.key === "Escape" && draft.reply) {
                          e.preventDefault();
                          update({ reply: undefined });
                          return;
                        }
                        if (
                          e.key === "Enter" &&
                          !e.shiftKey &&
                          !e.nativeEvent.isComposing
                        ) {
                          e.preventDefault();
                          void send();
                        }
                      }}
                    />
                    {mentionQuery !== null && (
                      <div
                        className="mention-picker"
                        role="listbox"
                        aria-label="Mention a member"
                      >
                        {matching.length ? (
                          matching.map((m, i) => (
                            <Button
                              key={m.id}
                              role="option"
                              aria-selected={i === mentionIndex}
                              variant="quietPlain"
                              size="media"
                              className={i === mentionIndex ? "selected" : ""}
                              onClick={() => insertMention(m)}
                            >
                              <Avatar
                                identity={m.id} src={m.avatar}
                                name={m.name}
                                size={24}
                                shape="rounded"
                                fallback="person"
                              />
                              {m.name}
                            </Button>
                          ))
                        ) : (
                          <p>No matching channel members</p>
                        )}
                      </div>
                    )}
                    {draft.preview && (
                      <div className="composer-link-preview">
                        <Icon name="link" />
                        <span>{draft.preview.title || draft.preview.url}</span>
                        <Button
                          variant="quietPlain"
                          size="compactIcon"
                          aria-label="Remove link preview"
                          onClick={() => update({ preview: undefined })}
                        >
                          <Icon name="close" />
                        </Button>
                      </div>
                    )}
                    {linkOpen && (
                      <div className="link-editor">
                        <TextField
                          label="Link URL"
                          value={linkUrl}
                          onChange={(e) => setLinkUrl(e.target.value)}
                          placeholder="https://"
                        />
                        <TextField
                          label="Link title"
                          value={linkTitle}
                          onChange={(e) => setLinkTitle(e.target.value)}
                          placeholder="Optional title"
                        />
                        <Button
                          size="compact"
                          disabled={!safeLink(linkUrl)}
                          onClick={() => {
                            const body =
                              draft.body +
                              (draft.body && !draft.body.endsWith(" ")
                                ? " "
                                : "") +
                              linkUrl;
                            update({
                              body,
                              preview: {
                                url: linkUrl,
                                title: linkTitle || new URL(linkUrl).hostname,
                              },
                            });
                            setLinkOpen(false);
                            setLinkUrl("");
                            setLinkTitle("");
                          }}
                        >
                          Add link
                        </Button>
                        <Button
                          variant="quietMuted"
                          size="compact"
                          onClick={() => setLinkOpen(false)}
                        >
                          Cancel
                        </Button>
                      </div>
                    )}
                    <div className="composer-toolbar">
                      <div>
                        <Button
                          variant="quietPlain"
                          size="compactIcon"
                          aria-label="Attach files"
                          disabled={busy || !!uploading || !onUpload}
                          onClick={() => fileInput.current?.click()}
                        >
                          <Icon name="plus" />
                        </Button>
                        <span className="toolbar-divider" />
                        <Button
                          variant="quietPlain"
                          size="compactIcon"
                          aria-label="Mention someone"
                          disabled={group.kind === "direct"}
                          onClick={() => {
                            textarea.current?.focus();
                            cursor.current =
                              textarea.current?.selectionStart ??
                              draft.body.length;
                            setMentionQuery("");
                            setMentionIndex(0);
                          }}
                        >
                          <Icon name="at" />
                        </Button>
                        <Button
                          variant="quietPlain"
                          size="compactIcon"
                          aria-label="Add a link"
                          onClick={() => setLinkOpen(!linkOpen)}
                        >
                          <Icon name="link" />
                        </Button>
                        <span className="send-confirmation" role="status">{sentIn === selected ? "Sent to Signal" : ""}</span>
                        {uploading > 0 && <small>Uploading…</small>}
                      </div>
                      <Button
                        type="submit"
                        className="slack-send"
                        data-sent={sentIn === selected || undefined}
                        size="compactIcon"
                        aria-label="Send message"
                        disabled={
                          busy ||
                          !!uploading ||
                          (!draft.body.trim() && !draft.files.length)
                        }
                      >
                        <span className="send-glyph"><Icon name="send" /></span><span className="sent-glyph"><Icon name="check" /></span>
                      </Button>
                    </div>
                    <TextField
                      ref={fileInput}
                      className="file-input"
                      label="Files to attach"
                      type="file"
                      multiple
                      onChange={(e) => {
                        if (e.target.files) void addFiles(e.target.files);
                      }}
                    />
                  </form>
                  <div className="composer-caption">
                    <span>
                      {group.kind === "direct"
                        ? "Private Signal conversation"
                        : "Only members of this Signal group can read your messages"}
                    </span>
                    <span>
                      <strong>Enter</strong> to send ·{" "}
                      <strong>Shift + Enter</strong> for a new line
                    </span>
                  </div>
                </div>
              </div>
              {people && (
                <aside className="member-panel">
                  <header>
                    <h3>
                      {group.kind === "direct"
                        ? "Conversation"
                        : "Channel members"}
                    </h3>
                    <Button
                      variant="quietPlain"
                      size="compactIcon"
                      aria-label="Close members"
                      onClick={() => setPeople(false)}
                    >
                      <Icon name="close" />
                    </Button>
                  </header>
                  <p>
                    Members of your selected Signal channels can appear in
                    Direct messages.
                  </p>
                  {membersLoading && <LoadingRows label="Loading members" kind="people" count={4} />}
                  {members.map((m) => (
                    <Button
                      key={m.id}
                      variant="quietPlain"
                      size="media"
                      className="member-row"
                      onClick={() => onPerson?.(m.id)}
                    >
                      <Avatar
                        identity={m.id} src={m.avatar}
                        name={m.name}
                        size={32}
                        shape="rounded"
                        fallback="person"
                      />
                      <span>
                        {m.name}
                        <small>Message on Signal</small>
                      </span>
                    </Button>
                  ))}
                </aside>
              )}
            </div>
          </>
        ) : (
          <div className="conversation-intro">
            <Icon name="chat" width={48} height={48} />
            <h2>Your Signal workspace</h2>
            <p>Choose the channels you want to keep here.</p>
            <Button onClick={onManage}>Choose chats</Button>
          </div>
        )}
      </section>
      {panel && <section className="workspace-panel">{panel}</section>}
    </main>
  );
}
