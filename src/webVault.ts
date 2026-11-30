import { createVaultDecoder } from "../shared/vaultDecoder";
import {clearSearchHistory} from "../shared/searchHistory";
import {installWebSearchCache} from "./webSearchCache";
import { makeSecret, publicKey, open, unlockTree, decodeBase64 } from "../shared/vaultCrypto";
import { clearLocalHistory } from "../shared/localHistory";

let secret = "";
let owner = "";
const decoder=createVaultDecoder(()=>secret,()=>new Promise<void>(resolve=>{const channel=new MessageChannel();channel.port1.onmessage=()=>{channel.port1.close();channel.port2.close();resolve();};channel.port2.postMessage(null);}));
export const currentVaultSecret = () => { if (!secret) throw Error("Unlock history on this device first"); return secret; };
export function clearVaultMemory() { secret = ""; owner = ""; decoder.clear(); clearLocalHistory(); clearSearchHistory(); }
async function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("coslack-vault", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("keys");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(Error("History key storage is unavailable"));
  });
}
export async function saveWebSecret(id: string, value: string) {
  const wrapping = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, wrapping, new TextEncoder().encode(value));
  const db = await database();
  try {
    await new Promise<void>((resolve,reject) => {
      const tx = db.transaction("keys", "readwrite");
      tx.objectStore("keys").put({ wrapping, iv, ciphertext }, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(Error("Could not save the history key"));
      tx.onabort = tx.onerror;
    });
  } finally { db.close(); }
  owner = id; secret = value;
  installWebSearchCache(id,value,()=>owner===id&&secret===value);
}
async function loadWebSecret(id: string) {
  const db = await database();
  try {
    const row: any = await new Promise((resolve,reject) => {
      const r = db.transaction("keys").objectStore("keys").get(id);
      r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
    });
    if (!row) return "";
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name:"AES-GCM",iv:row.iv },row.wrapping,row.ciphertext));
  } finally { db.close(); }
}
let preparing: Promise<any> | undefined;
export function prepareWebVault(me: any, register: (publicKey:string) => Promise<unknown>) {
  if (!me.id) return Promise.resolve(me); // Existing offline stories.
  if (!preparing) preparing = (async () => {
    if (owner !== me.id) { clearVaultMemory(); secret = await loadWebSecret(me.id); owner = me.id;if(secret){const captured=secret;installWebSearchCache(me.id,captured,()=>owner===me.id&&secret===captured);} }
    if (!me.vaultKey) {
      if (!secret) await saveWebSecret(me.id, makeSecret());
      const key = publicKey(secret);
      await register(key);
      return { ...me, vaultKey:key, vaultLocked:false };
    }
    return { ...me, vaultLocked:!secret || publicKey(secret) !== me.vaultKey };
  })().finally(() => { preparing = undefined; });
  return preparing;
}
export const decodeVaultResponse = decoder.decode;
export const decodeHistoryPage = decoder.page;
export async function privateBlob(url:string) {
  const response = await fetch(url, { credentials:"same-origin",cache:"no-store",signal:AbortSignal.timeout(30000) });
  if (!response.ok) throw Error("File unavailable");
  if (!response.headers.get("content-type")?.includes("application/json")) return response.blob();
  const payload = await response.json();
  const match = /\/api\/(photos|files|collection|catalog)\/([^/?]+)/.exec(url);
  if (!match) throw Error("Invalid encrypted media URL");
  const context = `${match[1] === "photos" ? "photo" : match[1] === "collection" ? "collection" : match[1] === "catalog" ? "catalog" : "file"}:${match[2]}${url.endsWith("/thumbnail")?":thumbnail":""}`;
  const bytes = decodeBase64(open(payload.encrypted,currentVaultSecret(),context));
  return new Blob([new Uint8Array(bytes)],{type:payload.mime});
}
