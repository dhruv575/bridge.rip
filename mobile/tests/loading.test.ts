import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchWithDeadline } from "../../shared/request";
import { loadSessionSnapshot } from "../sessionBootstrap";

test("first snapshot resolves own UUID after the group refresh", async()=>{
  const calls:string[]=[];
  const result=await loadSessionSnapshot(async path=>{calls.push(path);return path==="/groups"?[]:{linked:true,vaultLocked:false,selfIds:calls.length===1?["number"]:["number","uuid"]};});
  assert.deepEqual(calls,["/me","/groups","/me"]);
  assert.deepEqual(result.me.selfIds,["number","uuid"]);
});

test("optional identity refresh failure retains successfully loaded chats", async()=>{
  let calls=0;
  const result=await loadSessionSnapshot(async path=>{calls++;if(calls===3)throw Error("offline");return path==="/groups"?[{id:"chat"}]:{linked:true,vaultLocked:false,selfIds:["number"]};});
  assert.deepEqual(result.groups,[{id:"chat"}]);
  assert.deepEqual(result.me.selfIds,["number"]);
});

test("first linked snapshot waits for conversations before becoming ready", async () => {
  let release!: (groups: unknown[]) => void;
  const groups = new Promise<unknown[]>((r) => (release = r));
  let published = false;
  const pending = loadSessionSnapshot(async (path) =>
    path === "/me" ? { linked: true, vaultLocked: false } : groups,
  ).then((x) => {
    published = true;
    return x;
  });
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(published, false);
  release([{ id: "channel" }]);
  const result = await pending;
  assert.equal(result.groups?.length, 1);
});
test("failed groups do not publish an empty first-login snapshot", async () => {
  await assert.rejects(
    loadSessionSnapshot(async (path) => {
      if (path === "/me") return { linked: true, vaultLocked: false };
      throw Error("offline");
    }),
    /offline/,
  );
  let calls = 0;
  const result = await loadSessionSnapshot(async () => {
    calls++;
    return { linked: true, vaultLocked: true };
  });
  assert.equal(result.groups, null);
  assert.equal(calls, 1);
});
test("network timeout includes a stalled response body and aborts the request", async (t) => {
  let aborted = false;
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: unknown, init: RequestInit) => {
      init.signal?.addEventListener("abort", () => (aborted = true));
      return {
        text: () => new Promise(() => {}),
        status: 200,
        headers: new Headers(),
      };
    },
  );
  await assert.rejects(
    fetchWithDeadline("https://bridge.invalid", {}, 15),
    /timed out/,
  );
  assert.equal(aborted, true);
});
test("deadline wrapper preserves HTTP status and JSON errors", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(JSON.stringify({ error: "slow down" }), {
        status: 429,
        headers: { "retry-after": "6" },
      }),
  );
  const response = await fetchWithDeadline("https://bridge.invalid");
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("retry-after"), "6");
  assert.deepEqual(await response.json(), { error: "slow down" });
});

test("foreground watcher cancellation aborts its underlying request",async t=>{
 let aborted=false;
 t.mock.method(globalThis,"fetch",async(_url:unknown,init:RequestInit)=>new Promise((_,reject)=>{
  init.signal?.addEventListener("abort",()=>{aborted=true;reject(Object.assign(Error("Stopped"),{name:"AbortError"}));},{once:true});
 }));
 const controller=new AbortController();
 const request=fetchWithDeadline("https://bridge.invalid",{signal:controller.signal},1000);
 controller.abort();
 await assert.rejects(request,/Stopped/);assert.equal(aborted,true);
});
