import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createApp} from "../server/app.ts";

test("own Signal aliases remain session scoped and survive group refresh without exposing peers",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"bridge-self-"));
  const {app,store}=await createApp({dir,allowLegacyStorageForTests:true,signal:{close(){},async call(_user,method,params){
    if(method==="listGroups")return [{id:"group",name:"Group",isMember:true,members:[{uuid:"self-"+params?.account,number:params?.account},{uuid:"peer",number:"+1999"}]}];
    return [];
  }}});
  t.after(async()=>{await app.close();rmSync(dir,{recursive:true,force:true});});
  for(const number of ["+1001","+1002"]){
    const user=store.addDevice();store.db.prepare("UPDATE users SET account=? WHERE id=?").run(number,user);
    const headers={authorization:"Bearer "+store.issueSession(user)};
    assert.deepEqual((await app.inject({url:"/api/me",headers})).json().selfIds,[number]);
    assert.equal((await app.inject({url:"/api/groups",headers})).statusCode,200);
    assert.deepEqual((await app.inject({url:"/api/me",headers})).json().selfIds,[number,"self-"+number]);
  }
  assert.equal((await app.inject({url:"/api/me"})).statusCode,401);
});

test("self mention labels refresh old cached messages and stay account scoped", async t => {
  const dir=mkdtempSync(join(tmpdir(),"bridge-self-mention-"));
  let reveal=false;
  const signal={close(){},async call(_user:string,method:string,params:any){
    return method==="listGroups"?[{id:"group",name:"Group",isMember:true,members:[
      {uuid:"peer",number:"+1999"},...(reveal?[{uuid:"self-"+params.account,number:params.account}]:[])
    ]}]:[];
  }};
  let instance=await createApp({dir,allowLegacyStorageForTests:true,signal});
  t.after(async()=>{await instance.app.close();rmSync(dir,{recursive:true,force:true});});
  const owner=instance.store.addDevice();
  instance.store.db.prepare("UPDATE users SET account='+1001' WHERE id=?").run(owner);
  instance.store.db.prepare("INSERT INTO selected_groups VALUES(?,?,?)").run(owner,"group","Group");
  const headers={authorization:"Bearer "+instance.store.issueSession(owner)};
  instance.store.db.prepare("INSERT INTO messages VALUES(?,?,?,?,?,?,0,NULL)").run("mention",owner,"group","peer","Hi \uFFFC \uFFFC \uFFFC",Date.now());
  instance.store.db.prepare("INSERT INTO message_meta VALUES(?,?)").run("mention",JSON.stringify({mentions:[
    {start:3,length:1,recipient:"self-+1001"},{start:5,length:1,recipient:"+1001"},{start:7,length:1,recipient:"self-+1002"}
  ],textStyles:[],previews:[]}));
  const sync=async(cursor?:number)=>(await instance.app.inject({url:"/api/messages/sync?group=group"+(cursor===undefined?"":"&cursor="+cursor),headers})).json();
  const initial=await sync();
  assert.deepEqual(initial.messages[0].mentions.map((m:any)=>m.name),["Signal member","You","Signal member"]);
  reveal=true;
  const delta=await sync(initial.cursor);
  assert.equal(delta.reset,false);
  assert.deepEqual(delta.messages[0].mentions.map((m:any)=>m.name),["You","You","Signal member"]);
  assert.equal(delta.messages[0].body,initial.messages[0].body);
  assert.deepEqual((await sync(delta.cursor)).messages,[]);
  const history=(await instance.app.inject({url:"/api/messages?group=group",headers})).json();
  assert.equal(history[0].mentions[0].name,"You");
  await instance.app.close();
  instance=await createApp({dir,allowLegacyStorageForTests:true,signal});
  const restarted=await sync(delta.cursor);
  assert.equal(restarted.messages[0].mentions[0].name,"You");
  assert.deepEqual((await sync(restarted.cursor)).messages,[]);
});
