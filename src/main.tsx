import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { api, type Group, type Message } from "./api";
import "./style.css";
function App() {
  const [me, setMe] = useState<any>(null),
    [ready, setReady] = useState(false),
    [error, setError] = useState("");
  const [groups, setGroups] = useState<Group[]>([]),
    [selected, setSelected] = useState(""),
    [messages, setMessages] = useState<Message[]>([]);
  const [manage, setManage] = useState(false),
    [candidates, setCandidates] = useState<Group[]>([]),
    [busy, setBusy] = useState(false),
    [body, setBody] = useState("");
  const [consent, setConsent] = useState(false),
    [query, setQuery] = useState("");
  const refreshMe = () => api("/me").then(setMe);
  useEffect(() => {
    void refreshMe()
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);
  useEffect(() => {
    if (!me) return;
    const tick = () => {
      void refreshMe().catch(() => {});
    };
    const timer = setInterval(tick, 3000);
    return () => clearInterval(timer);
  }, [!!me]);
  useEffect(() => {
    if (!me?.linked) return;
    let cancelled = false;
    const tick = () =>
      api<Group[]>("/groups")
        .then((g) => {
          if (!cancelled) {
            setGroups(g);
            setSelected((s) =>
              g.some((x) => x.id === s) ? s : (g[0]?.id ?? ""),
            );
          }
        })
        .catch((e) => {
          if (!cancelled) setError(e.message);
        });
    void tick();
    const timer = setInterval(tick, 15000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [me?.linked, manage]);
  useEffect(() => {
    setMessages([]);
    if (!selected) return;
    let cancelled = false;
    const tick = () =>
      api<Message[]>("/messages?group=" + encodeURIComponent(selected))
        .then((m) => {
          if (!cancelled) setMessages(m);
        })
        .catch((e) => {
          if (!cancelled) {
            setMessages([]);
            setError(e.message);
          }
        });
    void tick();
    const timer = setInterval(tick, 3000);
    return () => {
      cancelled = true;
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
  async function act(fn: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!ready)
    return (
      <main className="welcome">
        <p>Opening your space…</p>
      </main>
    );
  if (!me)
    return (
      <main className="welcome">
        <div className="wordmark">
          ◈ cosign <span>bridge</span>
        </div>
        <div className="welcome-card">
          <span className="eyebrow">A LITTLE LESS NOISE</span>
          <h1>
            Your people.
            <br />
            One quiet place.
          </h1>
          <p>
            The Signal conversations that matter to your community, together in
            a focused inbox.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void act(async () => {
                await api("/login", {
                  name: f.get("name"),
                  password: f.get("password"),
                });
                await refreshMe();
              });
            }}
          >
            <label>
              Username
              <input name="name" autoComplete="username" required />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </label>
            <button disabled={busy} className="primary">
              {busy ? "Signing in…" : "Enter your space →"}
            </button>
          </form>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <small>Invite-only · Independent of the Cosign app</small>
        </div>
        <footer>Built around Signal. Made for your community.</footer>
      </main>
    );
  return (
    <div className="shell">
      <aside>
        <div className="wordmark">
          ◈ cosign <span>bridge</span>
        </div>
        <div className="workspace">
          <span className="workspace-icon">C</span>
          <div>
            <strong>Your community</strong>
            <small>Only the conversations you came for</small>
          </div>
        </div>
        <label className="search">
          Find a conversation
          <input
            aria-label="Find a conversation"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chats…"
          />
        </label>
        <div className="section-label">
          CONVERSATIONS <span>{groups.length}</span>
        </div>
        <nav>
          {groups
            .filter((g) => g.name.toLowerCase().includes(query.toLowerCase()))
            .map((g) => (
              <button
                className={"chat " + (selected === g.id ? "active" : "")}
                key={g.id}
                onClick={() => {
                  setSelected(g.id);
                  setManage(false);
                  setBody("");
                }}
              >
                <span className="avatar">{g.name.slice(0, 1)}</span>
                <span>
                  <strong>{g.name}</strong>
                  <small>Signal group</small>
                </span>
              </button>
            ))}
        </nav>
        <div className="account">
          <span className="dot" />
          {me.name}
          <button
            onClick={() =>
              void act(async () => {
                await api("/logout", {});
                setMe(null);
                setMessages([]);
                setGroups([]);
                setSelected("");
              })
            }
          >
            Sign out
          </button>
        </div>
      </aside>
      <main className="inbox">
        <header>
          <div>
            <span className="eyebrow">COSIGN BRIDGE</span>
            <h2>
              {manage
                ? "Community settings"
                : (groups.find((g) => g.id === selected)?.name ??
                  "A space for your people")}
            </h2>
          </div>
          {me.admin && me.linked && (
            <button
              onClick={() =>
                void act(async () => {
                  setCandidates(await api("/admin/groups"));
                  setManage(!manage);
                })
              }
            >
              {manage ? "Back to chats" : "Manage groups"}
            </button>
          )}
        </header>
        {error && (
          <div role="alert" className="error banner">
            {error}
            <button onClick={() => setError("")}>Dismiss</button>
          </div>
        )}
        {!me.linked ? (
          <section className="empty">
            <div className="orb">↗</div>
            <h1>Bring your community along.</h1>
            <p>
              Link Signal once. Your approved Cosign groups will appear here.
            </p>
            <div className="notice">
              <strong>Understand the connection</strong>
              <p>
                This hosted bridge holds a linked-device key and can decrypt
                messages arriving for your Signal account. Only approved group
                text is saved in this inbox. Other chats are discarded by the
                app. Signal’s own local state still includes account and group
                metadata.
              </p>
              <label className="check">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                I understand and want to link this account.
              </label>
            </div>
            {me.link?.status === "waiting" ? (
              <>
                <img
                  className="qr"
                  src={me.link.qr}
                  alt="Signal linked device QR code"
                />
                <p>
                  In Signal: Settings → Linked devices → Link new device.
                  <br />
                  Scan this code from another screen.
                </p>
              </>
            ) : (
              <button
                className="primary"
                disabled={!consent || busy}
                onClick={() =>
                  void act(async () => {
                    await api("/link", { consent: true });
                    await refreshMe();
                  })
                }
              >
                {busy ? "Connecting to Signal…" : "Link Signal →"}
              </button>
            )}
            {me.link?.error && <p role="alert">{me.link.error}</p>}
            <small>
              New text messages only. Attachments, calls, reactions, and
              historical import are not supported in this preview.
            </small>
          </section>
        ) : manage ? (
          <section className="settings">
            <h3>Choose the community’s groups</h3>
            <p>
              Only explicitly approved groups appear in the inbox. Each person
              must already be a member on Signal. Removing a group deletes its
              stored messages.
            </p>
            {candidates.map((g) => (
              <label className="group-setting" key={g.id}>
                <span>{g.name}</span>
                <input
                  type="checkbox"
                  checked={g.allowed}
                  disabled={busy}
                  onChange={(e) => {
                    const enabled = e.target.checked;
                    void act(async () => {
                      await api("/admin/groups", { id: g.id, enabled }, "PUT");
                      setCandidates(await api("/admin/groups"));
                    });
                  }}
                />
              </label>
            ))}
          </section>
        ) : !selected ? (
          <section className="empty">
            <div className="orb">◈</div>
            <h1>A quieter inbox starts here.</h1>
            <p>
              {me.admin
                ? "Open Manage groups to approve your first community chat."
                : "Your approved groups will appear after your community administrator adds them."}
            </p>
          </section>
        ) : (
          <>
            <section className="messages" aria-live="polite">
              <div className="day-label">Your focused conversation</div>
              {!messages.length && (
                <p className="empty-thread">
                  No messages yet. New text messages will appear here.
                </p>
              )}
              {messages.map((m) => (
                <article
                  className={"message " + (m.outgoing ? "outgoing" : "")}
                  key={m.id}
                >
                  <div className="message-meta">
                    <strong>
                      {m.outgoing ? "You" : m.sender.slice(0, 18)}
                    </strong>
                    <time>
                      {new Date(m.timestamp).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </time>
                    {m.expires && <span>Disappearing</span>}
                  </div>
                  <p>{m.body}</p>
                </article>
              ))}
            </section>
            <form
              className="composer"
              onSubmit={(e) => {
                e.preventDefault();
                const group = selected,
                  text = body;
                void act(async () => {
                  await api("/messages", {
                    group,
                    body: text,
                    requestId: crypto.randomUUID(),
                  });
                  setBody("");
                  setMessages(
                    await api("/messages?group=" + encodeURIComponent(group)),
                  );
                });
              }}
            >
              <textarea
                aria-label="Message"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="A message for your people…"
                maxLength={10000}
                rows={2}
              />
              <div>
                <small>Sent as you on Signal · Text-only preview</small>
                <button className="primary" disabled={busy || !body.trim()}>
                  {busy ? "Sending…" : "Send ↗"}
                </button>
              </div>
            </form>
          </>
        )}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
