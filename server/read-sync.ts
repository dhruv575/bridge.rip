import type {Store} from "./store.ts";
import type {SignalPort} from "./signal.ts";

export function markRead(store:Store,user:string,group:string,through:number,fromSignal=false) {
 store.db.prepare("INSERT INTO read_state VALUES(?,?,?) ON CONFLICT(user_id,group_id) DO UPDATE SET last_read=MAX(last_read,excluded.last_read)").run(user,group,through);
 // Metadata only. A completed row prevents re-sending receipts on every visit.
 store.db.prepare(`INSERT INTO signal_read_delivery(message_id,state,next_attempt,attempts)
  SELECT id,?,0,0 FROM messages WHERE user_id=? AND group_id=? AND outgoing=0 AND timestamp<=? AND (expires IS NULL OR expires>?)
  ON CONFLICT(message_id) DO ${fromSignal?"UPDATE SET state='done'":"NOTHING"}`).run(fromSignal?"done":"pending",user,group,through,Date.now());
}

export function ingestReadSync(store:Store,user:string,event:any) {
 const owner=store.user(user),envelope=event?.envelope,reads=envelope?.syncMessage?.readMessages;
 if(!owner?.account||event.account!==owner.account||!Array.isArray(reads))return;
 // Only our own linked devices may advance our read position, never peer receipts.
 if((envelope.sourceNumber??envelope.source)!==owner.account)return;
 for(const read of reads.slice(0,10000)){
  if(!Number.isSafeInteger(read?.timestamp)||read.timestamp<=0||read.timestamp>Date.now()+1000)continue;
  const aliases=[...new Set([read.senderUuid,read.senderNumber,read.sender].filter((s):s is string=>typeof s==="string"&&s.length>0&&s.length<=256))];
  for(const sender of aliases){
   store.db.prepare("INSERT OR REPLACE INTO signal_read_events VALUES(?,?,?,?)").run(user,sender,read.timestamp,Date.now());
   const rows=store.db.prepare("SELECT DISTINCT group_id FROM messages WHERE user_id=? AND sender=? AND timestamp=? AND outgoing=0 AND (expires IS NULL OR expires>?)").all(user,sender,read.timestamp,Date.now());
   for(const row of rows)if(store.permitted(user,String(row.group_id)))markRead(store,user,String(row.group_id),read.timestamp,true);
  }
 }
}

// Read receipts are idempotent state updates. Retry after a transport failure;
// unlike message sends, retrying cannot create a duplicate chat message.
export class ReadSync {
 private running?:Promise<void>;
 private stopped=false;
 constructor(private store:Store,private signal:SignalPort,private refresh?:(user:string)=>Promise<unknown>){}
 flush(){if(this.stopped)return Promise.resolve();return this.running??=(this.batch().finally(()=>{this.running=undefined;}));}
 private async batch(){
  const db=this.store.db,now=Date.now();
  const first=db.prepare(`SELECT m.user_id,m.sender FROM signal_read_delivery d JOIN messages m ON m.id=d.message_id JOIN users u ON u.id=m.user_id
   WHERE d.state='pending' AND d.next_attempt<=? AND u.account IS NOT NULL ORDER BY d.next_attempt,m.timestamp DESC LIMIT 1`).get(now);
  if(!first)return;
  try{await this.refresh?.(String(first.user_id));}catch{return;}
  const rows=db.prepare(`SELECT m.id,m.group_id,m.timestamp,d.attempts FROM signal_read_delivery d JOIN messages m ON m.id=d.message_id
   WHERE d.state='pending' AND d.next_attempt<=? AND m.user_id=? AND m.sender=? AND (m.expires IS NULL OR m.expires>?) ORDER BY m.timestamp DESC LIMIT 100`).all(now,first.user_id,first.sender,now);
  const allowed=rows.filter(r=>this.store.permitted(String(first.user_id),String(r.group_id)));
  for(const row of rows)if(!allowed.includes(row))db.prepare("DELETE FROM signal_read_delivery WHERE message_id=?").run(row.id);
  if(!allowed.length)return;
  try{
   // 0.14.10 respects Signal's synced read-receipt setting and still syncs to self.
   const result=await this.signal.call(String(first.user_id),"sendReceipt",{account:this.store.user(String(first.user_id))!.account,recipient:String(first.sender),targetTimestamps:[...new Set(allowed.map(r=>Number(r.timestamp)))],type:"read"},15000);
   if(!Array.isArray(result?.results)||result.results.some((r:any)=>r.type!=="SUCCESS"))throw Error("Receipt not confirmed");
   for(const row of allowed)db.prepare("UPDATE signal_read_delivery SET state='done' WHERE message_id=?").run(row.id);
  }catch{
   for(const row of allowed)db.prepare("UPDATE signal_read_delivery SET attempts=attempts+1,next_attempt=? WHERE message_id=? AND state='pending'").run(now+Math.min(300000,5000*2**Math.min(6,Number(row.attempts))),row.id);
  }
 }
 async close(){this.stopped=true;await this.running;}
}
