import type { ReactNode } from "react";
import { CosignLoader } from "./CosignLoader";
import motion from "./motion.module.css";

const tones = {
  neutral: "border-line-strong text-muted-strong",
  success: "border-success bg-success-subtle text-success",
  warning: "border-warning bg-warning-subtle text-warning",
  danger: "border-danger bg-danger-subtle text-danger",
} as const;

/**
 * A direct sentence about state. Semantic colour only when the state needs
 * it; the left rule is the non-colour cue.
 *
 * It resolves in where it stands rather than flying in from a corner: these
 * belong to the form that produced them, so the entry only has to say the
 * sentence is new.
 */
export function StatusMessage({
  tone = "neutral",
  children,
  className = "",
  pending = false,
  spinnerOnly = false,
  bordered = true,
}: {
  tone?: keyof typeof tones;
  children: ReactNode;
  className?: string;
  pending?: boolean;
  spinnerOnly?: boolean;
  bordered?: boolean;
}) {
  if (spinnerOnly) {
    return (
      <p role="status" className={`inline-flex text-muted-strong ${className}`}>
        <span aria-hidden="true" className="inline-flex size-4 shrink-0">
          <CosignLoader size={16} />
        </span>
        <span className="sr-only">{children}</span>
      </p>
    );
  }
  return (
    <p
      role={tone === "danger" ? "alert" : "status"}
      className={`${bordered ? "border-l-2" : ""} px-4 py-3 text-sm ${motion.statusEnter} ${tones[tone]} ${className}`}
    >
      {pending ? (
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="inline-flex size-4 shrink-0">
            <CosignLoader size={16} />
          </span>
          {children}
        </span>
      ) : children}
    </p>
  );
}
