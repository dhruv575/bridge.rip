import type { ComponentProps, CSSProperties } from "react";
import { Avatar as CosignAvatar } from "@cosign/ui/Avatar";
import { avatarColor } from "./avatarColor";
export function Avatar({ identity, ...props }: Omit<ComponentProps<typeof CosignAvatar>, "src"> & { src?: string | null; identity?: string }) {
  return <span className="person-avatar" style={{ "--person-color": avatarColor(identity || props.name || "unknown") } as CSSProperties}>
    <CosignAvatar src={props.src} {...props} shape="rounded" fallback="initials" failureFallback="initials" />
  </span>;
}
