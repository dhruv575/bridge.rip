import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Fastify from 'fastify';
import { Store } from '../server/store.ts';
import { parseOG, publicAddress, previewUrl, previewRoutes } from '../server/link-previews.ts';
import { reconcileMessages } from '../shared/messageState.ts';
import type { Message } from '../shared/types.ts';
import { makeSecret, publicKey, open } from '../shared/vaultCrypto.ts';

test('encrypted preview fetches preserve authorization and return encrypted image and metadata', async()=>{
  const dir=mkdtempSync(join(tmpdir(),'coslack-private-og-')),store=new Store(dir),app=Fastify();
  const owner=store.addDevice(), stranger=store.addDevice(), secret=makeSecret();
  let user=owner, revoke=false, reads=0;
  store.vault.migrate(owner,publicKey(secret));
  store.db.prepare('INSERT INTO memberships VALUES(?,?,?)').run(owner,'group','Group');
  store.db.prepare('INSERT INTO selected_groups VALUES(?,?,?)').run(owner,'group','Group');
  store.db.prepare('INSERT INTO messages VALUES(?,?,?,?,?,?,?,NULL)').run('message',owner,'group','person',store.vault.text(owner,'body:message','https://example.com/post'),Date.now(),0);
  app.decorateRequest('user');app.addHook('onRequest',async req=>{req.user=store.user(user)!});
  previewRoutes(app,store,async()=>{reads++;if(revoke)store.db.prepare("DELETE FROM messages WHERE id='message'").run();return {title:'Private title',description:'Private description',image:Buffer.from('private-image')};});
  const request=(url='https://example.com/post')=>app.inject({method:'POST',url:'/api/link-preview',payload:{messageId:'message',url}});
  try {
    const response=await request();assert.equal(response.statusCode,200);
    assert.ok(!response.body.includes('Private title'));
    const payload=JSON.parse(open(response.json().payload,secret,'preview:message'));
    assert.equal(payload.title,'Private title');assert.equal(payload.image,'data:image/webp;base64,'+Buffer.from('private-image').toString('base64'));
    assert.equal(response.headers['cache-control'],'no-store');
    user=stranger;assert.equal((await request()).statusCode,404);user=owner;
    assert.equal((await request('http://127.0.0.1')).statusCode,400);assert.equal(reads,1);
    revoke=true;assert.equal((await request('https://example.com/other')).statusCode,404);
  } finally {await app.close();store.db.close();rmSync(dir,{recursive:true,force:true});}
});
test('metadata supports OG, relative images, entities and title fallback',()=>{
  assert.deepEqual(parseOG(`<head><meta content="A &amp; B" property="og:title"><meta name='description' content='Read &#39;this&#39;'><meta property='og:image' content='/cover.png'></head>`,'https://example.com/post'),{title:'A & B',description:"Read 'this'",image:'https://example.com/cover.png'});
  assert.equal(parseOG('<title>Fallback</title><meta property="og:image" content="http://127.0.0.1/x">','https://example.com').image,undefined);
});
test('preview destinations reject private, mapped and special addresses',()=>{
  for(const ip of ['127.0.0.1','10.0.0.1','169.254.169.254','192.168.1.1','100.64.0.1','::1','::ffff:127.0.0.1','fc00::1','2001:db8::1','2002:7f00:1::']) assert.equal(publicAddress(ip),false,ip);
  assert.equal(publicAddress('1.1.1.1'),true);assert.equal(publicAddress('2606:4700:4700::1111'),true);
  for(const url of ['file:///x','http://2130706433/','http://example.com:8080/','https://user:pass@example.com/']) assert.throws(()=>previewUrl(url));
});
test('unchanged polling preserves identities; edits and expiry remain observable',()=>{
  const old=[{id:'one',body:'hello'},{id:'two',body:'there'}] as Message[];
  assert.equal(reconcileMessages(old,structuredClone(old)),old);
  const edited=reconcileMessages(old,[old[0],{...old[1],body:'edited'}]);
  assert.equal(edited[0],old[0]);assert.notEqual(edited[1],old[1]);
  assert.equal(reconcileMessages(old,[old[0]]).length,1);
});
test('preview and image access remain tied to permitted, retained message',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'coslack-og-')),store=new Store(dir,true),app=Fastify();
  const user=store.addDevice();let reads=0;
  store.db.prepare('INSERT INTO memberships VALUES(?,?,?)').run(user,'group','Group');
  store.db.prepare('INSERT INTO selected_groups VALUES(?,?,?)').run(user,'group','Group');
  store.db.prepare('INSERT INTO messages VALUES(?,?,?,?,?,?,?,NULL)').run('message',user,'group','person','https://example.com/post',Date.now(),0);
  app.decorateRequest('user');app.addHook('onRequest',async req=>{req.user=store.user(user)!});
  previewRoutes(app,store,async()=>{reads++;return {title:'OG title',description:'Description',image:Buffer.from('image')}});
  const path='/api/messages/message/link-preview?url='+encodeURIComponent('https://example.com/post');
  try {
    const response=await app.inject(path);assert.equal(response.statusCode,200);assert.equal(response.json().title,'OG title');
    assert.equal((await app.inject(response.json().image)).statusCode,200);assert.equal(reads,1);
    assert.equal((await app.inject(path.replace('example.com','other.com'))).statusCode,400);
    store.db.prepare('DELETE FROM selected_groups WHERE user_id=?').run(user);
    assert.equal((await app.inject(path)).statusCode,404);assert.equal((await app.inject(path+'&image=1')).statusCode,404);
  } finally {await app.close();store.db.close();rmSync(dir,{recursive:true,force:true});}
});

test('preview bursts queue instead of dropping work beyond the concurrency limit', async()=>{
  const dir=mkdtempSync(join(tmpdir(),'coslack-og-queue-')),store=new Store(dir,true),app=Fastify();
  const user=store.addDevice();let active=0,maxActive=0,reads=0;
  store.db.prepare('INSERT INTO memberships VALUES(?,?,?)').run(user,'group','Group');
  store.db.prepare('INSERT INTO selected_groups VALUES(?,?,?)').run(user,'group','Group');
  app.decorateRequest('user');app.addHook('onRequest',async req=>{req.user=store.user(user)!});
  previewRoutes(app,store,async url=>{reads++;active++;maxActive=Math.max(maxActive,active);await new Promise(resolve=>setTimeout(resolve,20));active--;return {title:url,description:""};});
  try {
    const paths=Array.from({length:10},(_,index)=>{
      const url=`https://example.com/${index}`;
      store.db.prepare('INSERT INTO messages VALUES(?,?,?,?,?,?,?,NULL)').run(`message-${index}`,user,'group','person',url,Date.now()+index,0);
      return `/api/messages/message-${index}/link-preview?url=${encodeURIComponent(url)}`;
    });
    const responses=await Promise.all(paths.map(path=>app.inject(path)));
    assert.ok(responses.every(response=>response.statusCode===200));
    assert.equal(reads,10);assert.equal(maxActive,6);
  } finally {await app.close();store.db.close();rmSync(dir,{recursive:true,force:true});}
});
