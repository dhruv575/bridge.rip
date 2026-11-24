import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import type { FastifyInstance } from "fastify";
import type { Store } from "./store.ts";
import { safeUrl } from "./content.ts";
import { normalizePhoto } from "./media.ts";
import { z } from "zod";

const blocked = new BlockList();
for (const [address, prefix] of [["0.0.0.0",8],["10.0.0.0",8],["100.64.0.0",10],["127.0.0.0",8],["169.254.0.0",16],["172.16.0.0",12],["192.0.0.0",24],["192.0.2.0",24],["192.168.0.0",16],["192.88.99.0",24],["198.18.0.0",15],["198.51.100.0",24],["203.0.113.0",24],["224.0.0.0",4],["240.0.0.0",4]] as const) blocked.addSubnet(address,prefix,"ipv4");
const globalV6 = new BlockList(); globalV6.addSubnet("2000::",3,"ipv6");
for (const [address,prefix] of [["2001::",23],["2001:db8::",32],["2002::",16],["3fff::",20]] as const) blocked.addSubnet(address,prefix,"ipv6");
export function publicAddress(address: string) {
  return isIP(address) === 4 ? !blocked.check(address,"ipv4") : isIP(address) === 6 && globalV6.check(address,"ipv6") && !blocked.check(address,"ipv6");
}
export function previewUrl(value: string) {
  const safe = safeUrl(value);
  if (!safe) throw Error("Unsupported URL");
  const url = new URL(safe);
  if (url.port && url.port !== "80" && url.port !== "443") throw Error("Unsupported port");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && !publicAddress(host)) throw Error("Private address");
  return url;
}
// Pin the validated DNS answer to the socket; revalidate every redirect, including images.
export async function fetchPublic(value: string, limit: number, signal: AbortSignal, redirects = 0): Promise<{ body: Buffer; type: string; url: string }> {
  signal.throwIfAborted();
  const url = previewUrl(value), host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = await Promise.race([lookup(host,{ all:true }), new Promise<never>((_,reject)=>signal.addEventListener("abort",()=>reject(signal.reason),{once:true}))]);
  if (!addresses.length || addresses.some(record=>!publicAddress(record.address))) throw Error("Private address");
  const pinned = addresses[0];
  return new Promise((resolve,reject)=>{
    const request = (url.protocol === "https:" ? httpsRequest : httpRequest)(url, {
      signal, agent:false, family:pinned.family,
      lookup: ((_hostname: string, options: any, callback: any) => options?.all ? callback(null,[pinned]) : callback(null,pinned.address,pinned.family)) as any,
      headers: { "User-Agent":"Coslack-LinkPreview/1.0", Accept:"text/html,image/*", "Accept-Encoding":"identity" },
    }, response=>{
      if ([301,302,303,307,308].includes(response.statusCode ?? 0) && response.headers.location) {
        response.destroy();
        if (redirects >= 3) { reject(Error("Too many redirects")); return; }
        void fetchPublic(new URL(response.headers.location,url).href,limit,signal,redirects+1).then(resolve,reject); return;
      }
      if (response.statusCode !== 200 || Number(response.headers["content-length"] || 0)>limit) { response.destroy(); reject(Error("Preview unavailable")); return; }
      const chunks: Buffer[] = []; let size=0;
      response.on("data",chunk=>{ size+=chunk.length; if(size>limit) { response.destroy(Error("Preview too large")); return; } chunks.push(chunk); });
      response.on("error",reject);
      response.on("end",()=>resolve({body:Buffer.concat(chunks),type:String(response.headers["content-type"] ?? ""),url:url.href}));
    });
    request.on("error",reject); request.end();
  });
}
const decode = (text: string) => text.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi,(_,entity:string)=>{
  if(entity[0]==="#") { const n=parseInt(entity.slice(entity[1]?.toLowerCase()==="x"?2:1),entity[1]?.toLowerCase()==="x"?16:10); return n>0&&n<=0x10ffff?String.fromCodePoint(n):""; }
  return ({amp:"&",quot:'"',apos:"'",lt:"<",gt:">",nbsp:" "} as Record<string,string>)[entity.toLowerCase()] ?? "";
});
export function parseOG(html: string, base: string) {
  const metadata = new Map<string,string>();
  // Metadata only: never execute, embed, or return fetched HTML.
  const head = html.split(/<\/head\s*>/i)[0].replace(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,"");
  for (const tag of head.match(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi) ?? []) {
    const attrs = new Map<string,string>();
    for(const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) attrs.set(m[1].toLowerCase(),decode(m[2]??m[3]??m[4]));
    const key=(attrs.get("property")??attrs.get("name")??"").toLowerCase();
    if (!metadata.has(key)) metadata.set(key,attrs.get("content")??"");
  }
  let image: string | undefined;
  try { const raw=metadata.get("og:image:secure_url")||metadata.get("og:image")||metadata.get("og:image:url")||metadata.get("twitter:image"); if(raw) image=previewUrl(new URL(raw,base).href).href; } catch {}
  return { title:(metadata.get("og:title")||metadata.get("twitter:title")||decode(head.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]??"")).trim().slice(0,300), description:(metadata.get("og:description")||metadata.get("twitter:description")||metadata.get("description")||"").trim().slice(0,600), image };
}
export function messageLinks(body: string) { return [...new Set([...body.matchAll(/https?:\/\/[^\s<>]+/g)].map(m=>m[0].replace(/[.,!?;:)]+$/, "")))].slice(0,3); }
type Preview = { title: string; description: string; image?: Buffer; width?: number; height?: number };
export async function readPreview(url: string): Promise<Preview> {
  const page=await fetchPublic(url,512*1024,AbortSignal.timeout(8000));
  if(!/text\/html|application\/xhtml\+xml/i.test(page.type)) return {title:"",description:""};
  const meta=parseOG(page.body.toString("utf8"),page.url);
  const result:Preview={title:meta.title,description:meta.description};
  if(meta.image) try { const image=await fetchPublic(meta.image,6*1024*1024,AbortSignal.timeout(8000)); if(/^image\//i.test(image.type)) { const normalized=await normalizePhoto(image.body); if(normalized.data.length <= 2*1024*1024) { result.image=normalized.data; result.width=normalized.width; result.height=normalized.height; } } } catch {}
  return result;
}
export function previewRoutes(app: FastifyInstance, store: Store, reader=readPreview) {
  const cache=new Map<string,{expires:number;value:Promise<Preview>}>();
  let active=0;
  const waiting: Array<() => void> = [];
  async function withSlot<T>(work: () => Promise<T>) {
    if(active>=6) await new Promise<void>(resolve=>waiting.push(resolve));
    active++;
    try { return await work(); }
    finally { active--; waiting.shift()?.(); }
  }
  const accessible = (owner: string, id: string) => {
    const m = store.db.prepare("SELECT expires,group_id FROM messages WHERE id=? AND user_id=?").get(id, owner);
    return m && (!m.expires || Number(m.expires) > Date.now()) && store.permitted(owner, String(m.group_id));
  };
  // The client supplies the decrypted URL in a POST body, not a logged query string.
  // Only public destinations are fetched; all returned preview content is encrypted.
  app.post("/api/link-preview", {config:{rateLimit:{max:90,timeWindow:"1 minute"}}}, async(req,reply) => {
    const { messageId, url } = z.object({ messageId:z.string().min(1).max(100), url:z.string().max(4096) }).parse(req.body);
    if (!accessible(req.user.id, messageId)) return reply.code(404).send({error:"Message unavailable"});
    try { previewUrl(url); } catch { return reply.code(400).send({error:"Unsupported preview URL"}); }
    const key = req.user.id + ":" + url;
    let entry = cache.get(key);
    if (!entry || entry.expires < Date.now()) {
      entry = { expires:Date.now()+5*60*1000, value:withSlot(() => reader(url)).catch(():Preview => ({title:"",description:""})) };
      cache.set(key, entry);
      while (cache.size > 80) cache.delete(cache.keys().next().value!);
    }
    const result = await entry.value;
    if (!accessible(req.user.id, messageId)) return reply.code(404).send({error:"Message unavailable"});
    return reply.header("Cache-Control", "no-store").send({ payload:store.vault.text(req.user.id, `preview:${messageId}`, JSON.stringify({
      title:result.title, description:result.description, width:result.width, height:result.height,
      image:result.image ? "data:image/webp;base64," + result.image.toString("base64") : undefined,
    })) });
  });
  app.get("/api/messages/:id/link-preview", {config:{rateLimit:{max:90,timeWindow:"1 minute"}}}, async(req,reply)=>{
    const {id}=req.params as {id:string}, {url:raw,image}=req.query as {url?:string;image?:string};
    const message=store.db.prepare("SELECT * FROM messages WHERE id=? AND user_id=?").get(id,req.user.id);
    if(!message || (message.expires && Number(message.expires)<=Date.now()) || !store.permitted(req.user.id,String(message.group_id))) return reply.code(404).send({error:"Message unavailable"});
    if(!raw || !messageLinks(String(message.body)).includes(raw)) return reply.code(400).send({error:"Link is not in this message"});
    const key=req.user.id+":"+raw;
    let entry=cache.get(key);
    if(!entry || entry.expires<Date.now()) {
      const value=withSlot(()=>reader(raw)).catch((): Preview=>({title:"",description:""}));
      entry={expires:Date.now()+30*60*1000,value};cache.set(key,entry);
      void value.then(preview=>{
        // A transient origin failure should heal quickly; complete previews stay warm.
        const current=cache.get(key);
        if(current?.value===value && !preview.title && !preview.description && !preview.image)
          current.expires=Date.now()+30_000;
      });
      while(cache.size>80) cache.delete(cache.keys().next().value!);
    }
    const preview=await entry.value;
    // Authorization is checked again after external I/O, including expired messages.
    const current=store.db.prepare("SELECT expires,group_id FROM messages WHERE id=? AND user_id=?").get(id,req.user.id);
    if(!current || (current.expires && Number(current.expires)<=Date.now()) || !store.permitted(req.user.id,String(current.group_id))) return reply.code(404).send({error:"Message unavailable"});
    if(image) return preview.image ? reply.type("image/webp").send(preview.image) : reply.code(404).send();
    return {title:preview.title,description:preview.description,width:preview.width,height:preview.height,image:preview.image?`/api/messages/${encodeURIComponent(id)}/link-preview?url=${encodeURIComponent(raw)}&image=1`:undefined};
  });
}
