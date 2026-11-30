import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mediaJobQueue} from '../shared/mediaJobs.ts';
test('media decoder queue bounds concurrency and releases slots after failures',async()=>{
 const run=mediaJobQueue(2);let active=0,peak=0,finished=0;
 const results=await Promise.allSettled(Array.from({length:12},(_,i)=>run(async()=>{active++;peak=Math.max(peak,active);try{await new Promise(r=>setTimeout(r,5));if(i===3)throw Error('bad video');finished++;}finally{active--;}})));
 assert.equal(peak,2);assert.equal(finished,11);assert.equal(results.filter(r=>r.status==='rejected').length,1);assert.equal(await run(async()=>42),42);
});
