import {test} from "node:test";
import assert from "node:assert/strict";
import {recoverRead} from "../../shared/readRecovery";
test("a transient first read recovers without publishing an error or empty value",async()=>{
 let attempts=0;const delays:number[]=[];
 const rows=await recoverRead(async()=>{if(++attempts===1)throw Object.assign(Error("gateway"),{status:503});return ["chat"];},()=>true,async ms=>{delays.push(ms);});
 assert.deepEqual(rows,["chat"]);assert.equal(attempts,2);assert.deepEqual(delays,[800]);
});
test("persistent failure has a finite retry budget",async()=>{
 let attempts=0;
 await assert.rejects(recoverRead(async()=>{attempts++;throw Error("offline");},()=>true,async()=>{}),/offline/);
 assert.equal(attempts,2);
});
test("permission and session failures never retry",async()=>{
 for(const status of [400,401,403,404]){
  let attempts=0;
  await assert.rejects(recoverRead(async()=>{attempts++;throw Object.assign(Error("denied"),{status});},()=>true,async()=>{}),/denied/);
  assert.equal(attempts,1);
 }
});
test("changing scope while waiting cancels the retry",async()=>{
 let attempts=0,active=true;
 await assert.rejects(recoverRead(async()=>{attempts++;throw Error("offline");},()=>active,async()=>{active=false;}),/cancelled/);
 assert.equal(attempts,1);
});
