import { ServerAssembly } from "./ServerAssembly";
import { useEffect, useRef, useState } from "react";
import { GroupPicture } from "./Media";
import { useFirstServer } from "./useFirstServer";
import type { useServers } from "./useServers";
import { PairPhone } from "./PairPhone";
import "./onboarding.css";
import { palettes, symbols, serverArtwork } from "./serverArtwork";

export function Onboarding({
  model,
  onClose,
}: {
  model?: ReturnType<typeof useServers>;
  onClose: () => void;
}) {
  const f = useFirstServer(
    model
      ? {
          load: () => model.availableChannels(),
          save: (value) => model.save(value),
          requestId: () => crypto.randomUUID(),
        }
      : undefined,
  );
  const [phone, setPhone] = useState(false);
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (content.current) content.current.scrollTop = 0;
  }, [f.step, f.done]);
  const [color, setColor] = useState(0),
    [symbol, setSymbol] = useState(0),
    [finish, setFinish] = useState(1),
    [custom, setCustom] = useState(false),
    [example, setExample] = useState(0);
  useEffect(() => {
    if (!custom) f.setIcon(serverArtwork[`${color}-${symbol}-${finish}`]);
  }, [color, symbol, finish, custom]);
  const [iconError, setIconError] = useState("");
  async function chooseIcon(file?: File) {
    if (!file) return;
    setIconError("");
    try {
      if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 10000000)
        throw Error("Choose a PNG, JPEG or WebP under 10 MB.");
      const bitmap = await createImageBitmap(file);
      try {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 128;
        const size = Math.min(bitmap.width, bitmap.height);
        canvas
          .getContext("2d")!
          .drawImage(
            bitmap,
            (bitmap.width - size) / 2,
            (bitmap.height - size) / 2,
            size,
            size,
            0,
            0,
            128,
            128,
          );
        setCustom(true);
        f.setIcon(canvas.toDataURL("image/png"));
      } finally {
        bitmap.close();
      }
    } catch (e) {
      setIconError((e as Error).message);
    }
  }
  return (
    <main
      className="onboarding"
      style={
        {
          "--accent": palettes[color][2],
          "--tint": "#242427",
        } as React.CSSProperties
      }
    >
      <section className={`onboarding-panel${f.done ? " assembled" : ""}`}>
        <header>
          <button
            aria-label="Back"
            disabled={f.busy || f.done || f.step === (f.preview ? 0 : 2)}
            onClick={() => f.setStep(f.step - 1)}
          >
            ‹
          </button>
          <span>{f.preview ? "Preview" : "✓ Signal connected"}</span>
          {f.preview && <button onClick={onClose}>Close</button>}
        </header>
        <div
          className="onboarding-progress"
          aria-label={`Setup step ${f.step + 1} of 4`}
        >
          {[0, 1, 2, 3].map((n) => (
            <i key={n} data-active={n <= f.step} data-current={n === f.step} />
          ))}
        </div>
        <div ref={content} className="onboarding-content">
          <h1>
            {f.done
              ? "Your server is ready"
              : f.step === 0
                ? "Your chats, together"
                : f.step === 1
                  ? "Connect Signal"
                  : f.step === 2
                    ? "Create a server"
                    : "Choose chats"}
          </h1>
          {f.done && f.preview && (
            <p>This is your preview. Nothing was created.</p>
          )}
          {f.step === 0 && <p>Organize your Signal conversations.</p>}
          {f.step === 1 && !f.done ? (
            <div className="onboarding-stage">
              <div className="connection-scene">
                <div className="laptop">
                  bridge.rip<strong>&#8599;</strong>
                  <small>Connect Signal</small>
                </div>
                <div className="phone">
                  &#10003;<small>Bridge</small>
                </div>
              </div>
            </div>
          ) : (
            <ServerAssembly
              icon={f.icon || serverArtwork[`${color}-${symbol}-${finish}`]}
              name={
                f.name.trim() ||
                (f.step === 0
                  ? example
                    ? "The studio"
                    : "Weekend people"
                  : "")
              }
              naming={f.step === 2}
              expanded={f.done}
              preview={f.preview}
              chats={
                f.step === 0
                  ? f.rows.slice(example ? 2 : 0, example ? 4 : 2)
                  : f.selected
                      .map((id) => f.rows.find((g) => g.id === id))
                      .filter((g): g is NonNullable<typeof g> => !!g)
              }
            />
          )}
          {f.step === 0 && (
            <div className="example-switch">
              {["Weekend people", "The studio"].map((name, i) => (
                <button
                  key={name}
                  aria-pressed={example === i}
                  onClick={() => {
                    setExample(i);
                    setColor(i ? 2 : 0);
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
          {f.step === 1 && (
            <ol className="connection-steps">
              <li>Open bridge.rip on your laptop.</li>
              <li>Scan its code with Signal → Linked devices.</li>
              <li>Choose Continue on iPhone, then scan with Bridge.</li>
            </ol>
          )}
          {f.step === 2 && !f.done && (
            <div className="customization">
              <label className="onboarding-icon-picker">
                Upload your own icon
                <input
                  type="file"
                  aria-label="Server icon"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void chooseIcon(e.target.files?.[0])}
                />
              </label>
              <input
                className="server-name"
                aria-label="Server name"
                maxLength={80}
                placeholder="Name your space"
                value={f.name}
                onChange={(e) => f.setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && f.name.trim()) f.setStep(3);
                }}
              />
              <div className="art-control">
                <span>Color</span>
                <div>
                  {palettes.map((p, i) => (
                    <button
                      key={p[0]}
                      aria-label={p[0]}
                      aria-pressed={color === i && !custom}
                      className="color-choice"
                      onClick={() => {
                        setCustom(false);
                        setColor(i);
                      }}
                    >
                      <i style={{ background: p[1] }} />
                    </button>
                  ))}
                </div>
              </div>
              <div className="art-control">
                <span>Symbol</span>
                <div>
                  {symbols.map((label, i) => (
                    <button
                      key={label}
                      aria-label={label}
                      aria-pressed={symbol === i && !custom}
                      onClick={() => {
                        setCustom(false);
                        setSymbol(i);
                      }}
                    >
                      <img
                        src={serverArtwork[`${color}-${i}-0`]}
                        alt=""
                        width="36"
                        height="36"
                      />
                    </button>
                  ))}
                </div>
              </div>
              <div className="art-control">
                <span>Finish</span>
                <div>
                  {["Smooth", "Sculpted"].map((label, i) => (
                    <button
                      key={label}
                      aria-pressed={finish === i && !custom}
                      onClick={() => {
                        setCustom(false);
                        setFinish(i);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
          {!!iconError && <p role="alert">{iconError}</p>}
          {f.step === 3 && !f.done && (
            <>
              <input
                aria-label="Search Signal chats"
                placeholder="Search chats"
                value={f.query}
                onChange={(e) => f.setQuery(e.target.value)}
              />
              {f.loading && !f.rows.length && (
                <p role="status">Finding your Signal chats…</p>
              )}
              {f.visible.map((g) => (
                <label className="onboarding-chat" key={g.id}>
                  {g.avatar ? (
                    <GroupPicture src={g.avatar} />
                  ) : (
                    <span className="onboarding-avatar">{g.name[0]}</span>
                  )}
                  <span>{g.name}</span>
                  <input
                    type="checkbox"
                    disabled={f.busy}
                    checked={f.selected.includes(g.id)}
                    onChange={() => f.toggle(g.id)}
                  />
                </label>
              ))}
              {!f.loading && !f.visible.length && (
                <p>
                  {f.rows.length
                    ? "No chats match your search."
                    : "No Signal groups yet. We’ll keep checking while you’re here."}
                </p>
              )}
              {!f.preview && (
                <button disabled={f.loading} onClick={f.retry}>
                  Refresh chats
                </button>
              )}
            </>
          )}
          {!!f.error && <p role="alert">{f.error}</p>}
          {!f.preview && (
            <>
              <button onClick={() => setPhone(!phone)} aria-expanded={phone}>
                Continue on iPhone
              </button>
              {phone && (
                <div>
                  <h2>Scan with Bridge</h2>
                  <PairPhone />
                </div>
              )}
            </>
          )}
        </div>
        <footer>
          <button
            className="onboarding-primary"
            disabled={
              f.busy ||
              (f.step === 2 && !f.name.trim()) ||
              (f.step === 3 && !f.done && !f.selected.length)
            }
            onClick={() => {
              if (f.done) onClose();
              else if (f.step < 3) f.setStep(f.step + 1);
              else void f.create();
            }}
          >
            {f.busy
              ? "Creating server…"
              : f.done
                ? f.preview
                  ? "Finish preview"
                  : "Open server"
                : f.step === 0
                  ? "Connect Signal"
                  : f.step === 1
                    ? "Simulate connection"
                    : f.step === 2
                      ? "Choose chats"
                      : `${f.preview ? "Preview server" : "Create server"} · ${f.selected.length} chats`}
          </button>
        </footer>
      </section>
    </main>
  );
}

export function OnboardingPreview({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="onboarding-modal"
      aria-label="Onboarding preview"
      onCancel={onClose}
    >
      <Onboarding onClose={onClose} />
    </dialog>
  );
}
