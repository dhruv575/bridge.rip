import { useRef, useState } from "react";
import { Button } from "@cosign/ui/Button";
import { TextField } from "@cosign/ui/Field";
import type { Message } from "./api";
export function QuotedMessage({
  message,
  onJump,
}: {
  message: Message;
  onJump?: (id: string) => void;
}) {
  const q = message.quote;
  if (!q) return null;
  return (
    <Button
      variant="quietPlain"
      size="media"
      className="quoted-message"
      disabled={!q.id}
      onClick={() => q.id && onJump?.(q.id)}
      aria-label={"Reply to " + q.name + ": " + q.body}
    >
      <span>
        Replying to <strong>{q.name}</strong>
      </span>
      <span>{q.body}</span>
    </Button>
  );
}
export function MessageActions({
  message,
  onReact,
  onReply,
  onSave,
}: {
  message: Message;
  onReact?: (
    id: string,
    emoji: string,
    remove: boolean,
    requestId: string,
  ) => Promise<void>;
  onReply?: (m: Message) => void;
  onSave?: (m: Message) => Promise<void>;
}) {
  const [open, setOpen] = useState(false),
    [custom, setCustom] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const pending = useRef<{ key: string; id: string } | null>(null);
  async function react(emoji: string, remove = false) {
    if (!onReact || busy) return;
    const key = emoji + ":" + remove;
    pending.current =
      pending.current?.key === key
        ? pending.current
        : { key, id: crypto.randomUUID() };
    setBusy(true);
    setError("");
    try {
      await onReact(message.id, emoji, remove, pending.current.id);
      pending.current = null;
      setOpen(false);
      setCustom("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="message-interactions">
      <div className="reaction-bar">
        {message.reactions?.map((r) => (
          <Button
            key={r.emoji}
            variant="quietPlain"
            size="compact"
            className={"reaction-chip " + (r.mine ? "mine" : "")}
            aria-pressed={r.mine}
            aria-label={
              r.emoji +
              " " +
              r.count +
              " reactions" +
              (r.mine ? ", including you" : "")
            }
            title={r.people.join(", ")}
            disabled={busy || !onReact}
            onClick={() => void react(r.emoji, r.mine)}
          >
            {r.emoji}
            <span>{r.count}</span>
          </Button>
        ))}
      </div>
      <div className="message-action-row">
        {onReact && (
          <Button
            variant="quietMuted"
            size="compact"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-label="React to message"
          >
            React
          </Button>
        )}
        {onReply && (
          <Button
            variant="quietMuted"
            size="compact"
            onClick={() => onReply(message)}
          >
            Reply
          </Button>
        )}
        {onSave && (
          <Button
            variant="quietMuted"
            size="compact"
            onClick={() => {
              void onSave(message).catch((e) => setError(e.message));
            }}
          >
            {message.saved ? "Saved" : "Save"}
          </Button>
        )}
      </div>
      {open && (
        <div
          className="reaction-picker"
          role="group"
          aria-label="Choose a reaction"
        >
          {[
            "\u{1f44d}",
            "\u{2764}\u{fe0f}",
            "\u{1f602}",
            "\u{1f389}",
            "\u{1f64f}",
            "\u{1f440}",
            "\u{1f525}",
            "\u{2705}",
          ].map((e) => (
            <Button
              key={e}
              variant="quietPlain"
              size="compactIcon"
              aria-label={"React " + e}
              disabled={busy}
              onClick={() => void react(e)}
            >
              {e}
            </Button>
          ))}
          <TextField
            label="Custom emoji"
            labelHidden
            placeholder="Emoji"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            maxLength={40}
          />
          <Button
            size="compact"
            disabled={!custom || busy}
            onClick={() => void react(custom)}
          >
            Add
          </Button>
        </div>
      )}
      {error && (
        <p className="interaction-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
