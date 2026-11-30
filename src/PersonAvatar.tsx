import type { ComponentProps, CSSProperties } from "react";
import { Avatar as BaseAvatar } from "@bridge/ui/Avatar";
import { avatarColor } from "../shared/avatarColor";
export function Avatar({ identity, ...props }: Omit<ComponentProps<typeof BaseAvatar>, "src"> & { src?: string | null; identity?: string }) {
  return <span className="person-avatar" style={{ "--person-color": avatarColor(identity || props.name || "unknown") } as CSSProperties}>
    <BaseAvatar src={props.src} {...props} shape="rounded" fallback="initials" failureFallback="initials" />
  </span>;
}
