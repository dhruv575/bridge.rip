import {test} from "node:test";
import assert from "node:assert/strict";
import {historyBatches} from "../scripts/history-batches.ts";
test("history uploads bound encoded bytes without losing messages or repeating contacts",()=>{
 const messages=Array.from({length:103},(_,id)=>({id,body:"🫶".repeat(18000)}));
 const contacts=[{recipient:"a",name:"A"}];
 const batches=[...historyBatches({account:"test",contacts,messages})];
 assert.deepEqual(batches.flatMap(b=>b.batch.messages),messages);
 assert.equal(batches.at(-1)!.processed,103);
 assert.equal(batches.filter(b=>b.batch.contacts.length).length,1);
 assert.ok(batches.every(b=>Buffer.byteLength(JSON.stringify(b.batch))<2_000_000));
 assert.throws(()=>[...historyBatches({account:"test",contacts:[],messages:[{body:"x".repeat(2_000_001)}]})],/upload limit/);
});
