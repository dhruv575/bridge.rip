import { GHOST_BODY_PATH, GHOST_EYES_PATH } from "./ghostIconGeometry";

/** The original anonymous-posting icon, shared by avatars and their switch. */
export function GhostIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className="shrink-0 text-white"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={GHOST_BODY_PATH} />
      <path d={GHOST_EYES_PATH} />
    </svg>
  );
}
