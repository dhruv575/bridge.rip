import sharp from "sharp";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server/app.ts";
import { Store } from "../server/store.ts";

test("new sessions create their first server explicitly and paired devices see it", async t=>{
  const dir=mkdtempSync(join(tmpdir(),"first-server-"));
  const {app,store}=await createApp({dir,allowLegacyStorageForTests:true,signal:{close(){},async call(_user,method){return method==="listGroups"?[{id:"friends",name:"Friends",isMember:true,members:[]}]:[];}}});
  t.after(async()=>{await app.close();rmSync(dir,{recursive:true,force:true});});
  const session=await app.inject({method:"POST",url:"/api/session",payload:{consent:true,native:true,explicitServer:true}});
  assert.equal(session.statusCode,200);
  const token=session.json().token, owner=store.session(token)!.id;
  store.db.prepare("UPDATE users SET account='+10000000000' WHERE id=?").run(owner);
  // Even a legacy client's chat selection must not silently invent My server.
  store.db.prepare("INSERT INTO selected_groups VALUES(?,?,?)").run(owner,"friends","Friends");
  const headers={authorization:"Bearer "+token};
  assert.deepEqual((await app.inject({method:"GET",url:"/api/servers",headers})).json(),[]);
  const payload={name:"Weekends",channels:["friends"],requestId:"02f049a5-739a-43f7-a0f1-dd1ec03cfd34"};
  const created=await app.inject({method:"POST",url:"/api/servers",headers,payload});
  assert.equal(created.statusCode,200);
  await app.inject({method:"POST",url:"/api/servers",headers,payload});
  const paired=store.issueSession(owner);
  const rows=(await app.inject({method:"GET",url:"/api/servers",headers:{authorization:"Bearer "+paired}})).json();
  assert.equal(rows.length,1);assert.equal(rows[0].name,"Weekends");assert.deepEqual(rows[0].channels,["friends"]);
  const legacy=(await app.inject({method:"POST",url:"/api/session",payload:{consent:true,native:true}})).json();
  const legacyOwner=store.session(legacy.token)!.id;
  store.db.prepare("UPDATE users SET account='+10000000001' WHERE id=?").run(legacyOwner);
  store.db.prepare("INSERT INTO selected_groups VALUES(?,?,?)").run(legacyOwner,"friends","Friends");
  const legacyRows=(await app.inject({method:"GET",url:"/api/servers",headers:{authorization:"Bearer "+legacy.token}})).json();
  assert.equal(legacyRows[0].name,"My server","older clients retain their existing onboarding contract");
});

test("servers share channel references, isolate accounts, survive restart and preserve messages on removal", async t => {
  const dir = mkdtempSync(join(tmpdir(), "servers-"));
  let joined = true;
  const { app, store } = await createApp({ dir, allowLegacyStorageForTests: true, signal: {
    close() {}, async call(_user, method) { return method === "listGroups" ? [
      { id: "one", name: "One", isMember: joined, members: [{ uuid: "person-a" }, { uuid: "person-b" }] },
      { id: "two", name: "Two", isMember: true, members: [{ uuid: "person-a" }] },
      { id: "private", name: "Not selected", isMember: true },
    ] : []; },
  } });
  t.after(async () => { await app.close(); rmSync(dir, { recursive: true, force: true }); });
  const owner = store.addDevice(), other = store.addDevice();
  store.db.prepare("UPDATE users SET account='+10000000000'").run();
  for (const id of ["one", "two"]) store.db.prepare("INSERT INTO selected_groups VALUES(?,?,?)").run(owner, id, id);
  const token = store.issueSession(owner), paired = store.issueSession(owner), stranger = store.issueSession(other);
  const request = (method: any, path = "", payload?: any, credential = token) => app.inject({ method, url: "/api/servers" + path, payload, headers: { authorization: "Bearer " + credential } });
  const migrated = (await request("GET")).json();
  assert.equal(migrated.length, 1);
  assert.equal(migrated[0].name, "My server");
  assert.deepEqual(migrated[0].channels, ["one", "two"]);
  assert.equal((await request("GET")).json().length, 1, "migration is idempotent");
  const a = (await request("POST", "", { name: "Friends", channels: ["one", "two", "one"] })).json();
  assert.deepEqual(a.channels, ["one", "two"]);
  assert.equal(a.people.length, 2);
  const png = await sharp({create:{width:24,height:16,channels:3,background:"red"}}).png().toBuffer();
  const icon = "data:image/png;base64," + png.toString("base64");
  const withIcon = (await request("PUT", "/"+a.id, {name:a.name,channels:a.channels,icon})).json();
  assert.match(withIcon.icon, /^data:image\/webp;base64,/);
  assert.equal((await request("PUT", "/"+a.id, {name:a.name,channels:a.channels})).json().icon, withIcon.icon, "older clients preserve icons");
  assert.equal((await request("GET", "", undefined, paired)).json().find((s:any)=>s.id===a.id).icon,withIcon.icon);
  assert.equal((await request("PUT", "/"+a.id, {name:a.name,channels:a.channels,icon:"data:image/png;base64,YmFk"})).statusCode,400);
  assert.equal((await request("PUT", "/"+a.id, {name:a.name,channels:a.channels,icon:null})).json().icon,null);

  const b = (await request("POST", "", { name: "Work", channels: ["one"] })).json();
  assert.equal((await request("GET", "", undefined, paired)).json().length, 3);
  assert.deepEqual((await request("GET", "", undefined, stranger)).json(), []);
  assert.equal((await request("PUT", "/" + a.id, { name: "Stolen", channels: [] }, stranger)).statusCode, 404);
  assert.equal((await request("DELETE", "/" + a.id, undefined, stranger)).statusCode, 404);
  for (const channels of [["dm:person-a"], ["unknown"]]) assert.equal((await request("POST", "", { name: "Invalid", channels })).statusCode, 403);
  const unselected = await request("POST", "", {name:"New channels",channels:["private"]});
  assert.equal(unselected.statusCode,200);
  assert.deepEqual(unselected.json().channels,["private"]);
  assert.equal(store.permitted(owner,"private"),true);
  assert.equal(store.permitted(other,"private"),false);
  assert.equal((await app.inject({method:"PUT",url:"/api/groups",payload:{ids:["one","two"]},headers:{authorization:"Bearer "+token}})).statusCode,200);
  assert.equal(store.permitted(owner,"private"),true,"legacy selection cannot remove another server's channel");
  assert.equal((await request("POST", "", { name: "  ", channels: [] })).statusCode, 400);
  store.db.prepare("INSERT INTO messages VALUES('kept',?,'one','person-a','History',?,0,NULL)").run(owner, Date.now());
  const updated = await request("PUT", "/" + a.id, { name: "Renamed", channels: ["two"] });
  assert.equal(updated.statusCode, 200);
  assert.equal(updated.json().name, "Renamed");
  assert.equal((await request("DELETE", "/" + a.id)).statusCode, 200);
  assert.equal(store.db.prepare("SELECT count(*) n FROM messages WHERE id='kept'").get()!.n, 1);
  assert.deepEqual((await request("GET")).json().find((s:any)=>s.id===b.id).channels, ["one"]);
  const reopened = new Store(dir, true);
  assert.equal(reopened.db.prepare("SELECT name FROM servers WHERE id=?").get(b.id)!.name, "Work");
  reopened.db.close();
  joined = false;
  const revoked = (await request("GET")).json().find((s:any)=>s.id===b.id);
  assert.deepEqual(revoked.channels, []); assert.deepEqual(revoked.people, []);
  assert.equal((await request("PUT", "/" + b.id, { name: "Work", channels: ["one"] })).statusCode, 403);
  assert.equal(store.db.prepare("SELECT count(*) n FROM server_channels WHERE server_id=?").get(b.id)!.n, 0);
  for (const server of (await request("GET")).json()) await request("DELETE","/"+server.id);
  assert.deepEqual((await request("GET")).json(),[],"deleting servers must not rerun the migration");
});


test("saving refreshes membership once and retries create without duplicates",async t=>{
 const dir=mkdtempSync(join(tmpdir(),"server-save-"));let refreshes=0;
 const {app,store}=await createApp({dir,allowLegacyStorageForTests:true,signal:{close(){},async call(_user,method){if(method==="listGroups"){refreshes++;return [{id:"new",name:"New",isMember:true,members:[{uuid:"member"}]}];}return [];}}});
 t.after(async()=>{await app.close();rmSync(dir,{recursive:true,force:true});});
 const owner=store.addDevice();store.db.prepare("UPDATE users SET account='+10000000000' WHERE id=?").run(owner);const token=store.issueSession(owner);
 const payload={name:"Friends",channels:["new"],requestId:"a3de7fe1-b95a-42c9-bd6f-70809ec0e757"};
 const save=()=>app.inject({method:"POST",url:"/api/servers",headers:{authorization:"Bearer "+token},payload});
 let before=refreshes;const first=await save();assert.equal(first.statusCode,200);assert.equal(refreshes-before,1,"no post-commit Signal refresh");assert.deepEqual(first.json().channels,["new"]);assert.equal(first.json().people.length,1);assert.equal(store.permitted(owner,"new"),true);
 const retry=await save();assert.equal(retry.statusCode,200);assert.equal(retry.json().id,first.json().id);assert.equal(store.db.prepare("SELECT COUNT(*) n FROM servers WHERE user_id=?").get(owner)!.n,1);
});
