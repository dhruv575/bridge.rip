import { decodeResponse } from "../shared/response";
import { prepareWebVault, decodeVaultResponse, decodeHistoryPage, clearVaultMemory } from "./webVault";
import { localHistoryQuery } from "../shared/localHistory";
import {searchHistoryQuery} from "../shared/searchHistory";
import { fetchWithDeadline } from "../shared/request";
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
export { decodeResponse } from "../shared/response";
export type * from "../shared/types";
