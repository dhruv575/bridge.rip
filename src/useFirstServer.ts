import {useEffect, useRef, useState} from "react";
import type {Group} from "../shared/types";
import type {ServerInput} from "../shared/useServers";

export const demoChats: Group[] = ["Weekend plans", "The dinner club", "Design friends", "Family", "Book club"].map((name,i)=>({id:`demo-${i}`,name,kind:"group"}));
export type FirstServerSource = {load:()=>Promise<Group[]>;save:(value:ServerInput)=>Promise<unknown>;requestId:()=>string};
// A preview has no source: it cannot reach either read or mutation APIs.
export function useFirstServer(source?:FirstServerSource) {
  const sourceRef=useRef(source);sourceRef.current=source;
  const [step,setStep]=useState(source?2:0),[name,setName]=useState(""),[query,setQuery]=useState("");
  const [icon,setIcon]=useState<string|null>(null);
  const [selected,setSelected]=useState<string[]>([]),[rows,setRows]=useState<Group[]>(source?[]:demoChats);
  const [loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[saveError,setSaveError]=useState("");
  const [revision,retry]=useState(0),[done,setDone]=useState(false);
  const alive=useRef(true),running=useRef(false),id=useRef<string|undefined>(undefined);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  useEffect(()=>{
    if(step!==3 || done || !sourceRef.current)return;
    let active=true,reading=false;
    const load=async()=>{
      if(reading || running.current)return;reading=true;setLoading(true);
      try{const values=await sourceRef.current!.load();if(active){setRows(values.filter(g=>g.kind!=="direct"));setError("");}}
      catch(e){if(active)setError((e as Error).message);}
      finally{reading=false;if(active)setLoading(false);}
    };
    void load();const timer=setInterval(()=>void load(),8000);
    return()=>{active=false;clearInterval(timer);};
  },[step,revision,done]);
  async function create(){
    if(running.current || !name.trim() || !selected.length)return;
    running.current=true;setBusy(true);setSaveError("");
    try{
      if(sourceRef.current){id.current??=sourceRef.current.requestId();await sourceRef.current.save({requestId:id.current,name:name.trim(),icon,channels:selected});}
      if(alive.current)setDone(true);
    }catch(e){if(alive.current)setSaveError((e as Error).message);}
    finally{running.current=false;if(alive.current)setBusy(false);}
  }
  return {step,setStep,name,setName,icon,setIcon,query,setQuery,selected,rows,loading,busy,error:saveError||error,done,create,
    retry:()=>retry(n=>n+1),toggle:(id:string)=>setSelected(ids=>ids.includes(id)?ids.filter(x=>x!==id):[...ids,id]),
    visible:rows.filter(g=>g.name.toLowerCase().includes(query.toLowerCase())),preview:!source};
}
