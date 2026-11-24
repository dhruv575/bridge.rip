import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {catalogPrefix,catalogManifest,thumbnailId} from '../../server/catalog.ts';
const root=path.resolve(process.argv[2]||'.tools/gif-catalog');
const config=JSON.parse(fs.readFileSync(process.env.BRIDGE_STORAGE_CONFIG||path.join(process.env.USERPROFILE!,'.codex/bridge-collection-storage.json'),'utf8'));
const entries=fs.readFileSync(path.join(root,'enriched.jsonl'),'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l));
const unique=new Map<string,any>();for(const entry of entries){if(unique.get(entry.id)?.modelRevision==='verified-source-metadata'&&entry.modelRevision!=='verified-source-metadata')continue;unique.set(entry.id,entry);}
const approvedPath=path.join(root,'approved-commons.json');const approved=new Set<string>(fs.existsSync(approvedPath)?JSON.parse(fs.readFileSync(approvedPath,'utf8')):[]);
const rows=[...unique.values()].filter(r=>r.accepted&&(r.modelRevision==='verified-source-metadata'||approved.has(r.id))).map(r=>({...r,title:r.title.slice(0,160)})).slice(0,10000);
const checkpoint=path.join(root,'published.json'),done=new Set<string>(fs.existsSync(checkpoint)?JSON.parse(fs.readFileSync(checkpoint,'utf8')):[]);
async function put(id:string,bytes:Buffer){for(let attempt=0;;attempt++){try{const r=await fetch(config.url+'/'+catalogPrefix+'/'+id,{method:'PUT',headers:{Authorization:'Bearer '+config.token},body:new Uint8Array(bytes),signal:AbortSignal.timeout(45000)});if(!r.ok)throw Error('Storage upload failed: '+r.status);return;}catch(error){if(attempt>=3)throw error;await new Promise(resolve=>setTimeout(resolve,1000*2**attempt));}}}
const queue=rows.filter(r=>!done.has(r.id));async function worker(){while(queue.length){const r=queue.shift()!;const bytes=fs.readFileSync(path.join(root,'media',r.id+'.gif'));if(crypto.createHash('sha256').update(bytes).digest('hex')!==r.sha256)throw Error('Source integrity mismatch');await put(r.id,bytes);await put(thumbnailId(r.id),fs.readFileSync(path.join(root,'media',r.id+'.webp')));done.add(r.id);fs.writeFileSync(checkpoint,JSON.stringify([...done]));if(done.size%25===0)console.log(JSON.stringify({uploaded:done.size}));}}
await Promise.all(Array.from({length:Math.min(32,Math.max(1,Number(process.env.CATALOG_UPLOAD_CONCURRENCY)||12))},worker));
const manifest=rows.map(({accepted,modelRevision,...r})=>r);await put(catalogManifest,Buffer.from(JSON.stringify(manifest)));console.log(JSON.stringify({published:manifest.length,target:10000}));
