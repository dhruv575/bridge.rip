import {searchScopeKey,searchScopeParams} from "../src/searchScope";
import { useEffect, useRef, useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { Body } from "../vendor/cosign-ui/src/native";
import { colors } from "../vendor/cosign-ui/src/native/tokens";
import { EmptyState, Icon, LoadingRows } from "./Ui";
import type { Message } from "../src/api";
import {subscribeSearch} from "../src/searchHistory";

export function InlineSearch({ query, group, groups, request, onSelect }: {
  query: string; group?: string; groups?:string[];
  request: (path:string)=>Promise<any>;
  onSelect: (message:Message)=>void;
}) {
 const scope=searchScopeKey(group,groups);
  const fetcher=useRef(request);fetcher.current=request;
  const [data,setData]=useState<{messages:(Message & {groupName?:string})[];total:number;hasMore:boolean;indexing?:boolean;indexed?:number}|null>(null);
  const [progress,setProgress]=useState(0);
  useEffect(()=>{if(query.trim())return subscribeSearch(scope,()=>setProgress(n=>n+1));},[scope,!!query.trim()]);
  const [error,setError]=useState(""),[offset,setOffset]=useState(0),[retry,setRetry]=useState(0);
  useEffect(()=>{setOffset(0);setData(null);},[query,scope]);
  useEffect(()=>{
    let alive=true;setError("");
    if(!query.trim())return;
    const timer=setTimeout(()=>{void fetcher.current("/search?q="+encodeURIComponent(query)+(scope?"&"+searchScopeParams(scope):"")+"&offset="+offset)
      .then(result=>{if(alive)setData(result);}).catch(e=>{if(alive)setError(e.message);});},150);
    return()=>{alive=false;clearTimeout(timer);};
  },[query,scope,offset,retry,progress]);
  if(!query.trim())return null;
  return <View style={{position:"absolute",inset:0,backgroundColor:colors.background,zIndex:2}}>
    {error?<EmptyState title="Search unavailable" detail={error} onRetry={()=>setRetry(n=>n+1)}/>:!data?<LoadingRows count={5}/>:<FlatList
      keyboardShouldPersistTaps="handled" data={data.messages} keyExtractor={m=>m.id}
      ListHeaderComponent={<Body style={{padding:16,color:colors.muted,fontSize:12}}>{data.total} results{data.indexing?` · Searching older messages (${data.indexed?.toLocaleString()})`:""}</Body>}
      ListEmptyComponent={<EmptyState title={data.indexing?"Searching older messages…":"No matching messages"}/>}
      renderItem={({item})=><Pressable accessibilityRole="button" onPress={()=>onSelect(item)} style={({pressed})=>({padding:16,borderBottomWidth:1,borderColor:colors.line,backgroundColor:pressed?colors.surface:"transparent",gap:5})}>
        <View style={{flexDirection:"row",gap:8,alignItems:"center"}}><Icon name="chat" size={16} color={colors.muted}/><Body numberOfLines={1} style={{flex:1,fontSize:13,fontFamily:"GeistSemibold"}}>{item.groupName || item.senderName || "Conversation"}</Body><Body style={{fontSize:11,color:colors.muted}}>{new Date(item.timestamp).toLocaleDateString()}</Body></View>
        <Body numberOfLines={3} style={{fontSize:15,lineHeight:21}}>{item.body || "Attachment"}</Body>
      </Pressable>}
      ListFooterComponent={offset>0||data.hasMore?<View style={{flexDirection:"row",justifyContent:"space-between",padding:16}}>{offset>0?<Pressable accessibilityRole="button" onPress={()=>setOffset(n=>Math.max(0,n-50))}><Body>Previous</Body></Pressable>:<View/>}{data.hasMore&&<Pressable accessibilityRole="button" onPress={()=>setOffset(n=>n+50)}><Body>Next</Body></Pressable>}</View>:undefined}
    />}
  </View>;
}
