const QR_PREFIX = "bridge-pair:v1:";

// Not a URL: the transfer secret must never be sent to a web server or analytics.
export function parsePairingCode(value: string) {
  const raw = value.trim();
  const code = raw.startsWith(QR_PREFIX) ? raw.slice(QR_PREFIX.length) : raw;
  const match =
    /^([A-Fa-f0-9]{4}-?[A-Fa-f0-9]{4}-?[A-Fa-f0-9]{4})\.([A-Za-z0-9+/]{43}=)$/.exec(
      code,
    );
  if (!match)
    throw Error(
      "Use a Bridge pairing QR code or paste the complete pairing code.",
    );
  return { code: match[1], transferKey: match[2], value: code };
}

export function pairingQrPayload(code: string) {
  return QR_PREFIX + parsePairingCode(code).value;
}
