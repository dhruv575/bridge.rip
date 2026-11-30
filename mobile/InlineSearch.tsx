import {useRetainedRead} from "./useRetainedRead";
import {searchScopeKey,searchScopeParams} from "../shared/searchScope";
import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, View } from "react-native";
import { Body } from "../packages/ui/src/native";
import { colors } from "../packages/ui/src/native/tokens";
import { EmptyState, Icon, LoadingRows } from "./Ui";
import type { Message } from "../shared/types";
import {subscribeSearch} from "../shared/searchHistory";

export function InlineSearch({ query, group, groups, request, onSelect, sessionKey = "" }: {
  query: string; group?: string; groups?:string[]; sessionKey?:string;
  request: (path:string)=>Promise<any>;
  onSelect: (message:Message)=>void;
}) {
 const scope=searchScopeKey(group,groups);
  const [progress,setProgress]=useState(0),[retry,setRetry]=useState(0);
  const [page,setPage]=useState({query,scope,offset:0});
  const offset=page.query===query&&page.scope===scope?page.offset:0;
  const setOffset=(update:(n:number)=>number)=>setPage({query,scope,offset:update(offset)});
  useEffect(()=>{if(query.trim())return subscribeSearch(scope,()=>setProgress(n=>n+1));},[scope,!!query.trim()]);
  const {data,stale,pending,error}=useRetainedRead<{messages:(Message & {groupName?:string})[];total:number;hasMore:boolean;indexing?:boolean;indexed?:number}>(
    sessionKey+":"+scope,query+":"+offset,
    ()=>query.trim()?request("/search?q="+encodeURIComponent(query)+(scope?"&"+searchScopeParams(scope):"")+"&offset="+offset):Promise.resolve({messages:[],total:0,hasMore:false}),retry+progress);
  if(!query.trim())return null;
  return <View style={{position:"absolute",inset:0,backgroundColor:colors.background,zIndex:2}}>
    {(pending||error&&!!data?.messages.length)&&<View accessibilityLiveRegion="polite" style={{padding:12,flexDirection:"row",alignItems:"center",gap:8}}>{pending&&<ActivityIndicator size="small" color={colors.muted}/>}<Body style={{flex:1,fontSize:12,color:colors.muted}}>{pending?(stale?"Updating results...":"Searching..."):"Could not refresh. Previous results are kept."}</Body>{!!error&&<Pressable accessibilityRole="button" onPress={()=>setRetry(n=>n+1)}><Body>Retry</Body></Pressable>}</View>}
    {error&&(!data||!data.messages.length)?<EmptyState title="Search unavailable" detail={error} onRetry={()=>setRetry(n=>n+1)}/>:!data?<LoadingRows count={5}/>:<FlatList
      keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" style={{opacity:stale?.45:1}} data={data.messages} keyExtractor={m=>m.id}
      ListHeaderComponent={stale?undefined:<Body style={{padding:16,color:colors.muted,fontSize:12}}>{data.total} results{data.indexing?` · Searching older messages (${data.indexed?.toLocaleString()})`:""}</Body>}
      ListEmptyComponent={pending?<LoadingRows count={3}/>:<EmptyState title={data.indexing?"Searching older messages…":"No matching messages"}/>}
      renderItem={({item})=><Pressable accessibilityRole="button" disabled={stale} accessibilityState={{disabled:stale}} onPress={()=>onSelect(item)} style={({pressed})=>({padding:16,borderBottomWidth:1,borderColor:colors.line,backgroundColor:pressed?colors.surface:"transparent",gap:5})}>
        <View style={{flexDirection:"row",gap:8,alignItems:"center"}}><Icon name="chat" size={16} color={colors.muted}/><Body numberOfLines={1} style={{flex:1,fontSize:13,fontFamily:"GeistSemibold"}}>{item.groupName || item.senderName || "Conversation"}</Body><Body style={{fontSize:11,color:colors.muted}}>{new Date(item.timestamp).toLocaleDateString()}</Body></View>
        <Body numberOfLines={3} style={{fontSize:15,lineHeight:21}}>{item.body || "Attachment"}</Body>
      </Pressable>}
      ListFooterComponent={!stale&&(offset>0||data.hasMore)?<View style={{flexDirection:"row",justifyContent:"space-between",padding:16}}>{offset>0?<Pressable accessibilityRole="button" onPress={()=>setOffset(n=>Math.max(0,n-50))}><Body>Previous</Body></Pressable>:<View/>}{data.hasMore&&<Pressable accessibilityRole="button" onPress={()=>setOffset(n=>n+50)}><Body>Next</Body></Pressable>}</View>:undefined}
    />}
  </View>;
}
