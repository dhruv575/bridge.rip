import { useEffect, useRef, useState } from "react";
import { Button } from "@cosign/ui/Button";
import { StatusMessage } from "@cosign/ui/StatusMessage";
import { CosignLoader } from "@cosign/ui/CosignLoader";
import { api, type Group, type Message } from "./api";
import { ChooseChats, ConnectView, InboxView } from "./Views";
type Me = {
  name: string;
  linked: boolean;
  link?: { status: string; qr?: string; error?: string };
};
export function App() {
  const [me, setMe] = useState<Me | null>(null),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [groups, setGroups] = useState<Group[]>([]),
    [selected, setSelected] = useState(""),
    [messages, setMessages] = useState<Message[]>([]),
    [choices, setChoices] = useState<Group[] | null>(null);
  const currentGroup = useRef(selected);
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
    if (!selected) return;
    let active = true;
    const tick = () =>
      api<Message[]>("/messages?group=" + encodeURIComponent(selected))
        .then((m) => {
          if (active) setMessages(m);
        })
        .catch((e) => {
          if (active) {
            setMessages([]);
            setError(e.message);
          }
        });
    void tick();
    const timer = setInterval(() => {
      if (!document.hidden) void tick();
    }, 3000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [selected]);
  useEffect(() => {
    const timer = setInterval(
      () =>
        setMessages((m) =>
          m.filter((x) => !x.expires || x.expires > Date.now()),
        ),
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
          Cosign <span>Bridge</span>
        </a>
        {me?.linked && (
          <div className="header-actions">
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
          <CosignLoader size={32} />
          <span>Opening chats</span>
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
          busy={busy}
          onSelect={setSelected}
          onManage={() =>
            run(async () => setChoices(await api("/groups/available")))
          }
          onSend={(body, requestId) =>
            action(async () => {
              const group = selected;
              await api("/messages", { group, body, requestId });
              const ms = await api<Message[]>(
                "/messages?group=" + encodeURIComponent(group),
              );
              if (currentGroup.current === group) setMessages(ms);
              await loadGroups();
            })
          }
        />
      )}
    </div>
  );
}
