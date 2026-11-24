import {z} from 'zod';
import MiniSearch from 'minisearch';
import type {FastifyInstance} from 'fastify';
import type {Store} from './store.ts';
import {remoteCollectionStorage,type CollectionStorage} from './collection.ts';
import {createHash} from 'node:crypto';
export const catalogPrefix=createHash('sha256').update('bridge-reusable-gif-catalog-v1').digest('hex');
export const catalogManifest='00000000-0000-4000-a000-000000000001';
const safeLink=z.string().url().refine(v=>/^https?:\/\//.test(v));
const itemSchema=z.object({id:z.uuid(),title:z.string().max(160),tags:z.array(z.string().max(60)).max(50),caption:z.string().max(2000),ocr:z.string().max(2000),artist:z.string().max(500),license:z.string().max(80),licenseUrl:z.union([safeLink,z.literal('')]),source:safeLink,sha256:z.string().regex(/^[a-f0-9]{64}$/),size:z.number().int().positive().max(10*1024*1024),width:z.number().positive(),height:z.number().positive(),frames:z.number().int().min(2)});
export type CatalogItem=z.infer<typeof itemSchema>;
export function createCatalog(storage:CollectionStorage){
 let snapshot:{items:CatalogItem[];byId:Map<string,CatalogItem>;index:MiniSearch<CatalogItem>}|undefined,expires=0,pending:Promise<void>|undefined;
 async function load(){if(snapshot&&Date.now()<expires)return;if(!pending)pending=(async()=>{const bytes=await storage.get(catalogPrefix+'/'+catalogManifest);if(bytes.byteLength>20*1024*1024)throw Error('Catalog index too large');const items=z.array(itemSchema).max(10000).parse(JSON.parse(Buffer.from(bytes).toString()));if(new Set(items.map(i=>i.id)).size!==items.length)throw Error('Duplicate catalog IDs');const index=new MiniSearch<CatalogItem>({fields:['title','tags','caption','ocr'],extractField:(d,f)=>f==='tags'?d.tags.join(' '):d[f as keyof CatalogItem],searchOptions:{boost:{title:3,tags:2,ocr:2},prefix:true,fuzzy:.15,combineWith:'AND'}});index.addAll(items);snapshot={items,byId:new Map(items.map(i=>[i.id,i])),index};expires=Date.now()+60000;})().finally(()=>{pending=undefined;});await pending;}
 return {async search(query:string,offset=0){await load();const rows=query.trim()?snapshot!.index.search(query).map(r=>snapshot!.byId.get(r.id)!):snapshot!.items;return {items:rows.slice(offset,offset+48),total:rows.length,catalogTotal:snapshot!.items.length,next:offset+48<rows.length?offset+48:null};},async item(id:string){await load();return snapshot!.byId.get(id);}};
}
export function catalogRoutes(app:FastifyInstance,store:Store,storage=remoteCollectionStorage()){
 const catalog=createCatalog(storage);
 app.get('/api/catalog',async req=>{const q=z.object({q:z.string().max(160).default(''),offset:z.coerce.number().int().min(0).max(10000).default(0)}).parse(req.query);const result=await catalog.search(q.q,q.offset);return {...result,items:result.items.map(i=>({...i,mime:'image/gif',url:'/api/catalog/'+i.id+'/media',thumbnail:'/api/catalog/'+i.id+'/thumbnail'}))};});
 for(const rendition of ['media','thumbnail'] as const)app.get('/api/catalog/:id/'+rendition,async(req,reply)=>{const id=z.uuid().parse((req.params as any).id),item=await catalog.item(id);if(!item)return reply.code(404).send({error:'GIF unavailable'});const key=rendition==='media'?id:thumbnailId(id);const bytes=await storage.get(catalogPrefix+'/'+key);if(!store.session(req.headers.authorization?.slice(7)??req.cookies.session??''))return reply.code(401).send({error:'Session expired'});if(rendition==='media'&&createHash('sha256').update(bytes).digest('hex')!==item.sha256)throw Error('Catalog content verification failed');return {encrypted:store.vault.bytes(req.user.id,'catalog:'+id+(rendition==='thumbnail'?':thumbnail':''),bytes).toString(),mime:rendition==='media'?'image/gif':'image/webp'};});
}
export function thumbnailId(id:string){const h=createHash('sha256').update('thumbnail:'+id).digest('hex');return h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-a'+h.slice(17,20)+'-'+h.slice(20,32);}
