const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

function targetUrl(value) {
  const url = new URL(value);
  if (
    url.username ||
    url.password ||
    (url.protocol !== "https:" &&
      !(url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname)))
  ) {
    throw new Error(
      "Bridge URL must use HTTPS without embedded credentials (HTTP is allowed on localhost).",
    );
  }
  return url;
}

function sameOrigin(value, target) {
  try {
    return targetUrl(value).origin === target.origin;
  } catch {
    return false;
  }
}

function externalUrl(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}

// A disconnected monitor or corrupt preferences must never hide the window.
function windowBounds(saved, displays) {
  const finite = (v) => typeof v === "number" && Number.isFinite(v);
  const area =
    displays.find(
      ({ workArea: a }) =>
        finite(saved.x) &&
        finite(saved.y) &&
        saved.x >= a.x &&
        saved.x < a.x + a.width &&
        saved.y >= a.y &&
        saved.y < a.y + a.height,
    )?.workArea ?? displays[0].workArea;
  const minWidth = Math.min(860, area.width),
    minHeight = Math.min(620, area.height);
  const width = Math.min(
    area.width,
    Math.max(minWidth, finite(saved.width) ? saved.width : 1280),
  );
  const height = Math.min(
    area.height,
    Math.max(minHeight, finite(saved.height) ? saved.height : 860),
  );
  return {
    width,
    height,
    minWidth,
    minHeight,
    x: finite(saved.x)
      ? Math.max(area.x, Math.min(saved.x, area.x + area.width - width))
      : area.x + Math.round((area.width - width) / 2),
    y: finite(saved.y)
      ? Math.max(area.y, Math.min(saved.y, area.y + area.height - height))
      : area.y + Math.round((area.height - height) / 2),
  };
}

module.exports = { targetUrl, sameOrigin, externalUrl, windowBounds };
