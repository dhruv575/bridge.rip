import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {createApp} from "../server/app.ts";
import {serverConversations} from "../shared/serverScope.ts";

test("automatic history jobs are server-scoped, leased, idempotent and cannot read account content",async t=>{
 const dir=mkdtempSync(join(tmpdir(),"bridge-history-sync-"));
 const {app,store}=await createApp({dir,allowLegacyStorageForTests:true,signal:{close(){},async call(_u,method){return method==="listGroups"?[{id:"a",name:"A",isMember:true,members:[{uuid:"alice",number:"+123"}]},{id:"b",name:"B",isMember:true,members:[{uuid:"bob"}]}]:[];}}});
 t.after(async()=>{await app.close();rmSync(dir,{recursive:true,force:true});});
 const owner=store.addDevice();store.db.prepare("UPDATE users SET account='+10000000000' WHERE id=?").run(owner);
 const session=store.issueSession(owner);
 const call=(method:any,url:string,payload?:any,token=session)=>app.inject({method,url:"/api"+url,payload,headers:{authorization:"Bearer "+token}});
 const a=(await call("POST","/servers",{name:"A",channels:["a"]})).json();
 const b=(await call("POST","/servers",{name:"B",channels:["b"]})).json();
 assert.equal(a.history.state,"waiting");
 const {token}= (await call("POST","/history/source")).json();
 assert.equal((await call("GET","/groups",undefined,token)).statusCode,401,"source token cannot read chats");
 assert.equal((await call("POST","/messages",{group:"a",body:"bad"},token)).statusCode,401,"source token cannot send");
 assert.equal((await call("GET","/history-source/job")).statusCode,401,"ordinary session cannot claim source jobs");
 const {job}=(await call("GET","/history-source/job",undefined,token)).json();
 assert.deepEqual(job.groups,[{id:"a"}]);assert.equal(job.members[0].id,"alice");
 const message={group:"a",sender:"alice",body:"History",timestamp:Date.now()-5000,outgoing:false};
 const batch=(m:any)=>({id:job.id,lease:job.lease,processed:1,total:1,batch:{account:"+10000000000",messages:[m]}});
 assert.equal((await call("POST","/history-source/batch",batch({...message,group:"b",sender:"bob"}),token)).statusCode,403);
 assert.equal((await call("POST","/history-source/batch",batch({...message,group:"dm:bob",sender:"bob"}),token)).statusCode,403);
 const crossContact={...batch(message),batch:{account:"+10000000000",messages:[message],contacts:[{recipient:"bob",name:"Wrong scope"}]}};
 assert.equal((await call("POST","/history-source/batch",crossContact,token)).statusCode,403);
 assert.equal((await call("POST","/history-source/batch",batch(message),token)).json().imported,1);
 await call("POST","/history-source/batch",batch(message),token);
 assert.equal(store.db.prepare("SELECT COUNT(*) n FROM messages WHERE user_id=?").get(owner)!.n,1);
 assert.equal((await call("POST","/history-source/batch",{...batch(message),done:true},token)).statusCode,200);
 const rows=(await call("GET","/servers")).json();assert.equal(rows.find((s:any)=>s.id===a.id).history.state,"complete");
 const next=(await call("GET","/history-source/job",undefined,token)).json().job;
 await call("PUT","/servers/"+b.id,{name:"B",channels:["a"]});
 assert.equal((await call("POST","/history-source/batch",{id:next.id,lease:next.lease,processed:0,total:0,done:true},token)).statusCode,409,"editing channels invalidates old lease");
 await call("DELETE","/history/source");assert.equal((await call("GET","/history-source/job",undefined,token)).statusCode,401);
 const renewed=(await call("POST","/history/source",{})).json().token;
 await call("POST","/logout",{});
 assert.equal((await call("GET","/history-source/job",undefined,renewed)).statusCode,401,"last device logout revokes the background source");
});

test("server DM presentation follows only that server's channel members, including number aliases",()=>{
 const groups=[{id:"a",name:"A"},{id:"b",name:"B"},{id:"dm:alice",name:"Alice",kind:"direct" as const},{id:"dm:+123",name:"Alice phone",kind:"direct" as const},{id:"dm:bob",name:"Bob",kind:"direct" as const}];
 assert.deepEqual(serverConversations(groups,{channels:["a"],people:[{id:"alice",number:"+123"}]}).map(g=>g.id),["a","dm:alice","dm:+123"]);
 assert.deepEqual(serverConversations(groups,{channels:[],people:[]}),[]);
});

test("message reads do not await stalled contact enrichment",async t=>{
 const dir=mkdtempSync(join(tmpdir(),"bridge-profile-stall-"));let release!:()=>void;
 const pending=new Promise<any[]>(resolve=>{release=()=>resolve([]);});
 const {app,store}=await createApp({dir,allowLegacyStorageForTests:true,signal:{close(){release();},async call(_u,method){return method==="listGroups"?[{id:"a",name:"A",isMember:true,members:[{uuid:"alice"}]}]:pending;}}});
 t.after(async()=>{release();await app.close();rmSync(dir,{recursive:true,force:true});});
 const owner=store.addDevice();store.db.prepare("UPDATE users SET account='+10000000000' WHERE id=?").run(owner);store.db.prepare("INSERT INTO selected_groups VALUES(?,?,?)").run(owner,"a","A");
 const response=await Promise.race([app.inject({url:"/api/messages?group=a",headers:{authorization:"Bearer "+store.issueSession(owner)}}),new Promise<never>((_,reject)=>{const timer=setTimeout(()=>reject(Error("message read waited for contacts")),1000);timer.unref();})]);
 assert.equal(response.statusCode,200);
});
