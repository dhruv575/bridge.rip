import {useEffect,useRef,useState} from "react";
import {recoverRead,isTransientReadError} from "../shared/readRecovery";

/** Retain only within an authorized surface. Old query results are explicitly stale. */
export function useRetainedRead<T>(scope:string,key:string,read:()=>Promise<T>,revision=0) {
 const fetcher=useRef(read);fetcher.current=read;
 const seenRevision=useRef(revision);
 const [refresh,setRefresh]=useState(0);
 const [result,setResult]=useState<{scope:string;key:string;data:T}|null>(null);
 const [state,setState]=useState({scope:"",key:"",pending:true,error:""});
 useEffect(()=>{
   let alive=true;
   const load=fetcher.current;
   setResult(previous=>previous?.scope===scope?previous:null);
   setState({scope,key,pending:true,error:""});
   const timer=setTimeout(()=>{
     void recoverRead(load,()=>alive).then(data=>{
       if(alive){setResult({scope,key,data});setState({scope,key,pending:false,error:""});}
     }).catch(error=>{
       if(!alive)return;
       if(!isTransientReadError(error))setResult(null);
       setState({scope,key,pending:false,error:(error as Error).message});
     });
   },150);
   return()=>{alive=false;clearTimeout(timer);};
 },[scope,key,refresh]);
 // Indexing can publish many progress events. Finish the current read before refreshing.
 useEffect(()=>{
   if(!state.pending&&seenRevision.current!==revision){seenRevision.current=revision;setRefresh(n=>n+1);}
 },[revision,state.pending]);
 const same=state.scope===scope&&state.key===key;
 return {data:result?.scope===scope?result.data:null,
   stale:result?.scope===scope&&result.key!==key,
   pending:!same||state.pending,error:same?state.error:""};
}
