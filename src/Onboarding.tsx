import {useEffect,useRef,useState} from "react";
import {GroupPicture} from "./Media";
import {useFirstServer} from "./useFirstServer";
import type {useServers} from "./useServers";
import {PairPhone} from "./PairPhone";
import "./onboarding.css";

export function Onboarding({model,onClose}:{model?:ReturnType<typeof useServers>;onClose:()=>void}){
  const f=useFirstServer(model?{load:()=>model.availableChannels(),save:value=>model.save(value),requestId:()=>crypto.randomUUID()}:undefined);
  const [phone,setPhone]=useState(false);
  const [iconError,setIconError]=useState("");
  async function chooseIcon(file?:File){
    if(!file)return;
    setIconError("");
    try{
      if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>10000000)throw Error("Choose a PNG, JPEG or WebP under 10 MB.");
      const bitmap=await createImageBitmap(file);
      try{const canvas=document.createElement("canvas");canvas.width=canvas.height=128;const size=Math.min(bitmap.width,bitmap.height);canvas.getContext("2d")!.drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,128,128);f.setIcon(canvas.toDataURL("image/png"));}
      finally{bitmap.close();}
    }catch(e){setIconError((e as Error).message);}
  }
  const close=useRef(onClose);close.current=onClose;
  useEffect(()=>{if(!f.done||f.preview)return;const timer=setTimeout(()=>close.current(),350);return()=>clearTimeout(timer);},[f.done,f.preview]);
  return <main className="onboarding"><section className="onboarding-panel">
    <header><button disabled={f.busy||f.done||f.step===(f.preview?0:2)} onClick={()=>f.setStep(f.step-1)}>← Back</button><span>{f.preview?"Preview · nothing is saved":"✓ Signal connected"}</span>{f.preview&&<button onClick={onClose}>Close</button>}</header>
    <div className="onboarding-progress" aria-label={`Setup step ${f.step+1} of 4`}>{[0,1,2,3].map(n=><i key={n} data-active={n<=f.step}/>)}</div>
    <div className="onboarding-content">
      <div className={`onboarding-icon${f.done?" complete":""}`}>{f.selected.slice(0,4).map((id,i)=><span aria-hidden="true" className={`onboarding-satellite satellite-${i}`} key={id}>{f.rows.find(g=>g.id===id)?.name[0]}</span>)}{f.icon?<img src={f.icon} alt="Server icon" style={{width:88,height:88,borderRadius:28}}/>:f.name.trim().slice(0,2).toUpperCase()||"B"}</div>
      {f.step===2&&!f.done&&<label className="onboarding-icon-picker">Choose an icon (optional)<input type="file" aria-label="Server icon" accept="image/png,image/jpeg,image/webp" onChange={e=>void chooseIcon(e.target.files?.[0])}/></label>}
      {!!iconError&&<p role="alert">{iconError}</p>}
      <h1>{f.done?f.name:f.step===0?"Your Signal conversations, together.":f.step===1?"Connect Signal":f.step===2?"Create your first server":`What belongs in ${f.name.trim()}?`}</h1>
      <p>{f.done?"Your conversations have a home.":f.step===0?"Organize your chats into spaces that feel like yours.":f.step===1?"Scan the code on your laptop with Signal. Then continue here or move setup to your iPhone.":f.step===2?"A server organizes your existing Signal chats. Start with a name.":"Choose the Signal chats you want here. You can change this later."}</p>
      {f.step===2&&!f.done&&<label>Server name<input autoFocus maxLength={80} placeholder="Friends, work, weekend plans…" value={f.name} onChange={e=>f.setName(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&f.name.trim())f.setStep(3);}}/></label>}
      {f.step===3&&!f.done&&<><input aria-label="Search Signal chats" placeholder="Search chats" value={f.query} onChange={e=>f.setQuery(e.target.value)}/>
        {f.loading&&!f.rows.length&&<p role="status">Finding your Signal chats…</p>}
        {f.visible.map(g=><label className="onboarding-chat" key={g.id}>{g.avatar?<GroupPicture src={g.avatar}/>:<span className="onboarding-avatar">{g.name[0]}</span>}<span>{g.name}</span><input type="checkbox" disabled={f.busy} checked={f.selected.includes(g.id)} onChange={()=>f.toggle(g.id)}/></label>)}
        {!f.loading&&!f.visible.length&&<p>{f.rows.length?"No chats match your search.":"No Signal groups yet. We’ll keep checking while you’re here."}</p>}
        {!f.preview&&<button disabled={f.loading} onClick={f.retry}>Refresh chats</button>}
      </>}
      {f.done&&f.rows.filter(g=>f.selected.includes(g.id)).map(g=><div className="onboarding-chat" key={g.id}>{g.name}</div>)}
      {!!f.error&&<p role="alert">{f.error}</p>}
      {!f.preview&&<><button onClick={()=>setPhone(!phone)} aria-expanded={phone}>Continue on iPhone</button>{phone&&<div><h2>Scan with Bridge</h2><PairPhone/></div>}</>}
    </div>
    <footer><button className="onboarding-primary" disabled={f.busy||(f.step===2&&!f.name.trim())||(f.step===3&&!f.done&&!f.selected.length)} onClick={()=>{if(f.done)onClose();else if(f.step<3)f.setStep(f.step+1);else void f.create();}}>{f.busy?"Creating server…":f.done?"Finish preview":f.step===0?"Connect Signal":f.step===1?"Simulate connection":f.step===2?"Choose chats":`${f.preview?"Preview server":"Create server"} · ${f.selected.length} chats`}</button></footer>
  </section></main>;
}

export function OnboardingPreview({onClose}:{onClose:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const node=dialog.current;node?.showModal();return()=>node?.close();},[]);
  return <dialog ref={dialog} className="onboarding-modal" aria-label="Onboarding preview" onCancel={onClose}><Onboarding onClose={onClose}/></dialog>;
}
