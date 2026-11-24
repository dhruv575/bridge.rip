import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server/app.ts";

test("media bursts cannot consume the messaging allowance and remain rate limited", async t => {
  const dir = mkdtempSync(join(tmpdir(), "media-rate-"));
  const {app, store} = await createApp({dir, allowLegacyStorageForTests:true, signal:{close(){},async call(){return [];}}});
  t.after(async()=>{await app.close();rmSync(dir,{recursive:true,force:true});});
  const owner=store.addDevice();
  const headers={authorization:"Bearer "+store.issueSession(owner)};
  for(let i=0;i<600;i++) {
    const result=await app.inject({url:"/api/photos/missing-"+i,headers});
    assert.notEqual(result.statusCode,429);
  }
  assert.equal((await app.inject({url:"/api/photos/limited",headers})).statusCode,429);
  assert.equal((await app.inject({url:"/api/me",headers})).statusCode,200);
  assert.equal((await app.inject({url:"/api/servers",headers})).statusCode,200);
});
