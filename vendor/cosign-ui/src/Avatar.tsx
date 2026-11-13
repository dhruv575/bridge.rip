"use client";
import { publicMediaUrl } from "./publicMediaUrl";

import {
  type ComponentType,
  type CSSProperties,
  type ImgHTMLAttributes,
  useState,
} from "react";
import { initials } from "./initials";
import { GhostIcon } from "./GhostIcon";

export type AvatarImageProps = Omit<
  ImgHTMLAttributes<HTMLImageElement>,
  "width" | "height" | "alt"
> & {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  fill?: boolean;
  priority?: boolean;
  unoptimized?: boolean;
};
function NativeImage({
  fill,
  priority,
  unoptimized,
  alt,
  className,
  ...props
}: AvatarImageProps) {
  void unoptimized;
  // The extension has no Next image server. The web app supplies its Image adapter.
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      {...props}
      src={publicMediaUrl(props.src)}
      alt={alt}
      className={`${fill ? "absolute inset-0 h-full w-full" : ""} ${className ?? ""}`}
      loading={priority ? "eager" : "lazy"}
    />
  );
}

/**
 * The one avatar. People are round, organizations are square (the design
 * direction reserves circles for people). Missing or failed person photos use
 * the shared anonymous-person outline, independent of names or UI labels.
 */
export function Avatar({
  src,
  name,
  size = 28,
  imageSize,
  shape = "round",
  className = "",
  ring = false,
  appearance = "default",
  placement = "default",
  fill = false,
  fallback = shape === "round" ? "person" : "initials",
  failureFallback = "solid",
  priority = false,
  onImageError,
  imageComponent: Image = NativeImage,
}: {
  src: string | null | undefined;
  name: string;
  /** Pixel size of the square box. */
  size?: number;
  /** Source resolution for scaled charts and exports; does not change the box. */
  imageSize?: number;
  shape?: "round" | "square" | "rounded";
  className?: string;
  /** Page-coloured ring so stacked avatars read as separate discs. */
  ring?: boolean;
  appearance?:
    | "default"
    | "framed"
    | "profile"
    | "investor"
    | "logo"
    | "logoCompact"
    | "logoMark"
    | "companyMark"
    | "companyMarkUnframed";
  placement?: "default" | "composer";
  /** Fill a positioned parent, for profile-image media panels. */
  fill?: boolean;
  /** Person photos use the anonymous outline; initials are for company marks. */
  fallback?: "initials" | "person" | "ghost";
  /** Company-image failure treatment. Person photos always use the anonymous outline. */
  failureFallback?: "solid" | "initials";
  /** Eagerly load when this avatar is the page's above-the-fold hero image. */
  priority?: boolean;
  onImageError?: (url: string) => void;
  imageComponent?: ComponentType<AvatarImageProps>;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = src != null && failedSrc === src;
  const personFallback = shape === "round" || fallback === "person";
  const handleError = () => {
    if (src != null) setFailedSrc(src);
    if (src != null) onImageError?.(src);
  };
  const radius = shape === "round" ? "rounded-full" : shape === "rounded" ? "rounded-md" : "";
  const imageFit = appearance === "logo" || appearance === "logoCompact" || appearance === "logoMark" ? "object-contain" : "object-cover";
  const companyMark = appearance === "companyMark" || appearance === "companyMarkUnframed";
  const treatment =
    companyMark
      ? (appearance === "companyMark" ? "bg-surface" : "")
      : appearance === "framed"
      ? "border border-line bg-background p-0.5"
      : appearance === "logo"
        ? "border border-line bg-background object-contain p-1.5"
        : appearance === "logoCompact"
          ? "border border-line bg-background object-contain"
          : appearance === "profile"
            ? "border border-line-strong bg-surface object-cover"
            : appearance === "investor"
              ? "border-0 bg-foreground font-semibold text-background object-cover"
              : appearance === "logoMark"
                ? "bg-transparent [--image-outline:transparent]"
                : "bg-surface";
  const shared = `shrink-0 ${placement === "composer" ? "col-start-1 row-start-1" : ""} ${treatment} ${radius} ${ring ? "ring-2 ring-background" : ""} ${className}`;
  const sizeStyle = {
    "--dynamic-size": `${size}px`,
  } as CSSProperties;
  if (failed && failureFallback === "solid" && !personFallback) {
    return (
      <span
        aria-hidden
        className={`${fill ? "h-full w-full" : "dynamic-size"} block shrink-0 bg-current! rounded-none! opacity-100! ${placement === "composer" ? "col-start-1 row-start-1" : ""} ${className}`}
        style={fill ? undefined : sizeStyle}
      />
    );
  }
  if (src == null || src.trim() === "" || failed) {
    return (
      <span
        aria-hidden
        className={`${fill ? "h-full w-full text-2xl" : companyMark ? "dynamic-size type-micro" : "dynamic-size dynamic-font-size"} flex items-center justify-center ${companyMark ? "" : "border border-line-strong text-muted-strong"} font-medium ${shared} ${fallback === "ghost" && !failed ? "border-muted! bg-muted!" : ""}`}
        style={
          fill
            ? undefined
            : ({
                ...sizeStyle,
                "--dynamic-font-size": `${Math.max(9, Math.round(size * 0.34))}px`,
              } as CSSProperties)
        }
      >
        {fallback === "ghost" && !failed ? (
          <GhostIcon size={Math.min(20, Math.round(size * 0.75))} />
        ) : personFallback ? (
          <svg
            aria-hidden
            viewBox="0 0 24 24"
            className="h-3/5 w-3/5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          >
            <circle cx="12" cy="8" r="3.5" />
            <path d="M5 21v-2a7 7 0 0 1 14 0v2" />
          </svg>
        ) : (
          initials(name)
        )}
      </span>
    );
  }
  // Older imported logos may still use HTTP. Upgrade before rendering (including
  // SSR), while retaining the stored URL for image-health reports and fallback.
  const imageSrc = src.replace(/^http:\/\//i, "https://");
  if (fill) {
    return (
      <Image
        src={imageSrc}
        alt=""
        fill
        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 14rem"
        unoptimized
        priority={priority}
        className={`h-full w-full ${imageFit} ${shared}`}
        onError={handleError}
      />
    );
  }
  return (
    <Image
      src={imageSrc}
      alt=""
      width={imageSize ?? size}
      height={imageSize ?? size}
      unoptimized
      priority={priority}
      className={`dynamic-size ${imageFit} ${shared}`}
      style={sizeStyle}
      onError={handleError}
    />
  );
}
