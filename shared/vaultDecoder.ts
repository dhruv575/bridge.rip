import { open, unlockTree } from "./vaultCrypto";

// Per-session, bounded memory only. Ciphertext + expected context identify a
// verified value. Never reuse a cached value under another account's key.
export function createVaultDecoder(
  getSecret: () => string,
  yieldControl = () => new Promise<void>((r) => setTimeout(r, 0)),
) {
  let key = "",
    bytes = 0,
    generation = 0;
  const cache = new Map<string, string>();
  function clear() {
    cache.clear();
    key = "";
    bytes = 0;
    generation++;
  }
  function decode(value: any) {
    const current = getSecret();
    if (current !== key) {
      clear();
      key = current;
    }
    if (!current) return value;
    return unlockTree(value, current, (cipher, context) => {
      const id = (context ?? "") + "\0" + cipher;
      const hit = cache.get(id);
      if (hit !== undefined) {
        cache.delete(id);
        cache.set(id, hit);
        return hit;
      }
      const result = open(cipher, current, context),
        size = (id.length + result.length) * 2;
      if (size < 65536) {
        while (
          cache.size &&
          (bytes + size > 12 * 1024 * 1024 || cache.size >= 20000)
        ) {
          const first = cache.keys().next().value!;
          bytes -= (first.length + cache.get(first)!.length) * 2;
          cache.delete(first);
        }
        cache.set(id, result);
        bytes += size;
      }
      return result;
    });
  }
  async function page(value: any) {
    if (!Array.isArray(value?.messages)) return decode(value);
    decode(null);
    const captured = getSecret(),
      run = generation,
      messages = [];
    let started = Date.now();
    for (const message of value.messages) {
      if (getSecret() !== captured || generation !== run)
        throw Error("History session changed");
      messages.push(decode(message));
      if (Date.now() - started >= 6) {
        await yieldControl();
        started = Date.now();
      }
    }
    if (getSecret() !== captured || generation !== run)
      throw Error("History session changed");
    return { ...value, messages };
  }
  return { decode, page, clear };
}
