import {installNativeChats,closeNativeChats} from "./chatStorage";
import {createVaultDecoder} from "../shared/vaultDecoder";
import {clearSearchHistory} from "../shared/searchHistory";
import {installNativeSearchCache} from "./searchCache";
import { fetchWithDeadline } from "../shared/request";
import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import {
  nacl,
  makeSecret,
  publicKey,
  unlockTree,
  open,
  decodeBase64,
} from "../shared/vaultCrypto";
import { clearLocalHistory } from "../shared/localHistory";
nacl.setPRNG((target, length) => target.set(Crypto.getRandomBytes(length)));
const options = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};
let secret = "";
let owner = "";
const decoder=createVaultDecoder(()=>secret);
let generation = 0;
const mediaCache = new Map<string, { base64: string; mime: string }>();
const mediaPending = new Map<
  string,
  Promise<{ base64: string; mime: string }>
>();
let mediaBytes = 0;
export function clearNativeVault() {
  closeNativeChats();
  secret = "";
  owner = "";
  generation++;
  decoder.clear();
  mediaCache.clear();
  mediaPending.clear();
  mediaBytes = 0;
  clearLocalHistory();
  clearSearchHistory();
}
export async function saveNativeSecret(id: string, value: string) {
  const epoch=generation;
  await SecureStore.setItemAsync("vault-" + id, value, options);
  if(epoch!==generation)throw Error("History session changed");
  secret = value;
  owner = id;
  installNativeSearchCache(id,value,()=>owner===id&&secret===value);
  installNativeChats(id,value,()=>owner===id&&secret===value);
}
export function nativeSecret() {
  if (!secret) throw Error("Unlock history first");
  return secret;
}
// /me polling and the connect action can overlap on first launch. Share one
// setup so they cannot generate and register two different history keys.
const preparing = new Map<string, Promise<any>>();
export function prepareNativeVault(
  me: any,
  register: (key: string) => Promise<unknown>,
) {
  const pending = preparing.get(me.id);
  if (pending) return pending;
  const task = prepare(me, register).finally(() => preparing.delete(me.id));
  preparing.set(me.id, task);
  return task;
}
async function prepare(me: any, register: (key: string) => Promise<unknown>) {
  if (owner !== me.id) {
    clearNativeVault();
    const epoch=generation;
    const stored = (await SecureStore.getItemAsync("vault-" + me.id, options)) ?? "";
    if(epoch!==generation)throw Error("History session changed");
    secret=stored;
    owner = me.id;
    if(secret){const captured=secret;installNativeSearchCache(me.id,captured,()=>owner===me.id&&secret===captured);installNativeChats(me.id,captured,()=>owner===me.id&&secret===captured);}
  }
  if (!me.vaultKey) {
    if (!secret) await saveNativeSecret(me.id, makeSecret());
    const key = publicKey(secret);
    await register(key);
    return { ...me, vaultKey: key, vaultLocked: false };
  }
  return { ...me, vaultLocked: !secret || publicKey(secret) !== me.vaultKey };
}
export function decodeNative(value: any) {
  return decoder.decode(value);
}
export async function nativeMedia(server: string, path: string, token: string) {
  const key = token + ":" + server + path;
  const hit = mediaCache.get(key);
  if (hit) {
    mediaCache.delete(key);
    mediaCache.set(key, hit);
    return hit;
  }
  const pending = mediaPending.get(key);
  if (pending) return pending;
  const epoch = generation,
    capturedSecret = nativeSecret();
  const task = (async () => {
    const response = await fetchWithDeadline(
      server + path,
      { headers: { Authorization: "Bearer " + token } },
      30000,
    );
    if (!response.ok) throw Error("File unavailable");
    const payload = await response.json();
    const match = /\/api\/(photos|files|collection|catalog)\/([^/?]+)/.exec(path);
    if (!match) throw Error("Invalid encrypted media URL");
    if (epoch !== generation) throw Error("Session changed");
    const context = `${match[1] === "photos" ? "photo" : match[1] === "collection" ? "collection" : match[1] === "catalog" ? "catalog" : "file"}:${match[2]}${path.endsWith("/thumbnail")?":thumbnail":""}`;
    const file = {
      base64: open(payload.encrypted, capturedSecret, context),
      mime: payload.mime as string,
    };
    const bytes = file.base64.length * 2;
    if (!path.startsWith("/api/collection/") && !path.startsWith("/api/catalog/") && bytes < 24 * 1024 * 1024) {
      while (
        mediaCache.size &&
        (mediaBytes + bytes > 24 * 1024 * 1024 || mediaCache.size >= 24)
      ) {
        const oldest = mediaCache.keys().next().value!;
        mediaBytes -= mediaCache.get(oldest)!.base64.length * 2;
        mediaCache.delete(oldest);
      }
      mediaCache.set(key, file);
      mediaBytes += bytes;
    }
    return file;
  })().finally(() => {
    if (mediaPending.get(key) === task) mediaPending.delete(key);
  });
  mediaPending.set(key, task);
  return task;
}

export const decodeNativePage=decoder.page;
