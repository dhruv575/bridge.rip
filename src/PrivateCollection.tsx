import {CatalogGallery} from "./CatalogGallery";
import {useEffect,useRef,useState} from 'react';
import {api,decodeResponse} from './api';
import {decodeVaultResponse,privateBlob} from './webVault';
import {fetchWithDeadline} from '../shared/request';
import {PrivateImage} from './PrivateMedia';
import {Icon} from './Icons';
import './private-collection.css';
export type CollectionItem={id:string;title:string;tags:string[];mime:string;size:number;url:string;created:number};
export function PrivateCollection({onClose,onPick}:{onClose:()=>void;onPick:(file:File,credit?:string)=>Promise<void>}) {
  const [browse,setBrowse]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null),alive=useRef(true);
  const [items,setItems]=useState<CollectionItem[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState(false),[query,setQuery]=useState('');
  const [file,setFile]=useState<File|null>(null),[id,setId]=useState(''),[title,setTitle]=useState(''),[tags,setTags]=useState('');
  const [editing,setEditing]=useState<CollectionItem|null>(null),[revision,setRevision]=useState(0);
  useEffect(()=>{alive.current=true;dialog.current?.showModal();return()=>{alive.current=false;};},[]);
  useEffect(()=>{let active=true;setLoading(true);api<CollectionItem[]>('/collection').then(v=>{if(active)setItems(v);}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[revision]);
  const matched=items.filter(i=>(i.title+' '+i.tags.join(' ')).toLocaleLowerCase().includes(query.toLocaleLowerCase().trim()));
  async function act(work:()=>Promise<void>){if(busy)return;setBusy(true);setError('');try{await work();}catch(e){if(alive.current)setError((e as Error).message);}finally{if(alive.current)setBusy(false);}}
  function reset(){setFile(null);setEditing(null);setTitle('');setTags('');setId('');}
  async function save(){
    const meta={title:title.trim(),tags:tags.split(',').map(t=>t.trim()).filter(Boolean)};
    const item=editing?await api<CollectionItem>('/collection/'+editing.id,meta,'PATCH'):decodeVaultResponse(await decodeResponse(await fetchWithDeadline('/api/collection/'+id,{method:'PUT',headers:{'Content-Type':'application/octet-stream','X-Collection-Meta':encodeURIComponent(JSON.stringify(meta))},body:file},30000)));
    if(!alive.current)return;setItems(rows=>[item,...rows.filter(r=>r.id!==item.id)]);reset();
  }
  return <dialog ref={dialog} className="private-collection" aria-labelledby="collection-title" onCancel={e=>{e.preventDefault();if(!busy)onClose();}}>
    <header><div><h2 id="collection-title">Your collection</h2><p>Private to your Bridge account</p></div><button aria-label="Close collection" disabled={busy} onClick={onClose}><Icon name="close"/></button></header>
    <nav className="collection-tabs"><button aria-pressed={!browse} onClick={()=>setBrowse(false)}>Your collection</button><button aria-pressed={browse} onClick={()=>setBrowse(true)}>Browse GIFs</button></nav>
    {browse?<CatalogGallery onPick={onPick} onClose={onClose}/>:<>
    {error&&<div role="alert" className="collection-error">{error}<button onClick={()=>setRevision(v=>v+1)}>Reload</button></div>}
    {file||editing?<form onSubmit={e=>{e.preventDefault();void act(save);}}>
      <label>Title<input autoFocus value={title} maxLength={80} required onChange={e=>setTitle(e.target.value)}/></label>
      <label>Tags<input placeholder="celebration, inside joke, weekend" value={tags} onChange={e=>setTags(e.target.value)}/></label>
      <p>Separate tags with commas. GIFs and images up to 10 MB.</p>
      <footer><button type="button" disabled={busy} onClick={reset}>Cancel</button><button disabled={busy||!title.trim()}>{busy?'Saving…':'Save to collection'}</button></footer>
    </form>:<>
      <div className="collection-tools"><label><Icon name="search"/><input aria-label="Search collection" placeholder="Search your GIFs and images" value={query} onChange={e=>setQuery(e.target.value)}/></label><label className="collection-upload"><Icon name="plus"/>Add<input aria-label="Add GIF or image" type="file" accept="image/gif,image/png,image/jpeg,image/webp" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(!f)return;if(f.size>10*1024*1024){setError('Choose an image under 10 MB');return;}setFile(f);setId(crypto.randomUUID());setTitle(f.name.replace(/\.[^.]+$/,''));setTags('');}}/></label></div>
      {loading?<p role="status">Loading your collection…</p>:!matched.length?<div className="collection-empty"><Icon name="image"/><h3>{items.length?'No matches':'Make it yours'}</h3><p>{items.length?'Try a title or tag.':'Add your favorite GIFs, reaction images and inside jokes.'}</p></div>:<div className="collection-grid">{matched.map(item=><article key={item.id}>
        <button className="collection-image" disabled={busy} aria-label={'Attach '+item.title} onClick={()=>void act(async()=>{const blob=await privateBlob(item.url);if(!alive.current)return;await onPick(new File([blob],item.title+'.'+(item.mime.split('/')[1]||'gif'),{type:item.mime}));if(alive.current)onClose();})}><PrivateImage src={item.url} alt={item.title}/></button>
        <div className="collection-caption"><span>{item.title}</span><button aria-label={'Edit '+item.title} disabled={busy} onClick={()=>{setEditing(item);setTitle(item.title);setTags(item.tags.join(', '));}}><Icon name="more"/></button><button aria-label={'Delete '+item.title} disabled={busy} onClick={()=>{if(confirm('Remove this item from your collection? Sent messages stay unchanged.'))void act(async()=>{await api('/collection/'+item.id,undefined,'DELETE');if(alive.current)setItems(rows=>rows.filter(i=>i.id!==item.id));});}}><Icon name="close"/></button></div>
      </article>)}</div>}
      <p className="collection-note">Select an item to attach it. You review it before sending.</p>
    </>}
    </>}
  </dialog>;
}
