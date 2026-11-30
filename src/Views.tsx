import {PairExisting} from "./PairExisting";
import { GroupPicture, Photos } from "./Media";
import { Avatar } from "./PersonAvatar";
import { SkeletonBlock } from "@bridge/ui/SkeletonBlock";
import { Button } from "@bridge/ui/Button";
import { CheckboxField, TextAreaField, TextField } from "@bridge/ui/Field";
import { StatusMessage } from "@bridge/ui/StatusMessage";
import { BrandMark } from "./BrandMark";
import { useEffect, useRef, useState } from "react";
import type { Group, Message } from "../shared/types";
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
  const [pairing, setPairing] = useState(false);
  return (
    <main className={`connect-page${pairing ? " connect-page-pairing" : ""}`}>
      <section className="connect-panel">
        {pairing ? <Button variant="quietMuted" className="connect-back" onClick={() => setPairing(false)}><span aria-hidden="true">&#8592;</span> Back</Button> : <BrandMark size={44} />}
        <h1>{waiting ? "Scan with Signal" : pairing ? "Enter your code" : "Your Signal conversations, together."}</h1>
        {pairing ? <PairExisting onCancel={() => setPairing(false)} /> : waiting ? (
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
              Organize your chats into spaces that feel like yours.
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
            <Button variant="quietMuted" className="connect-secondary" onClick={() => setPairing(true)}>Connect existing account</Button>
          </>
        )}
        {link?.error && (
          <StatusMessage tone="danger">{link.error}</StatusMessage>
        )}
        {!pairing && <details className="privacy-note">
          <summary>Privacy</summary>
          <p>
            Connecting lets this server act as a linked Signal device and
            decrypt incoming messages. Messages and files from your selected
            channels and eligible direct conversations are saved encrypted for your devices. Signal
            temporarily downloads attachments before filtering; other
            attachments are deleted after processing. Signal account metadata
            remains on the server.
          </p>
          <p>
            Each device keeps a private session. You can revoke the bridge in
            Signal’s Linked devices settings.
            Save your history recovery key in Settings; we cannot recover it if you lose your devices.
          </p>
        </details>}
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
          <h1>Build your first server</h1>
          {onBack && (
            <Button variant="quietMuted" size="compact" onClick={onBack}>
              Cancel
            </Button>
          )}
        </div>
        <p className="selection-help">
          Start with any of your Signal channels. You can add more channels,
          rename this server, and create other servers whenever you like.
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
