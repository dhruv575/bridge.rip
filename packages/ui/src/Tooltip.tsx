"use client";

import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/** Immediate hover/focus help. The child control references id with aria-describedby. */
export function Tooltip({
  id,
  content,
  children,
  portal = false,
  bordered = true,
  compact = false,
  appearance = "default",
  previewOnTouch = false,
}: {
  id: string;
  content: ReactNode;
  children: ReactNode;
  /** Escape clipping containers such as horizontally scrolling tables. */
  portal?: boolean;
  /** Plain hover help without an outlined tooltip box. */
  bordered?: boolean;
  /** Fit short icon labels instead of reserving a paragraph-width box. */
  compact?: boolean;
  /** Rich, noninteractive evidence on a linked name. Keeps ordinary help unchanged. */
  appearance?: "default" | "quote";
  /** First tap reads the evidence; a second tap follows the child link. */
  previewOnTouch?: boolean;
}) {
  const root = useRef<HTMLSpanElement>(null);
  const touchPointer = useRef(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [touched, setTouched] = useState(false);
  const [position, setPosition] = useState<{ bottom?: number; right?: number; top?: number; left?: number; maxHeight?: number } | null>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const open = (hovered || focused || touched) && !dismissed;

  function positionTooltip() {
    if (!portal) return;
    const rect = root.current?.getBoundingClientRect();
    if (rect === undefined) return;
    if (appearance === "quote") {
      const width = Math.min(340, window.innerWidth - 32);
      const above = rect.top > window.innerHeight - rect.bottom && rect.top > 200;
      setPosition({
        left: Math.max(16, Math.min(rect.left, window.innerWidth - width - 16)),
        maxHeight: Math.max(80, (above ? rect.top : window.innerHeight - rect.bottom) - 24),
        ...(above ? { bottom: window.innerHeight - rect.top } : { top: rect.bottom }),
      });
      return;
    }
    setPosition({
      bottom: window.innerHeight - rect.top,
      right: Math.max(12, window.innerWidth - rect.right),
    });
  }

  function keepHovered() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setHovered(true);
  }

  function leave() {
    if (appearance === "quote") closeTimer.current = setTimeout(() => setHovered(false), 150);
    else setHovered(false);
  }

  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);

  useEffect(() => {
    if (!open) return;
    const dismissPreview = () => {
      setDismissed(true);
      setTouched(false);
      touchPointer.current = false;
    };
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismissPreview();
    };
    document.addEventListener("keydown", dismiss);
    const dismissOnMove = (event: Event) => {
      if (event.target instanceof Node && document.getElementById(id)?.contains(event.target)) return;
      dismissPreview();
    };
    const dismissOnOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target) && !document.getElementById(id)?.contains(event.target)) {
        dismissPreview();
      }
    };
    if (previewOnTouch) document.addEventListener("pointerdown", dismissOnOutside);
    if (portal) {
      window.addEventListener("scroll", dismissOnMove, true);
      window.addEventListener("resize", dismissOnMove);
    }
    return () => {
      document.removeEventListener("keydown", dismiss);
      window.removeEventListener("scroll", dismissOnMove, true);
      window.removeEventListener("resize", dismissOnMove);
      document.removeEventListener("pointerdown", dismissOnOutside);
    };
  }, [open, portal, previewOnTouch, id]);

  const tooltip = (
    <span
      id={id}
      role="tooltip"
      hidden={!open}
      onPointerEnter={() => { if (appearance === "quote") keepHovered(); }}
      onPointerLeave={() => { if (appearance === "quote") leave(); }}
      style={portal && position !== null ? {
        "--tooltip-bottom": position.bottom == null ? "auto" : `${position.bottom}px`,
        "--tooltip-right": position.right == null ? "auto" : `${position.right}px`,
        "--tooltip-top": position.top == null ? "auto" : `${position.top}px`,
        "--tooltip-left": position.left == null ? "auto" : `${position.left}px`,
        "--tooltip-max-height": position.maxHeight == null ? "none" : `${position.maxHeight}px`,
      } as CSSProperties : undefined}
      className={`${appearance === "quote" ? "w-[340px] max-w-[calc(100vw-2rem)]" : `${compact ? "w-max whitespace-nowrap" : "w-72"} max-w-[calc(100vw-3rem)]`} ${portal
        ? `fixed top-(--tooltip-top) left-(--tooltip-left) bottom-(--tooltip-bottom) right-(--tooltip-right) z-[60] ${appearance === "quote" ? "py-2" : "pb-2"}`
        : "absolute top-full right-0 z-50 pt-2"}`}
    >
      <span className={`block bg-background text-left font-normal text-foreground ${appearance === "quote" ? "max-h-(--tooltip-max-height) overflow-y-auto rounded-lg border border-line p-5 shadow-(--shadow-popover)" : `px-3 py-2 type-caption ${bordered ? "border border-line-strong shadow-sm" : ""}`}`}>
        {content}
      </span>
    </span>
  );

  return (
    <span
      ref={root}
      className="relative inline-flex"
      onPointerDownCapture={event => { touchPointer.current = event.pointerType === "touch"; }}
      onKeyDownCapture={() => { touchPointer.current = false; }}
      onClickCapture={event => {
        if (!(event.target instanceof Node) || !root.current?.contains(event.target)) return;
        if (!previewOnTouch || !touchPointer.current || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (!touched || dismissed) {
          event.preventDefault();
          positionTooltip();
          setTouched(true);
          setDismissed(false);
        } else {
          setTouched(false);
          setDismissed(true);
        }
      }}
      onPointerEnter={(event) => {
        if (event.pointerType === "touch") return;
        positionTooltip();
        keepHovered();
        setDismissed(false);
      }}
      onPointerLeave={leave}
      onFocusCapture={() => {
        if (previewOnTouch && touchPointer.current) return;
        positionTooltip();
        setFocused(true);
        setDismissed(false);
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setFocused(false);
          setTouched(false);
          touchPointer.current = false;
        }
      }}
    >
      {children}
      {portal
        ? open && position !== null && createPortal(tooltip, document.body)
        : tooltip}
    </span>
  );
}
