import {searchScopeKey,searchScopeParams} from "../shared/searchScope";
import {useEffect,useState} from "react";
import {HighlightedEmojiText} from "./Emoji";
import {api,type Message} from "./api";
import {Icon} from "./Icons";
import {LoadingRows} from "./LoadingRows";
import {subscribeSearch} from "../shared/searchHistory";
export function InlineSearch({query,group,groups,onSelect}:{query:string;group?:string;groups?:string[];onSelect:(id:string)=>void}){
 const scope=searchScopeKey(group,groups);
 const [data,setData]=useState<{messages:(Message&{groupName?:string})[];total:number;hasMore:boolean;indexing?:boolean;indexed?:number}|null>(null),[error,setError]=useState(""),[offset,setOffset]=useState(0),[retry,setRetry]=useState(0);
 const [progress,setProgress]=useState(0);
 useEffect(()=>{if(query.trim())return subscribeSearch(scope,()=>setProgress(n=>n+1));},[scope,!!query.trim()]);
 useEffect(()=>{setOffset(0);setData(null);},[query,scope]);
 useEffect(()=>{let alive=true;setError("");if(!query.trim())return;const timer=setTimeout(()=>{void api<any>("/search?q="+encodeURIComponent(query)+(scope?"&"+searchScopeParams(scope):"")+"&offset="+offset).then(d=>{if(alive)setData(d);}).catch(e=>{if(alive)setError(e.message);});},150);return()=>{alive=false;clearTimeout(timer);};},[query,scope,offset,retry,progress]);
 if(!query.trim())return null;
 return <section className="inline-search-results" aria-label="Search results" aria-live="polite">
  {error?<div role="alert">{error}<button onClick={()=>setRetry(n=>n+1)}>Try again</button></div>:!data?<LoadingRows/>:<><p className="inline-result-count">{data.total} results{data.indexing?` \u00b7 Searching older messages (${data.indexed?.toLocaleString()})`:""}</p>{!data.messages.length&&<p>{data.indexing?"Searching older messages...":"No matching messages"}</p>}{data.messages.map(m=><button key={m.id} className="inline-result" onClick={()=>onSelect(m.id)}><span className="inline-result-meta"><Icon name="chat"/><strong>{m.groupName || m.senderName || "Conversation"}</strong><time>{new Date(m.timestamp).toLocaleDateString()}</time></span><span className="inline-result-body"><HighlightedEmojiText query={query}>{m.body || "Attachment"}</HighlightedEmojiText></span></button>)}{(offset>0||data.hasMore)&&<div className="inline-result-pages">{offset>0&&<button onClick={()=>setOffset(n=>Math.max(0,n-50))}>Previous</button>}{data.hasMore&&<button onClick={()=>setOffset(n=>n+50)}>Next</button>}</div>}</>}</section>;
}
