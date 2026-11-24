import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { digest, type Store, type User } from "./store.ts";
import { historyBatch, importHistory } from "./history.ts";

export function queueHistory(store:Store,owner:string,server:string) {
  store.db.prepare("INSERT INTO history_jobs(server_id,user_id,id,state,processed,total,updated,lease) VALUES(?,?,?,'queued',0,0,?,NULL) ON CONFLICT(server_id) DO UPDATE SET id=excluded.id,state='queued',processed=0,total=0,updated=excluded.updated,lease=NULL").run(server,owner,randomUUID(),Date.now());
}
export function historyStatus(store:Store,owner:string,server:string) {
  const job=store.db.prepare("SELECT state,processed,total,updated FROM history_jobs WHERE server_id=? AND user_id=?").get(server,owner);
  const source=store.db.prepare("SELECT seen FROM history_sources WHERE user_id=? AND expires>?").get(owner,Date.now());
  const available=store.db.prepare("SELECT COUNT(*) n FROM messages WHERE user_id=? AND (group_id IN (SELECT group_id FROM server_channels WHERE server_id=? AND user_id=?) OR group_id IN (SELECT 'dm:'||g.recipient FROM group_members g JOIN server_channels c ON c.group_id=g.group_id AND c.user_id=g.user_id WHERE c.server_id=? AND c.user_id=?))").get(owner,server,owner,server,owner)!.n;
  return {state:!job?"ready":job.state==="complete"?"complete":job.state==="error"?"error":!source||Number(source.seen)<Date.now()-90000?"waiting":job.state,processed:Number(job?.processed??0),total:Number(job?.total??0),available:Number(available)};
}
export function historySyncRoutes(app:FastifyInstance,store:Store,refresh:(user:User)=>Promise<unknown>) {
  const fail=(statusCode:number,message:string):never=>{throw Object.assign(Error(message),{statusCode});};
  app.post("/api/history/source",async req=>{
    if(!req.user.account)fail(409,"Link Signal first");
    const token=randomBytes(32).toString("base64url");
    store.db.prepare("INSERT INTO history_sources VALUES(?,?,?,0) ON CONFLICT(user_id) DO UPDATE SET hash=excluded.hash,expires=excluded.expires,seen=0").run(req.user.id,digest(token),Date.now()+90*86400000);
    return {token,account:req.user.account};
  });
  app.delete("/api/history/source",async req=>{store.db.prepare("DELETE FROM history_sources WHERE user_id=?").run(req.user.id);return {ok:true};});
  app.get("/api/history-source/job",async req=>{
    await refresh(req.user);
    store.db.prepare("UPDATE history_sources SET seen=? WHERE user_id=?").run(Date.now(),req.user.id);
    const row=store.db.prepare("SELECT * FROM history_jobs WHERE user_id=? AND (state='queued' OR (state='running' AND updated<?) OR (state='error' AND updated<?)) ORDER BY updated LIMIT 1").get(req.user.id,Date.now()-300000,Date.now()-300000);
    if(!row)return {job:null};
    const lease=randomUUID();
    store.db.prepare("UPDATE history_jobs SET state='running',lease=?,updated=?,processed=0,total=0 WHERE id=?").run(lease,Date.now(),row.id);
    const groups=store.db.prepare("SELECT c.group_id AS id FROM server_channels c JOIN memberships m ON m.user_id=c.user_id AND m.group_id=c.group_id WHERE c.server_id=? AND c.user_id=?").all(row.server_id,req.user.id);
    const members=store.db.prepare("SELECT DISTINCT g.recipient AS id,g.number FROM group_members g JOIN server_channels c ON c.user_id=g.user_id AND c.group_id=g.group_id WHERE c.server_id=? AND c.user_id=?").all(row.server_id,req.user.id);
    return {job:{id:row.id,lease,account:req.user.account,groups,members}};
  });
  app.post("/api/history-source/batch",{bodyLimit:2500000},async req=>{
    const input=z.object({id:z.string().uuid(),lease:z.string().uuid(),processed:z.number().int().nonnegative(),total:z.number().int().nonnegative(),done:z.boolean().default(false),failed:z.boolean().default(false),batch:historyBatch.optional()}).parse(req.body);
    const job=store.db.prepare("SELECT * FROM history_jobs WHERE id=? AND user_id=? AND lease=? AND state='running'").get(input.id,req.user.id,input.lease);
    if(!job)fail(409,"History selection changed; reload the job");
    await refresh(req.user);
    // Recheck after awaiting: an editor may have replaced this job while Signal refreshed.
    if(!store.db.prepare("SELECT 1 FROM history_jobs WHERE id=? AND user_id=? AND lease=? AND state='running'").get(input.id,req.user.id,input.lease))fail(409,"History selection changed; reload the job");
    const channels=new Set(store.db.prepare("SELECT group_id FROM server_channels WHERE server_id=? AND user_id=?").all(job!.server_id,req.user.id).map(r=>String(r.group_id)));
    const peers=new Set(store.db.prepare("SELECT DISTINCT g.recipient FROM group_members g JOIN server_channels c ON c.user_id=g.user_id AND c.group_id=g.group_id WHERE c.server_id=? AND c.user_id=?").all(job!.server_id,req.user.id).map(r=>String(r.recipient)));
    if(input.batch?.messages.some(m=>m.group.startsWith("dm:")?!peers.has(m.group.slice(3)):!channels.has(m.group)))fail(403,"History is outside this server");
    if(input.batch?.contacts?.some(c=>!peers.has(store.peer(req.user.id,c.recipient)?.recipient??"")))fail(403,"Contact is outside this server");
    const result=input.batch?importHistory(store,req.user,input.batch):{imported:0,skipped:0};
    store.db.prepare("UPDATE history_jobs SET state=?,processed=?,total=?,updated=? WHERE id=? AND lease=?").run(input.failed?"error":input.done?"complete":"running",input.processed,input.total,Date.now(),input.id,input.lease);
    store.db.prepare("UPDATE history_sources SET seen=? WHERE user_id=?").run(Date.now(),req.user.id);
    return result;
  });
}
