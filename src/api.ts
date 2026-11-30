import { prepareWebVault, decodeVaultResponse, decodeHistoryPage, clearVaultMemory } from "./webVault";
import { localHistoryQuery } from "./localHistory";
import {searchHistoryQuery} from "./searchHistory";
import { fetchWithDeadline } from "./request";
export async function api<T = any>(path:string,body?:unknown,method=body?"POST":"GET"):Promise<T> {
  if (path === "/link") {
    const me = await api<any>("/me");
    if(me.vaultLocked) throw Error("Unlock encrypted history first");
  }
  if (method === "GET" && /^\/search(\?|$)/.test(path)) return searchHistoryQuery(path, async p=>decodeHistoryPage(await rawApi(p))) as Promise<T>;
  if (method === "GET" && /^\/library(\?|$)/.test(path)) return localHistoryQuery(path, async p=>decodeHistoryPage(await rawApi(p))) as Promise<T>;
  const value = await rawApi<any>(path,body,method);
  if(path === "/logout" || path === "/session") clearVaultMemory();
  if(path === "/me") return prepareWebVault(value,publicKey=>rawApi("/vault",{publicKey}));
  return Array.isArray(value?.messages) ? decodeHistoryPage(value) : decodeVaultResponse(value);
}
export async function rawApi<T = any>(
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
): Promise<T> {
  const readOnly = method.toUpperCase() === "GET";
  for (let attempt = 0; ; attempt++) {
    const response = await fetchWithDeadline("/api" + path, {
      method,
      credentials: "same-origin",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    if(response.status===401)clearVaultMemory();
    // Retry safe reads only. A gateway failure does not prove a send/upload failed.
    if (readOnly && attempt === 0 && [502, 503, 504].includes(response.status)) {
      await response.body?.cancel();
      await new Promise(resolve => setTimeout(resolve, 700));
      continue;
    }
    return decodeResponse<T>(response);
  }
}
export async function decodeResponse<T = any>(response: Response): Promise<T> {
  const text = await response.text();
  let result: any;
  try { result = text ? JSON.parse(text) : undefined; } catch { /* Proxies can return text or HTML. */ }
  if (!response.ok) {
    const message = typeof result?.error === "string" ? result.error
      : [502, 503, 504].includes(response.status) ? "Bridge is temporarily reconnecting to the server. Please try again shortly."
      : response.status === 413 ? "This file is too large to upload."
      : response.status === 429 ? "Too many requests. Please wait a moment and try again."
      : `Request failed (${response.status}). Please try again.`;
    throw Object.assign(new Error(message),{status:response.status});
  }
  if (response.status === 204) return undefined as T;
  if (result === undefined) throw new Error("The server returned an unexpected response. Please try again shortly.");
  return result as T;
}

export type Group = {
  cursor?:number;
  unread?:number;
  lastIncoming?:number;
  lastRead?:number;
  id: string;
  name: string;
  avatar?: string;
  allowed?: boolean;
  preview?: string | null;
  updated?: number | null;
  kind?: "group" | "direct";
};
export type Member = {
  id: string;
  name: string;
  number?: string;
  avatar?: string;
};
export type Mention = {
  start: number;
  length: number;
  recipient: string;
  name?: string;
};
export type Upload = { id: string; name: string; mime: string; size: number };
export type SendOptions = {
  replyTo?: string;
  uploads?: string[];
  mentions?: Mention[];
  preview?: { url: string; title: string; description?: string };
};
export type SharedFile = {
  id: string;
  name: string;
  mime: string;
  size: number;
  url: string;
  photoId?: string;
};
export type Message = {
  groupId?: string;
  saved?: boolean;
  quote?: {
    id: string | null;
    author: string;
    name: string;
    body: string;
    timestamp: number;
  } | null;
  reactions?: {
    emoji: string;
    count: number;
    mine: boolean;
    people: string[];
  }[];
  id: string;
  sender: string;
  senderName?: string;
  senderAvatar?: string;
  body: string;
  timestamp: number;
  outgoing: number;
  expires: number | null;
  photos?: { id: string; url: string; thumbnailUrl?:string; originalUrl?: string; originalMime?:string; width: number; height: number }[];
  mentions?: Mention[];
  textStyles?: { start: number; length: number; style: string }[];
  previews?: {
    url: string;
    title: string;
    description?: string;
    image?: string;
  }[];
  files?: SharedFile[];
};
