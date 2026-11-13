"use client";

import type { CSSProperties } from "react";
import { SkeletonBox } from "skullet/react";

// The outer span preserves flex/grid sizing and space-* margins from existing callers.
// Skullet fills that box without measuring the DOM or overriding responsive dimensions.
const style: CSSProperties = {
  "--skullet-animation": "none",
  "--skullet-base": "var(--color-surface)",
} as CSSProperties;

/** Non-measuring Skullet box for reserved image/control space and inline loading lanes. */
const cornerClasses = { sm: "rounded-sm", lg: "rounded-lg", xl: "rounded-xl", full: "rounded-full" };
export function SkeletonBlock({ className = "", corners }: { className?: string; corners?: keyof typeof cornerClasses }) {
  return <span aria-hidden="true" className={`block ${corners ? cornerClasses[corners] : ""} ${className}`}><SkeletonBox width="100%" height="100%" radius="inherit" style={style} /></span>;
}
