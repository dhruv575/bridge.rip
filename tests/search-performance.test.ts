import {test} from "node:test";
import assert from "node:assert/strict";
import {clearSearchHistory,configureSearchStorage,searchHistoryQuery,subscribeSearch,setSearchActive} from "../shared/searchHistory.ts";
import {createVaultDecoder} from "../shared/vaultDecoder.ts";
import {makeSecret,publicKey,seal} from "../shared/vaultCrypto.ts";
import {mergeMessageDelta} from "../shared/messageDelta.ts";

test("search returns recent matches before the archive, resumes only while observed, and scopes requests",async()=>{
 clearSearchHistory();let pages=0,change!:()=>void;const update=new Promise<void>(r=>change=r);
 const stop=subscribeSearch("room",change);
 const request=async(path:string):Promise<any>=>{
  if(path==="/vault/revision")return {id:"owner",revision:"1",cursor:1};
  assert.ok(path.includes("group=room"));pages++;
  return {id:"owner",revision:"1",cursor:1,messages:[{id:String(pages),groupId:"room",body:"matching text",timestamp:10-pages}],next:pages===1?{before:9,beforeId:"1"}:null};
 };
 const first=await searchHistoryQuery("/search?q=matching&group=room",request);
 assert.equal(first.total,1);assert.equal(first.indexing,true);assert.equal(pages,1);
 await update;stop();
 const complete=await searchHistoryQuery("/search?q=matching&group=room",request);assert.equal(complete.total,2);assert.equal(complete.indexing,false);assert.equal(pages,2);
});
test("persisted search validates access, applies deletions and never downloads an unchanged archive",async()=>{
 clearSearchHistory();configureSearchStorage({async read(){return {id:"owner",revision:"1",cursor:1,next:null,messages:[{id:"secret",body:"private",timestamp:1}]};},async write(){}});
 let pages=0;
 const result=await searchHistoryQuery("/search?q=private",async path=>{
  if(path==="/vault/revision")return {id:"owner",revision:"2",cursor:2};
  if(path.startsWith("/vault/changes"))return {id:"owner",revision:"2",cursor:2,removed:["secret"],messages:[],hasMore:false};
  pages++;throw Error("Unexpected download");
 });
 assert.equal(result.total,0);assert.equal(pages,0);
 await assert.rejects(searchHistoryQuery("/search",async()=>{throw Error("Unauthorized");}),/Unauthorized/);
});
test("background search pauses archive downloads",async()=>{
 clearSearchHistory();setSearchActive(false);let pages=0;const stop=subscribeSearch("",()=>{});
 try{
  await searchHistoryQuery("/search",async path=>path==="/vault/revision"?{id:"owner",revision:"1",cursor:1}:({id:"owner",revision:"1",cursor:1,messages:[{id:String(++pages),body:"hello",timestamp:1}],next:{before:1,beforeId:"1"}}));
  await new Promise(r=>setTimeout(r,1100));assert.equal(pages,1);
 }finally{stop();setSearchActive(true);clearSearchHistory();}
});
test("account switch during search cannot expose an earlier session",async()=>{
 clearSearchHistory();let release!:(value:any)=>void,started!:()=>void;const ready=new Promise<void>(r=>started=r);
 const pending=searchHistoryQuery("/search",async path=>{if(path==="/vault/revision")return {id:"old",revision:"1",cursor:1};started();return new Promise(r=>release=r);});
 await ready;clearSearchHistory();release({id:"old",revision:"1",cursor:1,messages:[{id:"old",body:"private"}],next:null});await assert.rejects(pending,/session changed/);
});
test("decryption reuse retains context binding and invalidates on key changes; quiet deltas preserve identity",async()=>{
 let key=makeSecret();const original=key,body=seal("hello",publicKey(key),"body:one"),decoder=createVaultDecoder(()=>key);
 const message={id:"one",body};assert.equal(decoder.decode(message).body,"hello");assert.equal(decoder.decode(message).body,"hello");
 assert.throws(()=>decoder.decode({id:"two",body}),/context/);
 key=makeSecret();assert.throws(()=>decoder.decode(message),/decrypted/);key=original;
 assert.equal((await decoder.page({messages:[message]})).messages[0].body,"hello");
 const previous:any[]=[{id:"one",timestamp:1}];assert.equal(mergeMessageDelta(previous,{reset:false,cursor:1,messages:[],removed:[],hasMore:false}),previous);
});


test("server search remains bounded across global cache reuse, empty scopes and query filters",async()=>{
 clearSearchHistory();
 const messages=[{id:"a",groupId:"a",body:"hello",timestamp:3},{id:"b",groupId:"b",body:"hello",timestamp:2},{id:"c",groupId:"c",body:"hello",timestamp:1}];
 const request=async(path:string):Promise<any>=>path==="/vault/revision"?{id:"owner",revision:"1",cursor:1}:{id:"owner",revision:"1",cursor:1,messages,next:null};
 await searchHistoryQuery("/search?q=hello",request);
 const path="/search?q=hello&groups="+encodeURIComponent(JSON.stringify(["a","b"]));
 assert.equal((await searchHistoryQuery(path,request)).total,2);
 assert.equal((await searchHistoryQuery("/search?q=hello&groups=%5B%5D",request)).total,0);
 assert.equal((await searchHistoryQuery("/search?q=hello%20in:c&groups=%5B%22a%22%5D",request)).total,0);
 clearSearchHistory();
 let requested="";await searchHistoryQuery(path,async p=>{if(p!=="/vault/revision")requested=p;return request(p);});
 assert.deepEqual(JSON.parse(new URL(requested,"https://local.invalid").searchParams.get("groups")!),["a","b"]);
});
