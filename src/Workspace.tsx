import {PrivateCollection} from "./PrivateCollection";
import { mentionAt } from "../shared/mentionRanges";
import {conversationSuggestions} from "../shared/conversationSuggestions";
import {useReadReceipt} from "../shared/useReadReceipt";
import {api} from "./api";
import {ChatMessageContent} from "./ChatMessageContent";
import { InlineSearch } from "./InlineSearch";
import { IconMenu } from "./IconMenu";
import { historyLabel } from "../shared/historyStatus";
import type { HistoryStatus } from "../shared/useServers";
import { belongsToServer, type ServerScope } from "../shared/serverScope";
import { LoadingRows } from "./LoadingRows";
import type { ReactNode } from "react";
import { MessageActions, QuotedMessage } from "./MessageActions";
import type { WorkspaceView } from "./WorkspaceTools";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@bridge/ui/Button";
import { TextAreaField, TextField } from "@bridge/ui/Field";
import { Avatar } from "./PersonAvatar";
import { StatusMessage } from "@bridge/ui/StatusMessage";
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
} from "../shared/types";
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
  serverPanel,
  serverScope,
  history,
  serverName,
  serverSummary,
  serverId,
  onManageChannels,
  channelIds,
  panel,
  toolView = "chats",
  onToolView,
  onReact,
  onSave,
  onJump,
  onLatest,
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
  onRead=()=>{},
  session="",
}: {
  session?:string;
  onRead?:(group:string,through:number)=>void;
  serverPanel?: ReactNode;
  serverScope?: ServerScope;
  history?:HistoryStatus;
  serverName?: string;
  serverSummary?: string;
  serverId?: string;
  onManageChannels?: () => void;
  channelIds?: string[];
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
  onLatest?:()=>void;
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
  const [collectionOpen,setCollectionOpen]=useState(false);
  const [searchOpen,setSearchOpen]=useState(false),[inlineQuery,setInlineQuery]=useState(""),[searchScope,setSearchScope]=useState<string|undefined>();
  const searchOrigin=useRef({detail:false,view:toolView});
  const closeInlineSearch=(restore=true)=>{setSearchOpen(false);setInlineQuery("");if(restore){setMobileDetail(searchOrigin.current.detail);onToolView?.(searchOrigin.current.view=== "search"?"chats":searchOrigin.current.view);}};
  const openInlineSearch=(scope?:string)=>{if(!searchOpen)searchOrigin.current={detail:mobileDetail,view:toolView};setSearchScope(scope);setInlineQuery("");setSearchOpen(true);setMobileDetail(true);onToolView?.("chats");};
  useEffect(()=>{if(toolView==="search")openInlineSearch();},[toolView]);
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
  const [composerMenu, setComposerMenu] = useState(false);
  const composerMenuRoot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!composerMenu) return;
    const outside = (e: PointerEvent) => { if (!composerMenuRoot.current?.contains(e.target as Node)) setComposerMenu(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") { setComposerMenu(false); composerMenuRoot.current?.querySelector<HTMLButtonElement>("button")?.focus(); } };
    document.addEventListener("pointerdown", outside); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [composerMenu]);
  useEffect(() => setComposerMenu(false), [selected, toolView]);
  useEffect(() => { setMode("home"); setMobileDetail(false); setSearchOpen(false); setInlineQuery(""); }, [serverId]);
  const lastTail = useRef<{ group: string; timestamp: number } | null>(null);
  const content = useRef<HTMLDivElement>(null);
  const [membersLoading, setMembersLoading] = useState(false);
  const scroll = useRef<HTMLDivElement>(null),
    nearBottom = useRef(true),
    lastGroup = useRef(""),
    textarea = useRef<HTMLTextAreaElement>(null),
    fileInput = useRef<HTMLInputElement>(null),
    photoInput = useRef<HTMLInputElement>(null),
    cursor = useRef(0),
    pending = useRef<{ key: string; id: string } | null>(null);
  useReadReceipt({session,group:selected,messages,request:api,onRead,visible:()=>!!session&&document.visibilityState==="visible"&&!document.querySelector("dialog[open]")&&toolView==="chats"&&!searchOpen&&!loading&&!focusId&&nearBottom.current&&!!scroll.current&&scroll.current.scrollHeight-scroll.current.scrollTop-scroll.current.clientHeight<8&&(window.innerWidth>700||mobileDetail)});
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
  useEffect(()=>{
    if(!selected||!onMembers||(!people&&mentionQuery===null))return;
    // Contact enrichment is deliberately off the initial chat read. Refresh
    // once when opening people/mentions so early placeholder names don't stick.
    let alive=true;setMembersLoading(true);
    void onMembers(selected).then(rows=>{if(alive)setMembers(rows);}).catch(()=>{}).finally(()=>{if(alive)setMembersLoading(false);});
    return()=>{alive=false;};
  },[selected,onMembers,people,mentionQuery!==null]);
  const readingAnchor=useRef<{id:string;offset:number}|null>(null);
  function rememberAnchor(){
    const el=scroll.current;if(!el||nearBottom.current)return;
    const top=el.getBoundingClientRect().top;
    const row=[...el.querySelectorAll<HTMLElement>("article.message")].find(row=>row.getBoundingClientRect().bottom>top+1);
    readingAnchor.current=row?{id:row.id,offset:row.getBoundingClientRect().top-top}:null;
  }
  function restoreViewport(){
    const el=scroll.current;if(!el)return;
    if(nearBottom.current){el.scrollTop=el.scrollHeight;return;}
    const anchor=readingAnchor.current,row=anchor?document.getElementById(anchor.id):null;
    if(anchor&&row&&el.contains(row)){
      const shift=row.getBoundingClientRect().top-el.getBoundingClientRect().top-anchor.offset;
      if(Math.abs(shift)>.5)el.scrollTop+=shift;
    }
  }
  function startReading(){nearBottom.current=false;rememberAnchor();}
  useEffect(() => {
    const element=content.current,viewport=scroll.current;if(!element||!viewport)return;
    const observer=new ResizeObserver(restoreViewport);
    observer.observe(element);observer.observe(viewport);
    return()=>observer.disconnect();
  },[selected,toolView]);
  function jumpToLatest() {
    readingAnchor.current=null;
    onLatest?.();
    const el = scroll.current;
    if (el) el.scrollTop = el.scrollHeight;
    nearBottom.current = true;
    setShowLatest(false);
    setNewMessages(0);
  }
  useLayoutEffect(() => {
    const el = scroll.current,
      tail = messages.at(-1),
      previous = lastTail.current;
    if(lastGroup.current!==selected){readingAnchor.current=null;nearBottom.current=!focusId;}
    if (el && nearBottom.current) {
      restoreViewport();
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
    if(!nearBottom.current)restoreViewport();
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
      rememberAnchor();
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
  async function addFiles(files: FileList | File[], propagate = false) {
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
      if(propagate) throw Error("Attach up to 10 files, totaling 25 MB.");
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
      if(propagate) throw e;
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
        className={"channel-row " + (g.unread?"has-unread ":"") + (g.id === selected ? "is-selected" : "")}
        aria-label={g.name}
        aria-current={g.id === selected ? "page" : undefined}
        onClick={() => {
          closeInlineSearch(false);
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
          <Icon name="chat" />
        )}
        <span>{g.name}</span>{!!g.unread&&<span className="unread-dot" aria-label={`${g.unread} unread messages`}/>}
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
      {collectionOpen&&<PrivateCollection key={session+":"+selected} onClose={()=>setCollectionOpen(false)} onPick={async(file,credit)=>{await addFiles([file],true);if(credit)setDrafts(d=>({...d,[selected]:{...(d[selected]??empty),body:[d[selected]?.body,credit].filter(Boolean).join("\n\n")}}));}}/>}
      {serverPanel}
      <header className={"server-header" + (searchOpen ? " is-searching" : "")}>
        <div className="server-identity">
          <h1 aria-label={serverName ?? "Your servers"}><button className="server-title" aria-label="Open server channels" onClick={() => { setSearchOpen(false); onToolView?.("chats"); setMode("home"); setMobileDetail(false); setSearchOpen(false); setInlineQuery(""); }}>{serverName ?? "Your servers"}</button></h1>
          <Button variant="quietPlain" size="compactIcon" aria-label="Settings" aria-pressed={toolView === "settings"} title="Settings" onClick={() => onToolView?.("settings")}><Icon name="settings" /></Button>
        </div>
      <nav className="workspace-tools" aria-label="Workspace navigation">
        <Button variant="quietPlain" size="compactIcon" aria-label="Search" onClick={()=>openInlineSearch()}><Icon name="search"/></Button>
        <Button variant="quietPlain" size="compactIcon" aria-label="Library" onClick={()=>{setSearchOpen(false);onToolView?.("library");}}><Icon name="image"/></Button>
        <IconMenu label="More tools" items={[{label:"People",icon:"group",onClick:()=>onToolView?.("people")},{label:"Saved messages",icon:"bookmark",onClick:()=>onToolView?.("saved")},{label:"Catch up",icon:"check",onClick:()=>onToolView?.("catch-up")},{label:"Settings",icon:"settings",onClick:()=>onToolView?.("settings")}].map(item=>({...item,icon:item.icon as "group",onClick:()=>{setSearchOpen(false);item.onClick();}}))}/>
      </nav>
      {searchOpen&&<div className="conversation-inline-search liquid-glass"><Icon name="search"/><input autoFocus type="search" aria-label="Search messages" placeholder={searchScope?"Search this conversation":`Search ${serverName ?? "this server"}`} value={inlineQuery} onChange={e=>setInlineQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Escape")closeInlineSearch();}}/><button className="icon-control" aria-label="Close search" onClick={()=>closeInlineSearch()}><Icon name="close"/></button></div>}
      </header>
      <aside className="slack-sidebar" aria-label="Conversations">
        <div className="workspace-status">
          <span />
          {history ? historyLabel(history) : serverSummary ?? "Connected to Signal"}
        </div>


        <div className="sidebar-search"><Icon name="search" />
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
                  onClick={onManageChannels ?? onManage}
                >
                  <Icon name="plus" />
                </Button>
              </div>
              {channelsOpen &&
                groups
                  .filter(
                    (g) =>
                      g.kind !== "direct" &&
                      (!channelIds || channelIds.includes(g.id)) &&
                      g.name.toLowerCase().includes(localSearch.toLowerCase()),
                  )
                  .map(conversation)}
              {channelIds?.length === 0 && <p className="sidebar-empty">No channels yet. Add any Signal channel you belong to.</p>}
              <Button
                variant="quietPlain"
                size="media"
                className="channel-row add-channel"
                onClick={onManageChannels ?? onManage}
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
                  (mode === "dm" || belongsToServer(g.id, serverScope)) &&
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
          Private conversations · Signal
        </div>
      </aside>
      <section
        className={
          "slack-conversation " + (panel && toolView!=="search" ? "conversation-covered" : "")
        }
        aria-label={group?.name ?? "Conversation"}
      >

        {searchOpen&&<InlineSearch query={inlineQuery} group={searchScope} groups={searchScope?undefined:groups.filter(g=>belongsToServer(g.id,serverScope)).map(g=>g.id)} onSelect={id=>{closeInlineSearch(false);onJump?.(id);}}/>}
        {(group || searchOpen) && (
            <header className="conversation-header">
              {group && <>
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
                <Icon name="chat" width={25} height={25} />
              )}
              <h2>{group.name}</h2>
              <div className="conversation-header-actions">
                <Button variant="quietPlain" size="compactIcon" aria-label="Search conversation" onClick={()=>openInlineSearch(selected)}><Icon name="search"/></Button>
                <IconMenu label="Conversation options" items={[{label:"People",icon:"group",onClick:()=>setPeople(!people)},{label:tab==="files"?"Messages":"Shared files",icon:tab==="files"?"chat":"file",onClick:()=>setTab(tab==="files"?"messages":"files")},{label:"Signal settings",icon:"settings",onClick:onManage}]}/>
              </div>
              </>}

            </header>
        )}
        {group ? (
          <>

            <div className="conversation-body">
              <div className="conversation-main">
                <div
                  className="slack-messages"
                  role="log"
                  aria-label="Messages"
                  aria-live="polite"
                  ref={scroll}
                  onWheel={event => { if (event.deltaY !== 0) startReading(); }}
                  onTouchMove={startReading}
                  onPointerDown={e=>{if(e.clientX>=e.currentTarget.getBoundingClientRect().right-16)startReading();}}
                  onKeyDown={e=>{if(["ArrowUp","ArrowDown","PageUp","PageDown","Home","End"," "].includes(e.key))startReading();}}
                  onScroll={() => {
                    const el = scroll.current!;
                    if(el.scrollHeight - el.scrollTop - el.clientHeight < 8) nearBottom.current=true;
                    setShowLatest(el.scrollHeight - el.scrollTop - el.clientHeight > Math.max(160,el.clientHeight*.6));
                    if (nearBottom.current) {setNewMessages(0);readingAnchor.current=null;} else rememberAnchor();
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
                          startReading();
                          void onOlder().catch(() => {});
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
                          name={"chat"}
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
                              : "This is the beginning of this Signal conversation."}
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
                            (compact ? "compact " : "") + (m.outgoing ? "outgoing" : "incoming") + (group.kind === "direct" ? " direct" : "")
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
                            {!compact && !m.outgoing && group.kind !== "direct" && (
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
                              </div>
                            )}
                            <ChatMessageContent message={m} onJump={onJump} onPerson={onPerson} onReact={onReact} onSave={onSave} onReply={reply=>{update({reply});textarea.current?.focus();}} />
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
                          <Icon name="close"/>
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
                        const active=mentionAt(draft.body,e.currentTarget.selectionStart,e.currentTarget.selectionEnd);
                        setMentionQuery(group.kind!=="direct" ? active?.query ?? null : null);
                      }}
                      onKeyDown={(e) => {
                        if (e.nativeEvent.isComposing) return;
                        if (mentionQuery !== null && e.key === "Escape") {
                          e.preventDefault(); e.stopPropagation(); setMentionQuery(null); return;
                        }
                        if (mentionQuery !== null && (e.key === "Enter" || e.key === "Tab") && !matching.length) {
                          if(e.key === "Enter")e.preventDefault();
                          return;
                        }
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
                          if (e.key === "Enter" || e.key === "Tab") {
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
                              onMouseDown={e=>e.preventDefault()}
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
                        <div className="composer-add-menu" ref={composerMenuRoot}>
                        <Button variant="quietPlain" size="compactIcon" aria-label="Add to message" aria-expanded={composerMenu} onClick={() => setComposerMenu(!composerMenu)}><Icon name="plus" /></Button>
                        {composerMenu && <div className="composer-menu-panel" aria-label="Message attachments">
                        <Button variant="quietPlain" size="compactIcon" aria-label="Your collection" disabled={busy||!!uploading} onClick={()=>{setComposerMenu(false);setCollectionOpen(true);}}><Icon name="image"/><span>Your collection</span></Button>
                        <Button variant="quietPlain" size="compactIcon" aria-label="Choose photos" disabled={busy || !!uploading || !onUpload} onClick={()=>{setComposerMenu(false);photoInput.current?.click();}}><Icon name="image"/><span>Photos</span></Button>
                        <Button
                          variant="quietPlain"
                          size="compactIcon"
                          aria-label="Attach files"
                          disabled={busy || !!uploading || !onUpload}
                          onClick={() => { setComposerMenu(false); fileInput.current?.click(); }}
                        >
                          <Icon name="file" /><span>Attach files</span>
                        </Button>
                        <Button
                          variant="quietPlain"
                          size="compactIcon"
                          aria-label="Add a link"
                          onClick={() => { setComposerMenu(false); setLinkOpen(!linkOpen); }}
                        >
                          <Icon name="link" /><span>Add a link</span>
                        </Button>
                        </div>}
                        </div>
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
                    <input ref={photoInput} hidden type="file" accept="image/*,video/*" multiple aria-label="Photos to attach" onChange={e=>{if(e.target.files)void addFiles(e.target.files);e.target.value="";}}/>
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
                    Members of your Signal channels can appear in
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
          <div className="inbox-landing">
            <h2>Pick up where you left off</h2>
            <p>{groups.some(g=>g.unread)?"Unread conversations first. Everything else is right here.":"Your recent conversations, all together."}</p>
            <div className="suggested-conversations">{conversationSuggestions(groups.filter(g=>belongsToServer(g.id,serverScope))).map(g=><button key={g.id} className={g.unread?"has-unread":""} onClick={()=>{onSelect(g.id);setMobileDetail(true);}}><Avatar identity={g.id} name={g.name} src={g.avatar} size={40}/><span><strong>{g.name}</strong><small>{g.preview||(g.kind==="direct"?"Direct message":"Channel")}</small></span>{!!g.unread&&<span className="unread-dot" aria-label="Unread messages"/>}<Icon name="chevron"/></button>)}</div>
            {!groups.some(g=>belongsToServer(g.id,serverScope))&&<Button onClick={onManageChannels??onManage}><Icon name="plus"/>Add channels</Button>}
          </div>
        )}
      </section>
      {panel && toolView!=="search" && <section className="workspace-panel">{panel}</section>}
    </main>
  );
}
