import { useEffect, useRef, useState } from "react";
import { TextField } from "@cosign/ui/Field";
import { Icon } from "./Icons";
import { Button } from "@cosign/ui/Button";
import { StatusMessage } from "@cosign/ui/StatusMessage";
import { LoadingRows } from "./LoadingRows";
import { reconcileMessages } from "./messageState";
import { api, type Group, type Message, type Member, type Upload } from "./api";
import { ChooseChats, ConnectView, InboxView } from "./Views";
import { WorkspaceTools, type WorkspaceView } from "./WorkspaceTools";
import { HistoryImport } from "./HistoryImport";
type Me = {
  name: string;
  linked: boolean;
  link?: { status: string; qr?: string; error?: string };
};
const loadMembers = (id: string) =>
  api<Member[]>("/members?group=" + encodeURIComponent(id));
export function App() {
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
  const [groups, setGroups] = useState<Group[]>([]),
    [selected, setSelected] = useState(""),
    [messages, setMessages] = useState<Message[]>([]),
    [messagesLoading, setMessagesLoading] = useState(false),
    [choices, setChoices] = useState<Group[] | null>(null);
  useEffect(() => {
    if (!me?.linked) return;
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
  }, [me?.linked]);
  const currentGroup = useRef(selected);
  const historyStart = useRef<number | null>(null);
  const historyEpoch = useRef(0);
  const [hasOlder, setHasOlder] = useState(false);
  currentGroup.current = selected;
  const loadGroups = async () => {
    const result = await api<Group[]>("/groups");
    setGroups(result);
    setSelected((id) =>
      result.some((g) => g.id === id) ? id : (result[0]?.id ?? ""),
    );
    return result;
  };
  useEffect(() => {
    let alive = true;
    void api<Me>("/me")
      .then((m) => {
        if (alive) setMe(m);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);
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
    if (!me?.linked) return;
    let active = true;
    void loadGroups()
      .then((g) => {
        if (active && !g.length)
          void api<Group[]>("/groups/available").then((c) => {
            if (active) setChoices(c);
          });
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    const timer = setInterval(() => {
      if (!document.hidden)
        void loadGroups().catch((e) => {
          if (active) setError(e.message);
        });
    }, 12000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [me?.linked]);
  useEffect(() => {
    setMessages([]);
    setMessagesLoading(!!selected);
    historyStart.current = jump?.group === selected ? jump.timestamp : null;
    historyEpoch.current++;
    setHasOlder(!!jump);
    if (!selected) return;
    let active = true;
    const tick = () => {
      const epoch = historyEpoch.current;
      return api<Message[]>(
        "/messages?group=" +
          encodeURIComponent(selected) +
          (historyStart.current ? "&since=" + historyStart.current : ""),
      )
        .then((m) => {
          if (active && epoch === historyEpoch.current) {
            if (!historyStart.current) setHasOlder(m.length === 200);
            historyStart.current = m[0]?.timestamp ?? historyStart.current;
            setMessages(previous => reconcileMessages(previous, m));
            setMessagesLoading(false);
          }
        })
        .catch((e) => {
          if (active && epoch === historyEpoch.current) {
            setMessagesLoading(false);
            setError(e.message);
          }
        });
    };
    void tick();
    const timer = setInterval(() => {
      if (!document.hidden) void tick();
    }, 3000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [selected, jump?.id]);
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
      if (!me) await api("/session", { consent: true });
      try {
        await api("/link", { consent: true });
      } finally {
        setMe(await api<Me>("/me"));
      }
    });
  }
  return (
    <div className="app-shell">
      <header className="site-header">
        <a href="/" className="brand">
          Coslack
        </a>
        {me?.linked && view !== "search" && (
          <div
            className="global-search"
            title="Search messages (Ctrl+K / Cmd+K)"
          >
            <Icon name="search" />
            <TextField
              label="Search all messages"
              labelHidden
              appearance="menuSearch"
              placeholder="Search all messages"
              aria-keyshortcuts="Control+K Meta+K"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setView("search");
                setPersonId("");
              }}
            />
            <kbd className="search-shortcut" aria-hidden="true">
              {navigator.platform.includes("Mac") ? "Cmd" : "Ctrl"} K
            </kbd>
          </div>
        )}
        {me?.linked && (
          <div className="header-actions">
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
              onClick={() =>
                run(async () => setChoices(await api("/groups/available")))
              }
            >
              Choose chats
            </Button>
            <Button
              variant="quietMuted"
              size="compact"
              onClick={() => {
                if (
                  window.confirm(
                    "End this device’s session? You will need to link Signal again. Remove the linked device in Signal to revoke its key.",
                  )
                )
                  run(async () => {
                    await api("/logout", {});
                    setMe(null);
                    setChoices(null);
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
        )}
      </header>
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
      {!ready ? (
        <main className="loading-page">
          <LoadingRows label="Opening chats" />
        </main>
      ) : !me?.linked ? (
        <ConnectView link={me?.link} busy={busy} onConnect={connect} />
      ) : choices ? (
        <ChooseChats
          groups={choices}
          busy={busy}
          onBack={groups.length ? () => setChoices(null) : undefined}
          onSave={(ids) =>
            run(async () => {
              await api("/groups", { ids }, "PUT");
              await loadGroups();
              setChoices(null);
            })
          }
        />
      ) : (
        <InboxView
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
            const result = await response.json();
            if (!response.ok) throw Error(result.error ?? "Upload failed");
            return result as Upload;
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
          onManage={() =>
            run(async () => setChoices(await api("/groups/available")))
          }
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
    </div>
  );
}
