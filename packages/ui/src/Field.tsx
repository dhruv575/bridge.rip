"use client";

import { observeResize, setStylePropertyIfChanged } from "./observeResize";
import type {
  ComponentPropsWithRef,
  CSSProperties,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";
import { useId, useLayoutEffect, useRef } from "react";
import { Button, focusRing } from "./Button";
import styles from "./Field.module.css";

/** The bordered control box shared by every text-like input. */
const fieldSurfaceClassName = "rounded-[var(--bridge-radius-small)] border border-line-strong bg-background/80 outline-none transition-[border-color,background-color,box-shadow] duration-150 placeholder:text-muted hover:bg-background focus:border-foreground focus:bg-background focus:shadow-[0_0_0_3px_color-mix(in_oklch,var(--foreground)_10%,transparent)] disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger";
const boxInputClassName = `${focusRing} ${fieldSurfaceClassName} min-h-10 w-full px-3 py-2.5 type-body-small`;
export const inputClassName = `${boxInputClassName} mt-2`;
const headerSearchBaseClassName =
  "h-11 w-full rounded-none border-0 bg-transparent pr-0 type-caption outline-none transition-colors placeholder:text-muted sm:h-10";
const headerSearchInputClassName =
  `${headerSearchBaseClassName} border-b border-line focus:border-foreground`;
const compactInputClassName = `${focusRing} mt-1 min-h-11 w-full border border-line-strong bg-background px-2 py-1 type-caption outline-none placeholder:text-muted focus:border-foreground aria-invalid:border-danger sm:min-h-8`;
/** Small inline controls aligned with `size="sm"` buttons, without label spacing. */
const smallInputClassName = `${focusRing} block h-11 min-h-11 w-full border border-line-strong bg-background px-2 py-1 type-caption outline-none placeholder:text-muted focus:border-foreground aria-invalid:border-danger sm:h-9 sm:min-h-9`;
const underlineInputClassName = `${focusRing} min-h-9 w-full border-0 border-b border-line bg-transparent px-0 py-2 text-sm leading-5 outline-none placeholder:text-muted focus:border-foreground aria-invalid:border-danger`;
/** 16px on narrow screens prevents iOS Safari from zooming the chat on focus. */
const messageComposerInputClassName = `${focusRing} min-h-9 w-full resize-none overflow-hidden border-0 border-b border-line bg-transparent px-0 py-2 text-base leading-5 outline-none placeholder:text-muted focus:border-foreground aria-invalid:border-danger sm:text-sm`;
/** The same composer inside a dock that draws its own divider. Its padding centers one line in the 44px auto-grow minimum. */
const plainMessageComposerInputClassName = `${focusRing} block min-h-9 w-full resize-none overflow-hidden border-0 bg-transparent px-0 py-3 text-base leading-5 outline-none placeholder:text-muted sm:text-sm`;
const prominentUnderlineInputClassName = `${focusRing} min-h-9 w-full border-0 border-b border-line bg-transparent px-0 py-2 type-subheading leading-7 outline-none placeholder:text-muted focus:border-foreground aria-invalid:border-danger`;
const answerInputClassName = `${focusRing} min-w-0 w-full border-0 bg-transparent p-0 type-subheading text-foreground outline-none placeholder:text-muted disabled:opacity-50`;
const inlineBoxInputClassName = `${focusRing} min-h-10 w-full border border-line-strong bg-background px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-foreground aria-invalid:border-danger`;
/** Sits level with `size="sm"` buttons: same height, same type. */
const railSearchInputClassName = `${focusRing} min-h-9 w-full border border-line-strong bg-background px-3 py-1.5 type-caption outline-none placeholder:text-muted focus:border-foreground aria-invalid:border-danger`;
/** Rail search with room for a control inside its right edge. */
const railSearchTrailingInputClassName = `${railSearchInputClassName} pr-10`;
const searchUnderlineInputClassName = `${focusRing} h-10 w-full rounded-none border-0 border-b border-line bg-transparent px-0 py-2 type-caption outline-none transition-colors placeholder:text-muted focus:border-foreground aria-invalid:border-danger`;
const plainSearchInputClassName = `${focusRing} h-10 w-full rounded-none border-0 bg-transparent px-0 py-2 type-caption outline-none placeholder:text-muted`;
const searchIconUnderlineInputClassName = `${focusRing} w-full border-0 border-b border-line bg-transparent py-2 pr-1 pl-6 text-sm outline-none placeholder:text-muted focus:border-foreground aria-invalid:border-danger`;
const searchStrongUnderlineInputClassName = `${focusRing} w-full border-0 border-b border-line-strong bg-transparent py-2 text-sm outline-none placeholder:text-muted focus:border-foreground aria-invalid:border-danger`;
const searchPillInputClassName = `${focusRing} h-12 w-full rounded-full border border-line-strong bg-background py-3 pr-5 pl-12 text-base outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted hover:shadow-md focus:border-line-strong focus:shadow-md aria-invalid:border-danger sm:h-12`;
const authUnderlineInputClassName = `${focusRing} mt-2 w-full border-0 border-b border-line-strong bg-transparent px-0 pb-2 type-subheading outline-none placeholder:text-muted disabled:opacity-50 aria-invalid:border-danger`;
const authCodeInputClassName = `${authUnderlineInputClassName} numeric tracking-code`;
const headlineUnderlineInputClassName = `${focusRing} min-h-12 w-full border-0 border-b border-line-strong bg-transparent px-0 py-2 type-section-heading font-medium leading-tight tracking-tight outline-none placeholder:text-muted focus:border-foreground aria-invalid:border-danger`;
const headlineInputClassName = `${focusRing} ${styles.headline} block min-h-9 w-full border-0 bg-transparent px-0 py-1 text-2xl font-medium leading-tight tracking-tight text-foreground outline-none placeholder:text-muted disabled:opacity-50`;
const compactComposerInputClassName = `${focusRing} ${styles.composerCompact} block min-h-16 w-full border-0 bg-transparent px-0 py-1 text-[1.0625rem] leading-6 text-foreground outline-none placeholder:text-muted disabled:opacity-50`;
const composerInputClassName = `${focusRing} min-h-11 w-full resize-none border-0 bg-transparent px-0 py-2.5 text-[1.0625rem] leading-6 outline-none transition-[min-height] duration-150 placeholder:text-muted focus:min-h-20 sm:min-h-20 sm:py-3`;
const searchComposerInputClassName = `${focusRing} ${styles.searchComposer} block min-h-20 w-full border-0 bg-transparent px-0 py-2 text-base leading-6 outline-none placeholder:text-muted`;
const noteInputClassName = `${focusRing} ${fieldSurfaceClassName} mt-2 min-h-28 w-full resize-none px-3 py-2.5 type-body-small leading-relaxed`;
const trailingActionInputClassName = `${inputClassName} pr-14`;
const compactTrailingActionInputClassName = `${compactInputClassName} pr-12`;

function Shell({
  id,
  label,
  helper,
  error,
  count,
  countPosition = "below",
  labelHidden,
  labelInside = false,
  children,
  className = "",
}: {
  id: string;
  label: string;
  helper?: string;
  error?: string | null;
  count?: string;
  countPosition?: "below" | "label";
  labelHidden?: boolean;
  labelInside?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const description = error ?? helper;
  return (
    <div className={`block ${className}`}>
      <div className={labelInside && !labelHidden ? styles.insetField : undefined}>
      <div className={countPosition === "label" ? "flex items-center justify-between gap-4" : undefined}>
        <label
          htmlFor={id}
          className={labelHidden ? "sr-only" : "type-caption font-medium"}
        >
          {label}
        </label>
        {countPosition === "label" && count && <span className="shrink-0 text-xs tabular-nums text-muted">{count}</span>}
      </div>
      {children}
      </div>
      {(description || (count && countPosition === "below")) && (
        <span
          id={`${id}-description`}
          className={`mt-1.5 flex justify-between gap-4 text-xs ${
            error ? "text-danger" : "text-muted"
          }`}
        >
          <span>{description}</span>
          {countPosition === "below" && count && <span className="shrink-0 tabular-nums">{count}</span>}
        </span>
      )}
    </div>
  );
}

type Common = {
  label: string;
  helper?: string;
  error?: string | null;
  className?: string;
  appearance?:
    | "headerSearch"
    | "awardsSearch"
    | "awardsPickerSearch"
    | "headerSearchPlain"
    | "headerSearchReveal"
    | "box"
    | "boxInset"
    | "boxFlush"
    | "boxComfortable"
    | "boxFlushRounded"
    | "boxCompact"
    | "boxCompactRounded"
    | "boxSmall"
    | "boxSmallRounded"
    | "pagination"
    | "inlineIdentity"
    | "inlineIdentityName"
    | "prose"
    | "underline"
    | "messageComposer"
    | "messageComposerPlain"
    | "underlineProminent"
    | "answer"
    | "inlineBox"
    | "searchUnderline"
    | "plainSearch"
    | "menuSearch"
    | "searchIconUnderline"
    | "searchStrongUnderline"
    | "searchPill"
    | "authUnderline"
    | "authCode"
    | "underlineHeadline"
    | "headline"
    | "composer"
    | "composerCompact"
    | "searchComposer"
    | "note"
    | "boxTrailingAction"
    | "boxTrailingActionCompact"
    | "railSearch"
    | "railSearchRounded"
    | "railSearchTrailing";
  labelHidden?: boolean;
  showCount?: boolean;
};


const textInputClasses: Partial<Record<NonNullable<Common["appearance"]>, string>> = {
  awardsSearch: styles.awardsSearch,
  awardsPickerSearch: styles.awardsPickerSearch,
  boxComfortable: styles.comfortable,
  inlineIdentity: `${focusRing} h-6 w-full min-w-0 border-0 border-b border-line bg-transparent p-0 text-xs leading-4 outline-none placeholder:text-muted focus:border-foreground aria-invalid:border-danger`,
  inlineIdentityName: `${focusRing} h-6 w-full min-w-0 border-0 bg-transparent p-0 text-base font-medium leading-6 outline-none placeholder:text-muted aria-invalid:border-danger`,
  boxSmallRounded: `${smallInputClassName} rounded-lg`,
  pagination: smallInputClassName,
  boxSmall: smallInputClassName,
  headerSearchReveal: `${headerSearchBaseClassName} pl-6`,
  headerSearch: `${headerSearchInputClassName} pl-6`,
  headerSearchPlain: `${headerSearchInputClassName} pl-0`,
  underline: underlineInputClassName,
  messageComposer: messageComposerInputClassName,
  answer: answerInputClassName,
  railSearch: railSearchInputClassName,
  railSearchRounded: `${railSearchInputClassName} rounded-lg`,
  railSearchTrailing: railSearchTrailingInputClassName,
  inlineBox: inlineBoxInputClassName,
  searchUnderline: searchUnderlineInputClassName,
  searchIconUnderline: searchIconUnderlineInputClassName,
  searchStrongUnderline: searchStrongUnderlineInputClassName,
  searchPill: searchPillInputClassName,
  authUnderline: authUnderlineInputClassName,
  authCode: authCodeInputClassName,
  boxCompact: compactInputClassName,
  boxTrailingAction: trailingActionInputClassName,
  boxTrailingActionCompact: compactTrailingActionInputClassName,
  plainSearch: plainSearchInputClassName,
  menuSearch: `${focusRing} block min-h-0 w-full rounded-md border-0 bg-transparent px-3 py-2 type-caption outline-none placeholder:text-muted`,
  boxFlushRounded: `${boxInputClassName} rounded-lg`,
  boxFlush: boxInputClassName,
};

const textAreaClasses: Partial<Record<NonNullable<Common["appearance"]>, string>> = {
  prose: styles.prose,
  boxComfortable: styles.comfortable,
  headline: headlineInputClassName,
  composerCompact: compactComposerInputClassName,
  underline: underlineInputClassName,
  messageComposer: messageComposerInputClassName,
  messageComposerPlain: plainMessageComposerInputClassName,
  searchComposer: searchComposerInputClassName,
  composer: composerInputClassName,
  note: noteInputClassName,
  underlineProminent: prominentUnderlineInputClassName,
  underlineHeadline: headlineUnderlineInputClassName,
};

function countLabel(value: unknown, maxLength: number | undefined) {
  return maxLength !== undefined && typeof value === "string"
    ? `${value.length}/${maxLength}`
    : undefined;
}

/**
 * The one labelled text input. Every input has a visible label; placeholder
 * text only demonstrates format. Pass `maxLength` to get a character count.
 */
export function TextField({
  label,
  helper,
  error,
  className,
  appearance = "box",
  labelHidden = false,
  showCount = true,
  countPlacement = labelHidden ? "inside" : "label",
  onClear,
  id: givenId,
  value,
  ref: forwardedRef,
  ...props
}: Common &
  ComponentPropsWithRef<"input"> & {
    countPlacement?: "below" | "inside" | "label";
    onClear?: () => void;
  }) {
  const generated = useId();
  const id = givenId ?? generated;
  const input = useRef<HTMLInputElement>(null);
  const count = showCount ? countLabel(value, props.maxLength) : undefined;
  const insideCount = countPlacement === "inside" ? count : undefined;
  const canClear = onClear && typeof value === "string" && value.length > 0;
  const describedBy =
    [
      helper || error ? `${id}-description` : undefined,
      insideCount ? `${id}-count` : undefined,
      props["aria-describedby"],
    ]
      .filter(Boolean)
      .join(" ") || undefined;
  const control = (
    <input
      ref={(element) => {
        input.current = element;
        if (typeof forwardedRef === "function") return forwardedRef(element);
        if (forwardedRef) forwardedRef.current = element;
      }}
      id={id}
      value={value}
      aria-invalid={error ? true : undefined}
      className={textInputClasses[appearance] ?? inputClassName}
      {...props}
      aria-describedby={describedBy}
      data-custom-clear={insideCount && onClear ? true : undefined}
    />
  );
  return (
    <Shell
      id={id}
      label={label}
      helper={helper}
      error={error}
      className={className}
      count={countPlacement !== "inside" ? count : undefined}
      countPosition={countPlacement === "label" ? "label" : "below"}
      labelHidden={labelHidden}
      labelInside={appearance === "boxInset"}
    >
      {insideCount ? (
        <div
          className={`relative ${styles.inlineCountControl}`}
          data-has-clear={canClear ? true : undefined}
          style={
            {
              "--field-count-width": `${insideCount.length}ch`,
            } as CSSProperties
          }
        >
          {control}
          <div className="absolute inset-y-0 right-3 flex items-center gap-1">
            <span
              id={`${id}-count`}
              className="pointer-events-none text-xs text-muted tabular-nums"
            >
              <span className="sr-only">Characters: </span>
              {insideCount}
            </span>
            {canClear && (
              <Button
                type="button"
                variant="quietMuted"
                size="tinyIcon"
                iconOnly
                aria-label="Clear search"
                disabled={props.disabled || props.readOnly}
                onClick={() => {
                  onClear();
                  input.current?.focus();
                }}
              >
                <span aria-hidden>×</span>
              </Button>
            )}
          </div>
        </div>
      ) : (
        control
      )}
    </Shell>
  );
}

export function TextAreaField({
  label,
  helper,
  error,
  className,
  appearance = "note",
  labelHidden = false,
  showCount = true,
  countPosition = "label",
  id: givenId,
  value,
  rows = 4,
  highlights,
  resizable = true,
  autoGrow = false,
  ref: forwardedRef,
  onScroll,
  ...props
}: Common &
  ComponentPropsWithRef<"textarea"> & {
    /** Hide the native resize grip while retaining scrolling for long text. */
      resizable?: boolean;
      /** Grow from the requested row count as content is entered. */
      autoGrow?: boolean | "unbounded";
      /** Display the character counter beside the label instead of below the field. */
      countPosition?: "below" | "label";
    /** Character ranges to emphasize without replacing native textarea editing. */
    highlights?: readonly { start: number; end: number }[];
  }) {
  const generated = useId();
  const id = givenId ?? generated;
  const input = useRef<HTMLTextAreaElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!autoGrow) return;
    const element = input.current;
    if (!element) return;
    const resize = () => {
      element.style.height = "auto";
      const border = element.offsetHeight - element.clientHeight;
      element.style.height = `${element.scrollHeight + border}px`;
    };
    resize();
    // Responsive panels and composer attachments can change width after the
    // window resize event. Observe the settled width; ignore our height writes.
    let width = element.clientWidth;
    return observeResize([element], () => {
      const nextWidth = element.clientWidth;
      if (nextWidth === width) return;
      width = nextWidth;
      resize();
    }, "Field.autoGrow");
  }, [autoGrow, value, appearance]);
  const decorated = appearance === "searchComposer" && highlights !== undefined;
  const text = String(value ?? "");
  const fragments: ReactNode[] = [];
  let offset = 0;
  for (const range of highlights ?? []) {
    if (
      range.start < offset ||
      range.end > text.length ||
      range.end <= range.start
    )
      continue;
    fragments.push(text.slice(offset, range.start));
    fragments.push(
      <strong key={range.start} className={styles.highlightWord}>
        {text.slice(range.start, range.end)}
      </strong>,
    );
    offset = range.end;
  }
  fragments.push(text.slice(offset), "\u200b");
  useLayoutEffect(() => {
    const element = input.current;
    const layer = mirror.current;
    if (!decorated || !element || !layer) return;
    const sync = () => {
      setStylePropertyIfChanged(layer, "width", `${element.clientWidth}px`);
      layer.scrollTop = element.scrollTop;
    };
    sync();
    return observeResize([element], sync, "Field");
  }, [decorated, text]);
  return (
    <Shell
      id={id}
      label={label}
      helper={helper}
      error={error}
      className={className}
        count={showCount ? countLabel(value, props.maxLength) : undefined}
        countPosition={countPosition}
      labelHidden={labelHidden}
      labelInside={appearance === "boxInset"}
    >
      <div className={decorated ? "relative" : undefined}>
        {decorated && (
          <div
            ref={mirror}
            aria-hidden="true"
            className={styles.textareaMirror}
          >
            {fragments}
          </div>
        )}
        <textarea
          ref={(element) => {
            input.current = element;
            if (typeof forwardedRef === "function")
              return forwardedRef(element);
            if (forwardedRef) forwardedRef.current = element;
          }}
          id={id}
          value={value}
          rows={rows}
          aria-describedby={helper || error ? `${id}-description` : undefined}
          aria-invalid={error ? true : undefined}
          className={`${textAreaClasses[appearance] ?? inputClassName} ${
            !resizable || appearance === "note"
              ? "resize-none overflow-y-auto"
              : appearance === "underline" ||
                  appearance === "messageComposer" ||
                  appearance === "messageComposerPlain" ||
                  appearance === "underlineProminent" ||
                  appearance === "underlineHeadline" ||
                  appearance === "composer"
                ? "resize-none overflow-hidden"
                : appearance === "searchComposer"
                  ? "resize-none overflow-y-auto"
                  : "resize-y"
          } ${decorated ? styles.highlightedTextarea : ""} ${autoGrow === "unbounded" ? styles.autoGrowUnbounded : autoGrow ? styles.autoGrow : ""}`}
          onScroll={(event) => {
            if (mirror.current)
              mirror.current.scrollTop = event.currentTarget.scrollTop;
            onScroll?.(event);
          }}
          {...props}
        />
      </div>
    </Shell>
  );
}

export function SelectField({
  label,
  helper,
  error,
  className,
  appearance = "box",
  labelHidden = false,
  showCount: _showCount,
  id: givenId,
  children,
  ...props
}: Common & SelectHTMLAttributes<HTMLSelectElement>) {
  void _showCount;
  const generated = useId();
  const id = givenId ?? generated;
  const compact = appearance === "boxCompact";
  const compactRounded = appearance === "boxCompactRounded";
  const rounded = appearance === "boxFlushRounded";
  const showArrow =
    !props.multiple && (props.size === undefined || props.size <= 1);
  return (
    <Shell
      id={id}
      label={label}
      helper={helper}
      error={error}
      className={className}
      labelHidden={labelHidden}
      labelInside={appearance === "boxInset"}
    >
      <div className={`relative ${rounded || compactRounded ? "" : compact ? "mt-1" : "mt-2"}`}>
        <select
          id={id}
          className={`${compactRounded ? `${focusRing} min-h-11 w-full rounded-lg border border-line-strong bg-background px-2.5 py-1 type-caption text-foreground hover:bg-surface outline-none focus:border-foreground sm:min-h-8` : rounded ? boxInputClassName : compact ? compactInputClassName : inputClassName} ${styles.select} ${rounded || compactRounded ? styles.selectRounded : ""} ${showArrow ? styles.withArrow : ""}`}
          {...props}
        >
          {children}
        </select>
        {showArrow && (
          <svg
            aria-hidden="true"
            focusable="false"
            viewBox="0 0 16 16"
            fill="none"
            className={`pointer-events-none absolute right-2.5 top-1/2 size-3 -translate-y-1/2 text-muted ${props.disabled ? "opacity-50" : ""}`}
          >
            <path
              d="m4 6 4 4 4-4"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </div>
    </Shell>
  );
}

/** A labelled checkbox; the label is the click target. */
export function CheckboxField({
  label,
  indeterminate = false,
  className = "",
  appearance = "label",
  align = "default",
  ...props
}: {
  label: ReactNode;
  indeterminate?: boolean;
  className?: string;
  appearance?:
    | "label"
    | "plain"
    | "plainStrong"
    | "divided"
    | "choice"
    | "menuChoice"
    | "segmented";
  align?: "default" | "filter" | "compactFilter";
} & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label
      className={`${appearance === "label" ? "label" : appearance === "segmented" ? "type-caption font-medium" : "type-body-small"} flex cursor-pointer ${appearance === "divided" ? "items-start gap-4 border-b border-line py-4" : "items-center gap-2"} ${appearance === "plainStrong" || appearance === "menuChoice" || appearance === "divided" ? "text-foreground" : appearance === "segmented" ? "text-muted-strong" : "text-muted hover:text-foreground"} has-disabled:cursor-not-allowed has-disabled:opacity-50 ${
        appearance === "choice"
          ? "border border-line px-3 py-2 has-checked:border-foreground has-checked:bg-surface"
          : appearance === "menuChoice"
            ? "min-h-11 border-0 px-3 py-2.5 transition-colors hover:bg-surface-subtle has-checked:bg-accent-subtle"
            : appearance === "segmented"
              ? "min-h-10 rounded-sm border border-line bg-surface px-3 transition-[color,background-color,border-color,box-shadow,transform] duration-150 hover:border-line-strong hover:text-foreground active:scale-[0.96] motion-reduce:transform-none has-checked:border-line-strong has-checked:bg-background has-checked:text-foreground has-checked:shadow-sm"
              : ""
      } ${align === "filter" ? "min-h-10 pb-1" : ""} ${
        align === "compactFilter" ? "min-h-8" : ""
      } ${className}`}
    >
      <input
        type="checkbox"
        ref={node => { if (node) node.indeterminate = indeterminate; }}
        className={
          appearance === "menuChoice"
            ? "sr-only"
            : `h-3.5 w-3.5 cursor-pointer accent-foreground ${appearance === "divided" ? "mt-1" : ""}`
        }
        {...props}
      />
      {label}
    </label>
  );
}
