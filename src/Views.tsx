import { GroupPicture, Photos } from "./Media";
import { Avatar } from "./PersonAvatar";
import { SkeletonBlock } from "@cosign/ui/SkeletonBlock";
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
        <CosignLoader size={48} settled />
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
            {busy && <div role="status" aria-label="Preparing Signal QR code" className="qr-frame"><SkeletonBlock className="qr-skeleton" corners="lg" /></div>}
            <p className="connect-description">
              Bring the Signal chats you choose into Coslack.
            </p>
            <Button
              size="comfortableRounded"
              disabled={busy}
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
            decrypt incoming messages. Messages and files from your selected
            channels and eligible direct conversations are saved. Signal
            temporarily downloads attachments before filtering; other
            attachments are deleted after processing. Signal account metadata
            remains on the server.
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
          Your selected channels and direct conversations with their members
          will appear in your workspace.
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
export { InboxView } from "./Workspace";
