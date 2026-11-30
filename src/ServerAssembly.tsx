import { useEffect, useRef, useState } from "react";
import type { Group } from "../shared/types";
import "./serverAssembly.css";
export function ServerAssembly({
  icon,
  name,
  chats,
  naming,
  expanded,
  preview,
  onNameChange,
  onIconPress,
  pickerOpen,
}: {
  icon: string;
  name: string;
  chats: Group[];
  naming: boolean;
  expanded: boolean;
  preview: boolean;
  onNameChange?: (name: string) => void;
  onIconPress?: () => void;
  pickerOpen?: boolean;
}) {
  const [active, setActive] = useState(""),
    [opened, setOpened] = useState(false);
  const [viewportHeight, setViewportHeight] = useState(window.innerHeight);
  const [narrow, setNarrow] = useState(window.innerWidth <= 600);
  useEffect(() => {
    const resize = () => {
      setViewportHeight(window.innerHeight);
      setNarrow(window.innerWidth <= 600);
    };
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const previous = useRef<string[]>([]);
  useEffect(() => {
    const added = chats.find((g) => !previous.current.includes(g.id));
    if (added) setActive(added.id);
    else if (!chats.some((g) => g.id === active)) setActive(chats[0]?.id || "");
    previous.current = chats.map((g) => g.id);
  }, [chats, active]);
  const selected = chats.find((g) => g.id === active);
  return (
    <div
      className={`server-assembly${naming ? " naming" : ""}${expanded ? " expanded" : ""}${opened ? " conversation-open" : ""}`}
      aria-label="Your server workspace"
      style={{ height: expanded ? Math.max(300, viewportHeight - 260) : 248 }}
    >
      <aside className="assembly-rail" aria-hidden="true">
        <span className="rail-home">↗</span>
        <i />
        <span className="rail-add">+</span>
      </aside>
      <div className="assembly-icon">
        <img src={icon} alt="Your server icon" />
        {naming && (
          <button
            className="assembly-edit-icon"
            aria-label="Edit server icon"
            aria-expanded={pickerOpen}
            onClick={onIconPress}
          >
            <span aria-hidden="true">+</span>
          </button>
        )}
      </div>
      {naming && (
        <div className="assembly-edit-title">
          <input
            aria-label="Server name"
            placeholder="Name your server"
            value={name}
            onChange={(e) => onNameChange?.(e.target.value)}
            maxLength={80}
          />
          <span aria-hidden="true">&#9998;</span>
        </div>
      )}
      {naming && (
        <button
          className="assembly-edit-hint"
          onClick={onIconPress}
          aria-expanded={pickerOpen}
        >
          Change icon
        </button>
      )}
      <section
        className="assembly-guide"
        aria-hidden={naming || (opened && narrow)}
        inert={naming || (opened && narrow)}
      >
        <div className="assembly-title">
          {name || "Your server"}
          <span>⌄</span>
        </div>
        <div className="assembly-section">Channels</div>
        <div className="assembly-channels">
          {chats.map((g) => (
            <button
              className="assembly-channel"
              key={g.id}
              aria-label={`Preview channel ${g.name}`}
              aria-pressed={active === g.id}
              onClick={() => {
                setActive(g.id);
                if (expanded) setOpened(true);
              }}
            >
              <span className="channel-mark">▤</span>
              <span>{g.name}</span>
              <i />
            </button>
          ))}
          {!chats.length && (
            <div
              className="assembly-placeholders"
              aria-label="No channels selected"
            >
              {[80, 60, 72].map((w, i) => (
                <div key={i}>
                  <span>▤</span>
                  <i style={{ width: w }} />
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
      <section
        className="assembly-conversation"
        aria-label="Conversation preview"
      >
        <div className="assembly-chat-title">
          <button
            aria-label="Back to preview channels"
            onClick={() => setOpened(false)}
          >
            ‹
          </button>
          <span>{selected?.name || "Your conversations"}</span>
          <span>⌕</span>
        </div>
        <div className="assembly-chat-body">
          <div className="assembly-chat-avatar">{selected?.name[0] || "↗"}</div>
          <strong>{selected?.name || name}</strong>
          <p>
            {preview
              ? "Your conversation will live here."
              : "Ready to open in Bridge."}
          </p>
        </div>
        <div className="assembly-composer" aria-hidden="true">
          <span>+</span>
          <span>Message</span>
          <span>↑</span>
        </div>
      </section>
    </div>
  );
}
