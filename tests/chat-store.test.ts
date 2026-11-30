import {test} from "node:test";
import assert from "node:assert/strict";
import {ChatStore,type PendingSend} from "../shared/chatStore.ts";
import {mergeMessageDelta} from "../shared/messageDelta.ts";
import type {Message} from "../shared/types.ts";
const message=(id:string,expires:number|null=null):Message=>({id,sender:"a",body:"private text",timestamp:Date.now(),outgoing:0,expires});
const pending:PendingSend={id:"stable-request",group:"g",body:"hello",uploads:[],mentions:[],created:Date.now(),state:"sending"};
test("chat archive restores bounded history and reconciles deletion before reuse",async()=>{
 let disk:any;
 const storage={read:async()=>disk,write:async(value:any)=>{disk=structuredClone(value);}};
 const first=new ChatStore(storage);
 await first.save("g",{cursor:5,hasOlder:false,updated:Date.now(),messages:[...Array.from({length:130},(_,i)=>message(String(i))),message("expired",Date.now()-1)]});
 await first.enqueue(pending);first.close();
 const restored=new ChatStore(storage);await restored.ready;
 assert.equal(restored.snapshot("g")!.messages.length,100);assert.equal(restored.snapshot("g")!.hasOlder,true);
 assert.equal(restored.pending()[0].id,pending.id);assert.equal(restored.pending()[0].state,"unconfirmed");
 const reconciled=mergeMessageDelta(restored.snapshot("g")!.messages,{reset:false,cursor:6,hasMore:false,messages:[],removed:["129"]});
 assert.ok(!reconciled.some(m=>m.id==="129"));
 await restored.revoke("g");assert.equal(restored.snapshot("g"),undefined);assert.deepEqual(restored.pending(),[]);
 assert.deepEqual(disk.outbox,[]);assert.deepEqual(disk.chats,{});
});
test("cache writes serialize, preserve pending sends and remove revoked scopes",async()=>{
 let disk:any;let concurrent=0,max=0;
 const store=new ChatStore({read:async()=>undefined,write:async(value)=>{max=Math.max(max,++concurrent);await new Promise(r=>setTimeout(r,2));disk=structuredClone(value);concurrent--;}});
 await Promise.all(Array.from({length:30},(_,i)=>store.save("g"+i,{cursor:i,hasOlder:false,updated:Date.now()+i,messages:[message("m")]})));
 assert.equal(Object.keys(disk.chats).length,24);assert.equal(max,1);
 await store.enqueue(pending);await store.status(pending.id,"unconfirmed","Offline");
 await store.retain(["g"]);assert.equal(Object.keys(disk.chats).length,0);assert.equal(disk.outbox[0].id,pending.id);
 await store.retain([]);assert.equal(disk.outbox.length,0);
});
test("failed durable enqueue cannot leave a second phantom send and old owners cannot write",async()=>{
 let writes=0;
 const store=new ChatStore({read:async()=>undefined,write:async()=>{writes++;throw Error("disk full");}});
 await assert.rejects(store.enqueue(pending),/disk full/);assert.equal(store.pending().length,0);
 store.close();await assert.rejects(store.enqueue(pending),/Session changed/);assert.equal(writes,1);
 const other=new ChatStore({read:async()=>undefined,write:async()=>{}});await other.ready;assert.equal(other.snapshot("g"),undefined);
});


test("pending send publishes confirmation directly, never fetches history, and retries the same ID",async()=>{
 const {sendPending}=await import("../shared/sendPending.ts");
 let disk:any,requests:any[]=[],confirmed:any,updates=0;
 const store=new ChatStore({read:async()=>disk,write:async v=>{disk=structuredClone(v);}});
 await store.enqueue(pending);
 await sendPending(pending,store,async body=>{requests.push(body);throw Error("Network lost");},()=>true,()=>updates++,()=>{throw Error("Not confirmed");});
 assert.equal(store.pending()[0].state,"unconfirmed");assert.equal(disk.outbox[0].id,pending.id);
 const sent={...message("canonical"),outgoing:1,body:"hello"};
 await sendPending(store.pending()[0],store,async body=>{requests.push(body);return {timestamp:sent.timestamp,message:sent};},()=>true,()=>updates++,m=>{confirmed=m;});
 assert.equal(confirmed.id,"canonical");assert.equal(store.pending().length,0);
 assert.equal(requests.length,2);assert.equal(requests[0].requestId,requests[1].requestId);assert.ok(updates>=4);
});
test("late send confirmation cannot update another account",async()=>{
 const {sendPending}=await import("../shared/sendPending.ts");
 const store=new ChatStore({read:async()=>undefined,write:async()=>{}});await store.enqueue(pending);
 let current=true,confirmed=false;
 await sendPending(pending,store,async()=>{current=false;return {timestamp:1,message:message("m")};},()=>current,()=>{},()=>{confirmed=true;});
 assert.equal(confirmed,false);assert.equal(store.pending().length,1);
});

test("deleting a quoted source removes its cached quote text",()=>{
 const source=message("source"),reply={...message("reply"),quote:{id:"source",body:"private quoted text",name:"Alice",author:"a",timestamp:source.timestamp}};
 const next=mergeMessageDelta([source,reply],{reset:false,cursor:2,hasMore:false,messages:[],removed:["source"]});
 assert.equal(next.length,1);assert.equal(next[0].quote?.id,null);assert.equal(next[0].quote?.body,"Original message unavailable");
});
