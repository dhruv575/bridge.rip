import {useEffect,useRef,useState,type ComponentProps} from "react";
import {Icon} from "./Icons";
export function IconMenu({label,items}:{label:string;items:{label:string;icon:ComponentProps<typeof Icon>["name"];onClick:()=>void}[]}){
 const [open,setOpen]=useState(false);const root=useRef<HTMLDivElement>(null),button=useRef<HTMLButtonElement>(null);
 useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false);};const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){setOpen(false);button.current?.focus();}};document.addEventListener("pointerdown",outside);document.addEventListener("keydown",key);return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",key);};},[open]);
 return <div ref={root} className="icon-menu"><button ref={button} className="icon-control" aria-label={label} aria-expanded={open} onClick={()=>setOpen(v=>!v)}><Icon name="more"/></button>{open&&<div className="icon-menu-panel" aria-label={label}>{items.map(item=><button key={item.label} onClick={()=>{setOpen(false);item.onClick();}}><Icon name={item.icon}/><span>{item.label}</span></button>)}</div>}</div>;
}
