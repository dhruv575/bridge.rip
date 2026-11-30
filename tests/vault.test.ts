import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,readFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {Store} from "../server/store.ts";
import {createApp} from "../server/app.ts";
import {ingest} from "../server/ingest.ts";
import {saveFile} from "../server/files.ts";
import {seal,open,makeSecret,publicKey,wrapSecret,unwrapSecret,unlockTree} from "../shared/vaultCrypto.ts";
import {localHistoryQuery} from "../shared/localHistory.ts";

test("NaCl envelopes reject tampering, wrong keys and context substitution; transfer keys never need the server",()=>{
  const secret=makeSecret(), transfer=makeSecret();
  const a=seal("private message",publicKey(secret),"body:a");
  assert.equal(open(a,secret,"body:a"),"private message");
  assert.notEqual(a,seal("private message",publicKey(secret),"body:a"));
  assert.throws(()=>open(a,makeSecret()));
  assert.throws(()=>open(a,secret,"body:b"));
  const parts=JSON.parse(a.slice(4));parts[3]=(parts[3][0]==="A"?"B":"A")+parts[3].slice(1);
  assert.throws(()=>open("cv1:"+JSON.stringify(parts),secret));
  const wrapped=wrapSecret(secret,transfer);
  assert.equal(unwrapSecret(wrapped,transfer),secret);
  assert.throws(()=>unwrapSecret(wrapped,makeSecret()));
  assert.ok(!wrapped.includes(secret));
});

test("legacy migration removes content from SQLite and WAL, preserves history, and never persists the private key",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"vault-migration-"));
  const store=new Store(dir,true);
  t.after(()=>{store.db.close();rmSync(dir,{recursive:true,force:true});});
  const user=store.addDevice();
  store.db.prepare("UPDATE users SET account=? WHERE id=?").run("+1111",user);
  store.db.prepare("INSERT INTO memberships VALUES(?,?,?)").run(user,"group","Group");
  store.db.prepare("INSERT INTO selected_groups VALUES(?,?,?)").run(user,"group","Group");
  const body="UNIQUE-PLAINTEXT-MESSAGE-8276",filename="PRIVATE-FILENAME-6419.txt",file="PRIVATE-FILE-BYTES-9352";
  const event={account:"+1111",envelope:{sourceUuid:"sender",dataMessage:{timestamp:Date.now(),message:body,groupInfo:{groupId:"group"},previews:[{url:"https://private.example/secret",title:"PRIVATE-PREVIEW-3497"}]}}};
  const id=ingest(store,user,event)!;
  await saveFile(store,user,id,Buffer.from(file),filename);
  store.db.prepare("INSERT INTO saved_messages VALUES(?,?,'saved',NULL,?,?)").run(user,id,"PRIVATE-NOTE-4123",Date.now());
  const secret=makeSecret();store.vault.migrate(user,publicKey(secret));
  assert.equal(open(String(store.db.prepare("SELECT body FROM messages WHERE id=?").get(id)!.body),secret,`body:${id}`),body);
  const storedFile=store.db.prepare("SELECT * FROM files WHERE message_id=?").get(id)!;
  assert.equal(Buffer.from(open(Buffer.from(storedFile.data as Uint8Array).toString(),secret,`file:${storedFile.id}`),"base64").toString(),file);
  assert.equal(open(String(storedFile.name),secret),filename);
  assert.equal(store.db.prepare("SELECT count(*) n FROM message_search WHERE user_id=?").get(user)!.n,0);
  for(const name of ["bridge.sqlite","bridge.sqlite-wal"]) {
    let bytes:Buffer;try{bytes=readFileSync(join(dir,name));}catch{continue;}
    for(const text of [body,filename,file,"PRIVATE-NOTE-4123","PRIVATE-PREVIEW-3497",secret])assert.ok(!bytes.includes(Buffer.from(text)),`${name} retained plaintext`);
  }
  assert.throws(()=>store.vault.migrate(user,publicKey(makeSecret())));
  ingest(store,user,{...event,envelope:{...event.envelope,dataMessage:{...event.envelope.dataMessage,timestamp:Date.now()+1,message:"NEW-PRIVATE-6213"}}});
  assert.equal(store.db.prepare("SELECT count(*) n FROM message_search WHERE user_id=?").get(user)!.n,0);
});

test("encrypted API never returns message plaintext and disables server search, MCP and removed AI routes",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"vault-api-"));
  const {app,store}=await createApp({dir,signal:{close(){},async call(_u,m){return m==="listGroups"?[{id:"group",name:"Group",isMember:true}]:[];}}});
  t.after(async()=>{await app.close();rmSync(dir,{recursive:true,force:true});});
  const user=store.addDevice(),token=store.issueSession(user),secret=makeSecret();
  const req=(url:string,method:any="GET",payload?:any)=>app.inject({url,method,payload,headers:{authorization:"Bearer "+token}});
  assert.equal((await req("/api/link","POST",{consent:true})).statusCode,428);
  assert.equal((await req("/api/vault","POST",{publicKey:publicKey(secret)})).statusCode,200);
  store.db.prepare("UPDATE users SET account=? WHERE id=?").run("+1111",user);
  await req("/api/groups","PUT",{ids:["group"]});
  const id=ingest(store,user,{account:"+1111",envelope:{sourceUuid:"sender",dataMessage:{timestamp:Date.now(),message:"API-PRIVATE-7218",groupInfo:{groupId:"group"}}}})!;
  const sharp=(await import("sharp")).default;
  const {saveFile}=await import("../server/files.ts");
  const png=await sharp({create:{width:1200,height:900,channels:3,background:"#abcdef"}}).png().toBuffer();
  await saveFile(store,user,id,png,"Original.png");
  const response=await req("/api/message/"+id);
  assert.equal(response.statusCode,200);
  assert.ok(!response.body.includes("API-PRIVATE-7218"));
  assert.equal(unlockTree(response.json(),secret).body,"API-PRIVATE-7218");
  const photo=response.json().photos[0];
  const thumbnail=(await req(photo.thumbnailUrl)).json();
  assert.equal(thumbnail.context,"photo:"+photo.id+":thumbnail");
  const thumbBytes=Buffer.from(open(thumbnail.encrypted,secret,thumbnail.context),"base64");
  assert.equal((await sharp(thumbBytes).metadata()).width,640);
  assert.throws(()=>open(thumbnail.encrypted,secret,"photo:"+photo.id));
  const original=(await req(photo.originalUrl)).json();
  assert.deepEqual(Buffer.from(open(original.encrypted,secret,original.context),"base64"),png);

  const changes=await req("/api/vault/changes?cursor=0");
  assert.equal(changes.statusCode,200);
  assert.ok(!changes.body.includes("API-PRIVATE-7218"));
  assert.equal(unlockTree(changes.json(),secret).messages.find((m:any)=>m.id===id).body,"API-PRIVATE-7218");
  assert.equal((await req("/api/search?q=PRIVATE")).statusCode,409);
  assert.equal((await req("/api/mcp/tokens","POST",{label:"test"})).statusCode,409);
  assert.equal((await req("/api/ai/settings")).statusCode,404);
  assert.equal((await req("/api/ai/answer","POST",{q:"test"})).statusCode,404);
  const transfer=makeSecret();
  const pair=(await req("/api/pairing","POST",{wrappedKey:wrapSecret(secret,transfer)})).json();
  const redeemed=await app.inject({method:"POST",url:"/api/pairing/redeem",payload:{code:pair.code,consent:true}});
  assert.equal(redeemed.statusCode,200);
  assert.equal(unwrapSecret(redeemed.json().wrappedKey,transfer),secret);
  assert.equal(store.session(redeemed.json().token)?.id,user);
});

test("local search and library inspect decrypted history without sending query terms to the server",async()=>{
  const paths:string[]=[];
  const request=async(path:string)=>{paths.push(path);if(path==="/vault/revision")return {id:"test",revision:"1"};return {messages:[{id:"a",body:"A private recommendation https://example.com",senderName:"Maya",groupName:"Builders",timestamp:Date.now(),files:[{id:"f",name:"Notes.txt",mime:"text/plain",url:"/api/files/f"}]}],next:null};};
  const result=await localHistoryQuery('/search?q='+encodeURIComponent('from:"Maya" in:"Builders" recom has:link'),request);
  assert.equal(result.total,1);
  assert.equal((await localHistoryQuery('/library?q=Notes',request)).total,1);
  assert.ok(paths.every(p=>p.startsWith('/vault/messages?after=')||p==="/vault/revision"));
});
