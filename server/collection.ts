import type {FastifyInstance} from 'fastify';
import type {Store} from './store.ts';
import {digest} from './store.ts';
import {inspectFile} from './files.ts';
import {z} from 'zod';

export interface CollectionStorage {put(key:string,bytes:Uint8Array):Promise<void>;get(key:string):Promise<Uint8Array>;delete(key:string):Promise<void>}
export function remoteCollectionStorage():CollectionStorage {
  async function call(key:string,method:string,bytes?:Uint8Array) {
    const url=process.env.COLLECTION_STORAGE_URL?.trim(),token=process.env.COLLECTION_STORAGE_TOKEN?.trim();
    if(!url||!token)throw Object.assign(Error('Private collection storage is not configured'),{statusCode:503});
    const response=await fetch(url+'/'+key,{method,headers:{Authorization:'Bearer '+token},body:bytes?Buffer.from(bytes):undefined,signal:AbortSignal.timeout(20000)});
    if(!response.ok)throw Object.assign(Error('Collection storage unavailable. Please retry.'),{statusCode:503});
    return new Uint8Array(await response.arrayBuffer());
  }
  return {put:async(k,b)=>{await call(k,'PUT',b);},get:k=>call(k,'GET'),delete:async k=>{await call(k,'DELETE');}};
}
const metadata=z.object({title:z.string().trim().min(1).max(80),tags:z.array(z.string().trim().min(1).max(30)).max(12)});
const idSchema=z.uuid();
const maxBytes=10*1024*1024;
export function collectionRoutes(app:FastifyInstance,store:Store,storage:CollectionStorage=remoteCollectionStorage()) {
  store.db.exec(`CREATE TABLE IF NOT EXISTS collection_items(id TEXT NOT NULL,user_id TEXT NOT NULL REFERENCES users(id),meta TEXT NOT NULL,mime TEXT NOT NULL,bytes INTEGER NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(user_id,id));`);
  const locks=new Map<string,Promise<unknown>>();
  async function lock<T>(owner:string,work:()=>Promise<T>):Promise<T>{const previous=locks.get(owner)??Promise.resolve();const current=previous.catch(()=>{}).then(work);locks.set(owner,current);try{return await current;}finally{if(locks.get(owner)===current)locks.delete(owner);}}
  const key=(owner:string,id:string)=>digest(owner)+'/'+id;
  const record=(row:any)=>({id:row.id,collectionMeta:row.meta,mime:row.mime,size:row.bytes,created:row.created,url:'/api/collection/'+row.id+'/media'});
  const row=(owner:string,id:string)=>store.db.prepare('SELECT * FROM collection_items WHERE user_id=? AND id=?').get(owner,id);
  app.get('/api/collection',async req=>store.db.prepare('SELECT * FROM collection_items WHERE user_id=? ORDER BY created DESC,id').all(req.user.id).map(record));
  app.put('/api/collection/:id',{bodyLimit:maxBytes},async(req,reply)=>{
    const id=idSchema.parse((req.params as any).id),owner=req.user.id;
    if(!Buffer.isBuffer(req.body))return reply.code(400).send({error:'Choose a GIF or image'});
    let meta: z.infer<typeof metadata>;
    try{meta=metadata.parse(JSON.parse(decodeURIComponent(String(req.headers['x-collection-meta']??''))));}catch{return reply.code(400).send({error:'Add a title and up to 12 tags'});}
    const file=await inspectFile(req.body,meta.title);
    if(!['image/gif','image/png','image/jpeg','image/webp'].includes(file.mime))return reply.code(415).send({error:'Choose a GIF, PNG, JPEG or WebP image'});
    return lock(owner,async()=>{
      const existing=row(owner,id);if(existing)return record(existing);
      const quota=store.db.prepare('SELECT count(*) AS count,COALESCE(sum(bytes),0) AS bytes FROM collection_items WHERE user_id=?').get(owner)!;
      if(Number(quota.count)>=250||Number(quota.bytes)+file.data.length>250*1024*1024)throw Object.assign(Error('Collection limit reached: 250 items or 250 MB'),{statusCode:413});
      const encrypted=store.vault.bytes(owner,'collection:'+id,file.data);
      const encryptedMeta=store.vault.text(owner,'collection-meta:'+id,JSON.stringify(meta));
      await storage.put(key(owner,id),encrypted);
      try {
        if(!store.session(req.headers.authorization?.slice(7) ?? req.cookies.session ?? ""))throw Object.assign(Error('Session expired'),{statusCode:401});
        store.db.prepare('INSERT INTO collection_items VALUES(?,?,?,?,?,?)').run(id,owner,encryptedMeta,file.mime,file.data.length,Date.now());
      } catch(error) {await storage.delete(key(owner,id)).catch(()=>{});throw error;}
      return record(row(owner,id));
    });
  });
  app.get('/api/collection/:id/media',async(req,reply)=>{
    const id=idSchema.parse((req.params as any).id),owner=req.user.id;
    const item=row(owner,id);if(!item)return reply.code(404).send({error:'Collection item unavailable'});
    const bytes=await storage.get(key(owner,id));
    if(!row(owner,id))return reply.code(404).send({error:'Collection item unavailable'});
    reply.header('Cache-Control','private, no-store');
    return {encrypted:Buffer.from(bytes).toString(),mime:item.mime};
  });
  app.patch('/api/collection/:id',async(req,reply)=>{
    const id=idSchema.parse((req.params as any).id),owner=req.user.id,meta=metadata.parse(req.body);
    return lock(owner,async()=>{if(!row(owner,id))return reply.code(404).send({error:'Collection item unavailable'});store.db.prepare('UPDATE collection_items SET meta=? WHERE user_id=? AND id=?').run(store.vault.text(owner,'collection-meta:'+id,JSON.stringify(meta)),owner,id);return record(row(owner,id));});
  });
  app.delete('/api/collection/:id',async req=>{
    const id=idSchema.parse((req.params as any).id),owner=req.user.id;
    return lock(owner,async()=>{await storage.delete(key(owner,id));store.db.prepare('DELETE FROM collection_items WHERE user_id=? AND id=?').run(owner,id);return {ok:true};});
  });
}
