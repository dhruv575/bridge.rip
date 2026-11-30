import nacl from "tweetnacl";
import util from "tweetnacl-util";
const { decodeUTF8, encodeUTF8, encodeBase64, decodeBase64 } = util;

export { nacl, encodeBase64, decodeBase64 };
export const PREFIX = "cv1:";
export function publicKey(secret: string) {
  return encodeBase64(
    nacl.box.keyPair.fromSecretKey(decodeBase64(secret)).publicKey,
  );
}
export function makeSecret() {
  return encodeBase64(nacl.randomBytes(32));
}

// Versioned NaCl crypto_box envelope. Every write uses a fresh ephemeral key
// and 192-bit nonce. Context is authenticated inside the encrypted payload.
export function seal(
  value: string,
  recipient: string,
  context: string,
): string {
  const ephemeral = nacl.box.keyPair();
  const nonce = nacl.randomBytes(nacl.box.nonceLength);
  const bytes = decodeUTF8(JSON.stringify({ context, value }));
  try {
    const box = nacl.box(
      bytes,
      nonce,
      decodeBase64(recipient),
      ephemeral.secretKey,
    );
    return (
      PREFIX +
      JSON.stringify([
        context,
        encodeBase64(ephemeral.publicKey),
        encodeBase64(nonce),
        encodeBase64(box),
      ])
    );
  } finally {
    ephemeral.secretKey.fill(0);
    bytes.fill(0);
  }
}
export function open(
  value: string,
  secret: string,
  expectedContext?: string,
): string {
  if (!value.startsWith(PREFIX))
    throw Error("Unencrypted history was rejected");
  const [context, sender, nonce, box] = JSON.parse(value.slice(PREFIX.length));
  if (expectedContext !== undefined && expectedContext !== context)
    throw Error("Encrypted record context mismatch");
  const key = decodeBase64(secret);
  let bytes: Uint8Array | null = null;
  try {
    bytes = nacl.box.open(
      decodeBase64(box),
      decodeBase64(nonce),
      decodeBase64(sender),
      key,
    );
    if (!bytes)
      throw Error("History could not be decrypted. Check the recovery key.");
    const result = JSON.parse(encodeUTF8(bytes));
    if (result.context !== context || typeof result.value !== "string")
      throw Error("Invalid encrypted record");
    return result.value;
  } finally {
    key.fill(0);
    bytes?.fill(0);
  }
}
export function unlockTree(
  value: any,
  secret: string,
  decrypt = (cipher: string, context?: string) => open(cipher, secret, context),
): any {
  if (typeof value === "string")
    return value.startsWith(PREFIX) ? decrypt(value) : value;
  if (Array.isArray(value))
    return value.map((v) => unlockTree(v, secret, decrypt));
  if (!value || typeof value !== "object") return value;
  if (
    typeof value.id === "string" &&
    typeof value.collectionMeta === "string"
  ) {
    const meta = JSON.parse(
      decrypt(value.collectionMeta, `collection-meta:${value.id}`),
    );
    return {
      ...value,
      collectionMeta: undefined,
      title: meta.title,
      tags: meta.tags,
    };
  }
  const result = Object.fromEntries(
    Object.entries(value).map(([k, v]) => {
      if (
        typeof value.id === "string" &&
        typeof v === "string" &&
        v.startsWith(PREFIX)
      ) {
        if (k === "body") return [k, decrypt(v, `body:${value.id}`)];
        if (k === "name" && value.url?.startsWith("/api/files/"))
          return [k, decrypt(v, `filename:${value.id}`)];
      }
      return [k, unlockTree(v, secret, decrypt)];
    }),
  );
  if (Array.isArray(result.reactions)) {
    const groups = new Map<string, any>();
    for (const r of result.reactions) {
      const old = groups.get(r.emoji);
      groups.set(
        r.emoji,
        old
          ? {
              ...old,
              count: old.count + r.count,
              mine: old.mine || r.mine,
              people: [...old.people, ...r.people],
            }
          : r,
      );
    }
    result.reactions = [...groups.values()];
  }
  return result;
}
export function wrapSecret(secret: string, transferKey: string) {
  const nonce = nacl.randomBytes(24);
  return JSON.stringify([
    encodeBase64(nonce),
    encodeBase64(
      nacl.secretbox(decodeBase64(secret), nonce, decodeBase64(transferKey)),
    ),
  ]);
}
export function unwrapSecret(bundle: string, transferKey: string) {
  const [nonce, cipher] = JSON.parse(bundle);
  const bytes = nacl.secretbox.open(
    decodeBase64(cipher),
    decodeBase64(nonce),
    decodeBase64(transferKey),
  );
  if (!bytes || bytes.length !== 32) throw Error("Pairing key is invalid");
  try {
    return encodeBase64(bytes);
  } finally {
    bytes.fill(0);
  }
}
