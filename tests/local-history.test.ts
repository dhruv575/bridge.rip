import { test } from "node:test";
import assert from "node:assert/strict";
import { clearLocalHistory, localHistoryQuery } from "../shared/localHistory.ts";

test("inline conversation search uses exact channel identity even with identical titles",async()=>{
  clearLocalHistory();
  const request=async(path:string)=>path==="/vault/revision"?{id:"scope-owner",revision:"1"}:{messages:[{id:"a",groupId:"one",groupName:"Friends",body:"hello",timestamp:1},{id:"b",groupId:"two",groupName:"Friends",body:"hello",timestamp:2}],next:null};
  const scoped=await localHistoryQuery("/search?q=hello&group=one",request);
  assert.deepEqual(scoped.messages!.map((m:any)=>m.id),["a"]);
  assert.equal((await localHistoryQuery("/search?q=hello",request)).total,2);
});

test("history imports reconcile with search without restarting the download or retaining deleted content",async()=>{
 clearLocalHistory();let downloads=0,revision=1,changes=0;
 const request=async(path:string):Promise<any>=>{
  if(path==="/vault/revision")return {id:"delta-owner",revision:String(revision),cursor:revision};
  if(path.startsWith("/vault/messages")){downloads++;revision=2;return {messages:[{id:"deleted",body:"old",timestamp:1},{id:"retained",body:"hello",timestamp:2}],next:null};}
  if(path.startsWith("/vault/changes")){changes++;return {id:"delta-owner",revision:String(revision),cursor:revision,reset:false,hasMore:false,removed:["deleted"],messages:[{id:"imported",body:revision===3?"edited":"hello imported",timestamp:3}],names:{},groups:{}};}
  throw Error("Unexpected request");
 };
 const first=await localHistoryQuery("/search",request);assert.equal(first.total,2);assert.equal(downloads,1);
 revision=3;const edited=await localHistoryQuery("/search?q=edited",request);
 assert.equal(edited.total,1);assert.equal(downloads,1);assert.equal(changes,2);
});

test("typing and library navigation share one history download; cached queries reuse the index", async () => {
  clearLocalHistory(); let pages = 0;
  const request = async (path: string) => {
    if (path === "/vault/revision") return { id:"owner", revision:"1" };
    pages++; await new Promise(resolve => setTimeout(resolve, 20));
    return { messages:[{id:"one",body:"Design prototype https://example.com",timestamp:1,previews:[{url:"https://example.com",image:"/api/photos/image"}]}], next:null };
  };
  const results = await Promise.all([localHistoryQuery("/search?q=design", request), localHistoryQuery("/search?q=proto", request), localHistoryQuery("/library", request)]);
  assert.equal(pages, 1); assert.ok(results.every(r => r.total === 1));
  assert.equal((results[2] as any).items[0].image,"/api/photos/image");
  assert.equal((await localHistoryQuery("/search?q=prototype",request)).total,1); assert.equal(pages,1);
});

test("signout during history loading cannot restore decrypted history into the next session", async () => {
  clearLocalHistory(); let started!: () => void, release!: () => void;
  const waiting = new Promise<void>(r => { started = r; });
  const blocked = new Promise<void>(r => { release = r; });
  const pending = localHistoryQuery("/search", async path => {
    if(path === "/vault/revision") return {id:"old", revision:"1"};
    started(); await blocked;
    return {messages:[{id:"secret",body:"old account",timestamp:1}],next:null};
  });
  await waiting; clearLocalHistory(); release();
  await assert.rejects(pending,/session changed/);
  const result = await localHistoryQuery("/search",async path => path === "/vault/revision" ? {id:"new",revision:"1"} : {messages:[],next:null});
  assert.equal(result.total,0);
});

test("history changes during the initial download are retried and expired messages are omitted", async () => {
  clearLocalHistory(); let checks=0,pages=0;
  const result=await localHistoryQuery("/search",async path=>{
    if(path === "/vault/revision")return {id:"owner",revision:++checks===1?"1":"2"};
    pages++; return {messages:[{id:"a",body:"expired",expires:1,timestamp:1},{id:"b",body:"retained",timestamp:2}],next:null};
  });
  assert.equal(pages,2); assert.equal(result.total,1);
});
