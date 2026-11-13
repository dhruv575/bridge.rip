// Public delivery only: keep source URLs for persistence and health reporting.
const PRODUCTION_CONVEX_ORIGIN = "https://cheerful-donkey-418.convex.cloud";
const PRODUCTION_MEDIA_ORIGIN = "https://media.cosign.co";

function configuredOrigins(convex?: string, media?: string) {
  if (!convex || !media) return null;
  try {
    const convexOrigin = new URL(convex);
    const mediaOrigin = new URL(media);
    if (
      convexOrigin.protocol !== "https:" ||
      mediaOrigin.protocol !== "https:" ||
      mediaOrigin.username ||
      mediaOrigin.password ||
      mediaOrigin.pathname !== "/" ||
      mediaOrigin.search || mediaOrigin.hash ||
      convexOrigin.username || convexOrigin.password ||
      convexOrigin.pathname !== "/" || convexOrigin.search || convexOrigin.hash
    )
      return null;
    return { convexOrigin, mediaOrigin };
  } catch {
    return null;
  }
}

/** Rewrites only immutable storage paths from the configured Convex deployment. */
export function publicMediaUrl(value: string, convex = PRODUCTION_CONVEX_ORIGIN, media = PRODUCTION_MEDIA_ORIGIN) {
  const origins = configuredOrigins(convex, media);
  if (!origins) return value;
  try {
    const url = new URL(value);
    if (
      url.origin !== origins.convexOrigin.origin ||
      !/^\/api\/storage\/[a-zA-Z0-9-]+$/.test(url.pathname) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      return value;
    return new URL(url.pathname, origins.mediaOrigin).toString();
  } catch {
    return value;
  }
}

/** Maps a CDN URL back to its Convex identity for image-health reporting. */
export function publicMediaOriginUrl(value: string, convex = PRODUCTION_CONVEX_ORIGIN, media = PRODUCTION_MEDIA_ORIGIN) {
  const origins = configuredOrigins(convex, media);
  if (!origins) return value;
  try {
    const url = new URL(value);
    if (
      url.origin !== origins.mediaOrigin.origin ||
      !/^\/api\/storage\/[a-zA-Z0-9-]+$/.test(url.pathname) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      return value;
    return new URL(url.pathname, origins.convexOrigin).toString();
  } catch {
    return value;
  }
}
