import {Onboarding,OnboardingPreview} from "./Onboarding";
import {BrandMark} from "./BrandMark";
import { fetchWithDeadline } from "./request";
import {warmSearch,setSearchActive} from "./searchHistory";
import { mergeMessageDelta, type MessageDelta } from "./messageDelta";
import { useEffect, useRef, useState } from "react";
import { Button } from "@cosign/ui/Button";
import { StatusMessage } from "@cosign/ui/StatusMessage";
import { LoadingRows } from "./LoadingRows";
import { reconcileMessages } from "./messageState";
import { api, decodeResponse, type Group, type Message, type Member, type Upload } from "./api";
import { ConnectView, InboxView } from "./Views";
import { WorkspaceTools, type WorkspaceView } from "./WorkspaceTools";
import { HistoryImport } from "./HistoryImport";
import { VaultUnlock } from "./VaultControls";
import { useServers } from "./useServers";
import { ServerPicker } from "./ServerPicker";
type Me = {
  id: string;
  vaultKey: string;
  vaultLocked: boolean;
  name: string;
  linked: boolean;
  link?: { status: string; qr?: string; error?: string };
};
const loadMembers = (id: string) =>
  api<Member[]>("/members?group=" + encodeURIComponent(id));
export function App() {
  const [firstSetup,setFirstSetup]=useState(false),[recoveryReminder,setRecoveryReminder]=useState(false);
  const [onboardingPreview,setOnboardingPreview]=useState(false);
  const [search, setSearch] = useState(""),
    [view, setView] = useState<WorkspaceView>("chats"),
    [personId, setPersonId] = useState(""),
    [jump, setJump] = useState<{
      id: string;
      group: string;
      timestamp: number;
    } | null>(null);
  const navigate = (v: WorkspaceView) => {
    setView(v);
    setSearch("");
    setPersonId("");
  };
  useEffect(() => {
    if (view !== "search") return;
    const input = document.querySelector<HTMLInputElement>(".tools-page input");
    input?.focus();
    input?.setSelectionRange(input.value.length, input.value.length);
  }, [view]);
  async function openMessage(id: string) {
    const m = await api<Message>("/message/" + id);
    const destination = servers.servers.find(s => s.id === servers.selected && s.channels.includes(m.groupId!)) ?? servers.servers.find(s => s.channels.includes(m.groupId!));
    if (destination) servers.select(destination.id);
    setView("chats");
    setSearch("");
    setJump({ id, group: m.groupId!, timestamp: m.timestamp });
    setSelected(m.groupId!);
  }
  async function openDM(recipient: string) {
    const result = await api<{ id: string }>("/direct", { recipient });
    await loadGroups();
    setSelected(result.id);
    setJump(null);
    setView("chats");
    setSearch("");
  }
  async function refreshMessages() {
    if (!selected) return;
    const ms = await api<Message[]>(
      "/messages?group=" +
        encodeURIComponent(selected) +
        (historyStart.current ? "&since=" + historyStart.current : ""),
    );
    if (currentGroup.current === selected) setMessages(previous => reconcileMessages(previous, ms));
  }

  const [me, setMe] = useState<Me | null>(null),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [connectionError,setConnectionError]=useState("");
  const [startupError,setStartupError]=useState("");
  const [startupRevision,setStartupRevision]=useState(0);
  const [groups, setGroups] = useState<Group[]>([]),
    [selected, setSelected] = useState(""),
    [messages, setMessages] = useState<Message[]>([]),
    [messagesLoading, setMessagesLoading] = useState(false);
  const servers = useServers(api, me?.linked && !me.vaultLocked ? me.id : "");
  useEffect(()=>{
    if(!me?.linked||me.vaultLocked)return;
    setSearchActive(!document.hidden);
    let stop=document.hidden?()=>{}:warmSearch(api);
    const visibility=()=>{stop();setSearchActive(!document.hidden);stop=document.hidden?()=>{}:warmSearch(api);};
    document.addEventListener("visibilitychange",visibility);
    return()=>{stop();document.removeEventListener("visibilitychange",visibility);};
  },[me?.id,me?.linked,me?.vaultLocked]);
  useEffect(()=>{try{setRecoveryReminder(!!me?.id&&localStorage.getItem("bridge.recoveryPrompt."+me.id)==="pending");}catch{}},[me?.id]);
  function finishFirstSetup(){setFirstSetup(false);setRecoveryReminder(true);try{localStorage.setItem("bridge.recoveryPrompt."+me!.id,"pending");}catch{}}
  const [serverEditRequest, setServerEditRequest] = useState(0);
  const channelIds = servers.current?.channels ?? [];
  useEffect(() => {
    if (channelIds && !selected.startsWith("dm:") && !channelIds.includes(selected) && jump?.group !== selected) {
      setSelected(channelIds[0] ?? ""); setJump(null);
    }
  }, [channelIds, selected, jump?.group]);
  useEffect(() => {
    if (!me?.linked || me.vaultLocked) return;
    const shortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setView("search");
        setPersonId("");
        requestAnimationFrame(() =>
          document
            .querySelector<HTMLInputElement>(".tools-page input")
            ?.focus(),
        );
      }
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, [me?.linked, me?.vaultLocked]);
  const currentGroup = useRef(selected);
  const currentView = useRef(view);
  currentView.current = view;
  const historyStart = useRef<number | null>(null);
  const historyEpoch = useRef(0);
  const [hasOlder, setHasOlder] = useState(false);
  currentGroup.current = selected;
  const ownerRef=useRef(me?.id);ownerRef.current=me?.id;
  const groupRequest=useRef<{owner:string|undefined;promise:Promise<Group[]>}|null>(null);
  useEffect(()=>{
    setFirstSetup(false);setGroups([]);setMessages([]);setSelected("");setJump(null);
    setConnectionError("");historyStart.current=null;historyEpoch.current++;setHasOlder(false);
  },[me?.id]);
  const loadGroups = async () => {
    const owner=ownerRef.current;
    if(groupRequest.current && groupRequest.current.owner===owner)return groupRequest.current.promise;
    const promise=api<Group[]>("/groups").then(result=>{
      if(ownerRef.current!==owner)return [];
      setGroups(result);setConnectionError("");
      // The server selection owns the initial channel. Picking a directory's
      // first row here briefly loads/decrypts an unrelated conversation.
      setSelected(id=>result.some(g=>g.id===id)?id:"");
      return result;
    }).finally(()=>{if(groupRequest.current?.promise===promise)groupRequest.current=null;});
    groupRequest.current={owner,promise};return promise;
  };
  useEffect(() => {
    let alive = true;
    void api<Me>("/me")
      .then((m) => {
        if (alive) {setMe(m);setStartupError("");}
      })
      .catch((e) => {if(alive && e.status!==401)setStartupError("Could not open your chats. Please retry.");})
      .finally(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, [startupRevision]);
  useEffect(() => {
    if (!me || me.linked) return;
    let active = true;
    const timer = setInterval(() => {
      void api<Me>("/me")
        .then((m) => {
          if (active) setMe(m);
        })
        .catch(() => {});
    }, 2000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [!!me, me?.linked]);
  useEffect(() => {
    if (!me?.linked || me.vaultLocked) return;
    let active = true;
    void loadGroups()
      .catch((e) => {
        if (active) setConnectionError(e.message);
      });
    const timer = setInterval(() => {
      if (!document.hidden)
        void loadGroups().catch((e) => {
          if (active) setConnectionError(e.message);
        });
    }, 12000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [me?.id, me?.linked, me?.vaultLocked]);
  useEffect(() => {
    setMessages([]);
    setMessagesLoading(!!selected);
    historyStart.current = jump?.group === selected ? jump.timestamp : null;
    historyEpoch.current++;
    setHasOlder(!!jump);
    if (!selected || !me?.linked || me.vaultLocked) return;
    let active = true, reading = false;
    let syncCursor:number|undefined;
    const tick = () => {
      if(reading)return;reading=true;
      const epoch = historyEpoch.current;
      return api<MessageDelta>("/messages/sync?group="+encodeURIComponent(selected)+(syncCursor===undefined?"":"&cursor="+syncCursor))
        .then(async delta=>{
          const context=syncCursor===undefined&&jump?.group===selected?await api<Message[]>("/messages?group="+encodeURIComponent(selected)+"&since="+jump.timestamp):undefined;
          if(active&&epoch===historyEpoch.current){syncCursor=delta.cursor;setConnectionError("");if(delta.reset)setHasOlder(context?true:!!delta.hasOlder);setMessages(previous=>{const result=context??mergeMessageDelta(previous,delta);historyStart.current=result[0]?.timestamp??null;return result;});if(!delta.reset&&delta.messages.some(m=>m.timestamp<(historyStart.current??0)))setHasOlder(true);setMessagesLoading(false);}
        })
        .catch((e) => {
          if (active && epoch === historyEpoch.current) {
            setMessagesLoading(false);
            if(e.status===403){setMessages([]);setError(e.message);}else setConnectionError("Reconnecting. Your conversation is still here.");
          }
        }).finally(()=>{reading=false;});
    };
    void tick();
    const timer = setInterval(() => {
      if (!document.hidden && currentView.current === "chats") void tick();
    }, 3000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [selected, jump?.id, me?.id, me?.linked, me?.vaultLocked]);
  useEffect(() => {
    const timer = setInterval(
      () =>
        setMessages((m) => {
          const alive = m.filter((x) => !x.expires || x.expires > Date.now());
          return alive.length === m.length ? m : alive;
        }),
      1000,
    );
    return () => clearInterval(timer);
  }, []);
  async function action(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
      throw e;
    } finally {
      setBusy(false);
    }
  }
  const run = (fn: () => Promise<void>) => {
    void action(fn).catch(() => {});
  };
  function connect() {
    run(async () => {
      if (!me) await api("/session", { consent: true, explicitServer: true });
      try {
        await api("/link", { consent: true });
      } finally {
        setMe(await api<Me>("/me"));
      }
    });
  }
  const accountActions = (
          <div className="account-actions">
            <HistoryImport
              onImported={() => {
                historyEpoch.current++;
                historyStart.current = null;
                setHasOlder(false);
                void loadGroups();
              }}
            />
            <Button
              variant="quietMuted"
              size="compact"
              onClick={() => {
                if (
                  window.confirm(
                    "End this device’s session? Other Bridge devices stay connected. Remove the linked device in Signal to disconnect the shared Signal connection entirely.",
                  )
                )
                  run(async () => {
                    await api("/logout", {});
                    setMe(null);

                    setGroups([]);
                    setMessages([]);
                    setSelected("");
                    setView("chats");
                    setJump(null);
                  });
              }}
            >
              End session
            </Button>
          </div>
  );
  return (
    <div className="app-shell">

      {error && (
        <div className="error-row">
          <StatusMessage tone="danger">{error}</StatusMessage>
          <Button
            variant="quietMuted"
            size="compact"
            onClick={() => setError("")}
          >
            Dismiss
          </Button>
        </div>
      )}
      {connectionError && me?.linked && <div className="connection-status" role="status">{connectionError}</div>}
      {startupError ? <main className="loading-page"><p>{startupError}</p><Button onClick={()=>{setStartupError("");setReady(false);setStartupRevision(n=>n+1);}}>Retry connection</Button></main> : !ready ? (
        <main className="loading-page">
          <div className="bridge-splash" role="status" aria-label="Opening Bridge"><BrandMark size={76}/><span>Bridge</span></div>
        </main>
      ) : me?.vaultLocked ? (
        <VaultUnlock id={me.id} expected={me.vaultKey} />
      ) : !me?.linked ? (
        <ConnectView link={me?.link} busy={busy} onConnect={connect} />
      ) : !servers.loaded ? (
        <main className="loading-page"><p>{servers.error||"Opening your servers…"}</p><Button onClick={()=>void servers.refresh()}>Retry</Button></main>
      ) : (!servers.servers.length || firstSetup) ? (
        <Onboarding key={me.id} model={{...servers,save:async(value,id)=>{setFirstSetup(true);try{return await servers.save(value,id);}catch(e){setFirstSetup(false);throw e;}}}} onClose={finishFirstSetup}/>
      ) : (
        <InboxView
          session={me.id}
          onRead={(id,through)=>setGroups(rows=>rows.map(g=>g.id===id&&(!g.lastIncoming||g.lastIncoming<=through)?{...g,unread:0}:g))}
          history={servers.current?.history}
          serverScope={servers.current}
          serverName={servers.current?.name}
          serverSummary={servers.current ? `${servers.current.channels.length} ${servers.current.channels.length === 1 ? "channel" : "channels"} · ${servers.current.people.length} ${servers.current.people.length === 1 ? "person" : "people"}` : undefined}
          serverId={servers.selected}
          channelIds={channelIds}
          onManageChannels={() => setServerEditRequest(n => n + 1)}
          serverPanel={<ServerPicker model={servers} groups={groups} editRequest={serverEditRequest} onSelect={id => {
            void loadGroups();
            servers.select(id); setSelected(servers.servers.find(s => s.id === id)?.channels[0] ?? (id ? "" : groups[0]?.id ?? ""));
            setJump(null); setView("chats"); setSearch("");
          }} />}
          groups={groups}
          selected={selected}
          messages={messages}
          loading={messagesLoading}
          busy={busy}
          hasOlder={hasOlder}
          onOlder={() =>
            action(async () => {
              const first = messages[0],
                group = selected;
              if (!first) return;
              const older = await api<Message[]>(
                "/messages?group=" +
                  encodeURIComponent(group) +
                  "&before=" +
                  first.timestamp +
                  "&beforeId=" +
                  first.id,
              );
              if (currentGroup.current !== group) return;
              historyEpoch.current++;
              historyStart.current = older[0]?.timestamp ?? first.timestamp;
              setHasOlder(older.length === 200);
              setMessages((ms) =>
                [
                  ...new Map([...older, ...ms].map((m) => [m.id, m])).values(),
                ].sort(
                  (a, b) =>
                    a.timestamp - b.timestamp || a.id.localeCompare(b.id),
                ),
              );
            })
          }
          search=""
          toolView={view}
          onToolView={navigate}
          panel={
            view !== "chats" ? (
              <WorkspaceTools
                accountActions={accountActions}
                onEditServer={() => setServerEditRequest(n => n + 1)}
                key={view + personId}
                view={view}
                query={search}
                onQuery={setSearch}
                groups={groups}
                personId={personId}
                onPerson={(id) => {
                  setPersonId(id);
                  setSearch("");
                }}
                onClose={() => navigate("chats")}
                onJump={(id) => run(() => openMessage(id))}
                onDM={(id) => run(() => openDM(id))}
              />
            ) : undefined
          }
          onLatest={()=>setJump(null)}
          focusId={jump?.group === selected ? jump.id : undefined}
          onJump={(id) => run(() => openMessage(id))}
          onReact={async (id, emoji, remove, requestId) => {
            await api("/messages/" + id + "/reactions", {
              emoji,
              remove,
              requestId,
            });
            await refreshMessages();
          }}
          onSave={async (m) => {
            if (m.saved) navigate("saved");
            else {
              await api("/saved/" + m.id, { state: "saved" }, "PUT");
              await refreshMessages();
            }
          }}
          onMembers={loadMembers}
          onPerson={(recipient) => {
            setPersonId(recipient);
            setView("people");
            setSearch("");
          }}
          onUpload={async (file, group) => {
            const response = await fetch(
              "/api/uploads?group=" + encodeURIComponent(group),
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/octet-stream",
                  "X-File-Name": encodeURIComponent(file.name),
                },
                body: file,
              },
            );
            return decodeResponse<Upload>(response);
          }}
          onRemoveUpload={(id) => {
            void api("/uploads/" + id, undefined, "DELETE").catch(() => {});
          }}
          onSelect={(id) => {
            setSelected(id);
            setJump(null);
            setView("chats");
            setSearch("");
          }}
          onManage={() => setServerEditRequest(n => n + 1)}
          onSend={(body, requestId, options) =>
            action(async () => {
              const group = selected;
              await api("/messages", { group, body, requestId, ...options });
              const ms = await api<Message[]>(
                "/messages?group=" +
                  encodeURIComponent(group) +
                  (historyStart.current
                    ? "&since=" + historyStart.current
                    : ""),
              );
              if (currentGroup.current === group) setMessages(previous => reconcileMessages(previous, ms));
              await loadGroups();
            })
          }
        />
      )}
      {recoveryReminder&&!firstSetup&&<div className="onboarding-preview-footer"><button onClick={()=>navigate("settings")}>Save recovery key</button><button onClick={()=>{setRecoveryReminder(false);try{localStorage.setItem("bridge.recoveryPrompt."+me!.id,"saved");}catch{}}}>I've saved it</button></div>}
      <footer className="onboarding-preview-footer"><button onClick={()=>setOnboardingPreview(true)}>Try onboarding</button></footer>
      {onboardingPreview&&<OnboardingPreview onClose={()=>setOnboardingPreview(false)}/>}
    </div>
  );
}
