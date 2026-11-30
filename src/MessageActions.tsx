import { confirmReaction } from "./motion";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@bridge/ui/Button";
import { TextField } from "@bridge/ui/Field";
import { Tooltip } from "@bridge/ui/Tooltip";
import { Icon } from "./Icons";
import type { Message } from "../shared/types";
import { Emoji } from "./Emoji";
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
    [touchOpen, setTouchOpen] = useState(false),
    [copied, setCopied] = useState(false),
    [saving, setSaving] = useState(false),
    [custom, setCustom] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState<{ emoji: string } | null>(null);
  const pending = useRef<{ key: string; id: string } | null>(null);
  const root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    picker = useRef<HTMLDivElement>(null);
  const id = useId(),
    keyboard = useRef(false);
  const [position, setPosition] = useState({ left: 0, top: 0, above: false });
  function dismiss(restore = false) {
    setOpen(false);
    setTouchOpen(false);
    if (restore) trigger.current?.focus({ preventScroll: true });
  }
  function showPicker() {
    document.dispatchEvent(
      new CustomEvent("bridge-message-actions", { detail: id }),
    );
    setOpen((v) => !v);
    setError("");
  }
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);
  useLayoutEffect(() => {
    if (!open || !picker.current || !trigger.current) return;
    const anchor = trigger.current.getBoundingClientRect(),
      box = picker.current.getBoundingClientRect(),
      above =
        innerHeight - anchor.bottom < box.height + 16 &&
        anchor.top > box.height + 16;
    setPosition({
      left: Math.max(
        12,
        Math.min(anchor.right - box.width, innerWidth - box.width - 12),
      ),
      top: Math.max(
        12,
        above
          ? anchor.top - box.height - 8
          : Math.min(anchor.bottom + 8, innerHeight - box.height - 12),
      ),
      above,
    });
    picker.current
      .querySelector<HTMLButtonElement>(".emoji-choice")
      ?.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => {
    if (!open && !touchOpen) return;
    function outside(e: Event) {
      if (
        e.target instanceof Node &&
        !root.current?.contains(e.target) &&
        !picker.current?.contains(e.target)
      )
        dismiss();
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        dismiss(true);
      }
    }
    function scroll(e: Event) {
      if (e.target instanceof Node && picker.current?.contains(e.target))
        return;
      dismiss();
    }
    function other(e: Event) {
      if ((e as CustomEvent).detail !== id) dismiss();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape, true);
    document.addEventListener("bridge-message-actions", other);
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", scroll);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape, true);
      document.removeEventListener("bridge-message-actions", other);
      window.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", scroll);
    };
  }, [open, touchOpen, id]);
  useLayoutEffect(() => {
    if (!confirmed) return;
    const chip = Array.from(root.current?.querySelectorAll<HTMLElement>("[data-reaction]") ?? []).find(el => el.dataset.reaction === confirmed.emoji);
    if (chip) { confirmReaction(chip); setConfirmed(null); }
  }, [confirmed, message.reactions]);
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
      if (!remove) setConfirmed({ emoji });
      dismiss(true);
      setCustom("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div
      className="message-interactions"
      ref={root}
      data-actions-open={open || touchOpen || undefined}
    >
      {!!message.reactions?.length && (
        <div className="reaction-bar" role="group" aria-label="Message reactions">
          {message.reactions?.map((r) => (
            <Button
              key={r.emoji}
              data-reaction={r.emoji}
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
              title={r.people.length ? r.people.join(", ") : `${r.count} ${r.count===1?"person":"people"}${r.mine?" · Click to remove your reaction":" · Click to react"}`}
              disabled={busy || !onReact}
              onClick={() => void react(r.emoji, r.mine)}
            >
              <Emoji>{r.emoji}</Emoji>
              <span className="reaction-count">{r.count.toLocaleString()}</span>
            </Button>
          ))}
        </div>
      )}
      <Button
        className="message-actions-toggle"
        variant="quietMuted"
        size="compactIcon"
        aria-label="Message actions"
        aria-expanded={touchOpen}
        onClick={() => {
          document.dispatchEvent(
            new CustomEvent("bridge-message-actions", { detail: id }),
          );
          setTouchOpen((v) => !v);
        }}
      >
        <Icon name="more" />
      </Button>
      <div
        className="message-action-row"
        role="group"
        onPointerLeave={() => {
          if (!open && !touchOpen && document.documentElement.dataset.input !== "keyboard" && root.current?.contains(document.activeElement)) {
            (document.activeElement as HTMLElement)?.blur();
          }
        }}
        aria-label="Message actions"
      >
        {onReact && (
          <Tooltip id={id + "-react"} content="Add reaction" portal compact>
            <Button
              ref={trigger}
              variant="quietMuted"
              size="compactIcon"
              onPointerDown={() => {
                keyboard.current = false;
              }}
              onKeyDown={() => {
                keyboard.current = true;
              }}
              onClick={(e) => {
                keyboard.current = e.detail === 0;
                showPicker();
              }}
              aria-expanded={open}
              aria-haspopup="dialog"
              aria-controls={open ? id + "-picker" : undefined}
              aria-describedby={id + "-react"}
              aria-label="React to message"
            >
              <Icon name="smile" />
            </Button>
          </Tooltip>
        )}
        {onReply && (
          <Tooltip id={id + "-reply"} content="Reply to message" portal compact>
            <Button
              variant="quietMuted"
              size="compactIcon"
              aria-label="Reply"
              aria-describedby={id + "-reply"}
              onClick={() => {
                dismiss();
                onReply(message);
              }}
            >
              <Icon name="reply" />
            </Button>
          </Tooltip>
        )}
        {onSave && (
          <Tooltip
            id={id + "-save"}
            content={message.saved ? "Open in Follow-ups" : "Save for later"}
            portal
            compact
          >
            <Button
              variant="quietMuted"
              size="compactIcon"
              className={message.saved ? "is-saved" : ""}
              aria-label={message.saved ? "Saved" : "Save"}
              aria-describedby={id + "-save"}
              aria-pressed={!!message.saved}
              disabled={saving}
              onClick={() => {
                setSaving(true);
                void onSave(message)
                  .catch((e) => setError(e.message))
                  .finally(() => setSaving(false));
              }}
            >
              <Icon name="bookmark" />
            </Button>
          </Tooltip>
        )}
        <Tooltip
          id={id + "-copy"}
          content={copied ? "Copied" : "Copy message text"}
          portal
          compact
        >
          <Button
            variant="quietMuted"
            size="compactIcon"
            aria-label={copied ? "Copied" : "Copy message text"}
            aria-describedby={id + "-copy"}
            disabled={!message.body}
            onClick={() =>
              void navigator.clipboard
                .writeText(message.body)
                .then(() => setCopied(true))
                .catch(() =>
                  setError(
                    "Could not copy. Select the message text to copy it.",
                  ),
                )
            }
          >
            <Icon name={copied ? "check" : "copy"} />
          </Button>
        </Tooltip>
      </div>
      {open &&
        createPortal(
          <div
            ref={picker}
            id={id + "-picker"}
            className="reaction-picker message-reaction-popover"
            style={{
              left: position.left,
              top: position.top,
              transformOrigin: position.above ? "bottom right" : "top right",
            }}
            data-keyboard={keyboard.current || undefined}
            role="dialog"
            aria-label="Choose a reaction"
            onKeyDown={(e) => {
              if (!(e.target instanceof HTMLButtonElement)) return;
              const buttons = [
                  ...picker.current!.querySelectorAll<HTMLButtonElement>(
                    ".emoji-choice",
                  ),
                ],
                index = buttons.indexOf(e.target);
              if (index < 0) return;
              const delta = {
                ArrowRight: 1,
                ArrowLeft: -1,
                ArrowDown: 4,
                ArrowUp: -4,
              }[e.key];
              if (delta !== undefined) {
                e.preventDefault();
                buttons[
                  (index + delta + buttons.length) % buttons.length
                ]?.focus();
              }
            }}
          >
            <div className="reaction-picker-heading">
              <span>Add a reaction</span>
              <Button
                variant="quietMuted"
                size="compactIcon"
                aria-label="Close reactions"
                onClick={() => dismiss(true)}
              >
                <Icon name="close" />
              </Button>
            </div>
            <div className="reaction-emoji-grid">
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
                  className="emoji-choice"
                  variant="quietPlain"
                  size="compactIcon"
                  aria-label={"React " + e}
                  disabled={busy}
                  onClick={() => void react(e)}
                >
                  <Emoji>{e}</Emoji>
                </Button>
              ))}
            </div>
            <div className="reaction-custom">
              <TextField
                label="Custom emoji"
                placeholder="Paste any emoji"
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                showCount={false}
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
          </div>,
          document.body,
        )}
      <span className="sr-only" role="status">
        {copied ? "Message copied" : ""}
      </span>
      {error && (
        <p className="interaction-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
