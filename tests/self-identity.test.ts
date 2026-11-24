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
