import { test } from 'node:test';
import assert from 'node:assert/strict';
import {api,decodeResponse} from '../src/api.ts';
test('proxy text and HTML produce useful errors instead of JSON syntax errors',async()=>{
  await assert.rejects(decodeResponse(new Response('upstream error',{status:502})),/temporarily reconnecting/);
  await assert.rejects(decodeResponse(new Response('<html>too large</html>',{status:413})),/too large/);
  await assert.rejects(decodeResponse(new Response('upstream error')),/unexpected response/);
  await assert.rejects(decodeResponse(new Response(JSON.stringify({error:'Not permitted'}),{status:403})),/Not permitted/);
  assert.deepEqual(await decodeResponse(new Response('{"ok":true}')),{ok:true});
});
test('transient reads recover but sends and uploads are never replayed',async()=>{
  const original=globalThis.fetch;let calls=0;
  try {
    globalThis.fetch=async()=>++calls===1?new Response('upstream error',{status:502}):new Response('{"ok":true}');
    assert.deepEqual(await api('/me'),{ok:true});assert.equal(calls,2);
    calls=0;
    await assert.rejects(api('/send',{body:'hello'}),/temporarily reconnecting/);assert.equal(calls,1);
  }finally{globalThis.fetch=original;}
});
