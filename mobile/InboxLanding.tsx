import {useRef} from "react";
import type {ConversationOrigin} from "./ConversationMotion";
import {ScrollView,View,Pressable} from "react-native";
import {Body} from "../vendor/cosign-ui/src/native";
import {colors} from "../vendor/cosign-ui/src/native/tokens";
import {conversationSuggestions} from "../src/conversationSuggestions";
import type {Group} from "../src/api";
import {ActionButton,Icon} from "./Ui";
import {BrandMark} from "./BrandMark";
export function InboxLanding({groups,name,onSelect,onBrowse}:{groups:Group[];name:string;onSelect:(g:Group,origin?:ConversationOrigin)=>void;onBrowse:()=>void}) {
 const rowRefs=useRef(new Map<string,React.ComponentRef<typeof View>>());
 const suggested=conversationSuggestions(groups),unread=groups.filter(g=>g.unread).length;
 return <View style={{flex:1}}>
  <View style={{paddingHorizontal:16,paddingVertical:8,flexDirection:"row",alignItems:"center",gap:12}}><ActionButton label="Servers and conversations" icon="back" onPress={onBrowse}/><Body numberOfLines={1} style={{fontFamily:"GeistSemibold",fontSize:17,flex:1}}>{name}</Body><BrandMark size={24}/></View>
  <ScrollView contentContainerStyle={{padding:24,paddingTop:40}}>
   <Body style={{fontSize:32,lineHeight:38,fontFamily:"GeistSemibold",marginBottom:8}}>{suggested.some(g=>g.updated)?"Pick up where you left off":"Your conversations, together"}</Body>
   <Body style={{fontSize:15,lineHeight:22,color:colors.muted,marginBottom:32}}>{unread?`${unread} conversation${unread===1?"":"s"} with unread messages`:suggested.length?"Your recent conversations, all together.":"Add channels to bring your conversations here."}</Body>
   {suggested.map(g=><Pressable key={g.id} ref={node=>{if(node)rowRefs.current.set(g.id,node);else rowRefs.current.delete(g.id);}} collapsable={false} accessibilityRole="button" accessibilityLabel={g.name} onPress={()=>{const row=rowRefs.current.get(g.id);if(row)row.measureInWindow((x,y,width,height)=>onSelect(g,{x,y:y+16,width,height}));else onSelect(g);}} style={({pressed})=>({paddingVertical:16,flexDirection:"row",alignItems:"center",gap:14,borderBottomWidth:1,borderColor:colors.line,opacity:pressed?.65:1})}>
    <View style={{width:42,height:42,borderRadius:g.kind==="direct"?21:13,backgroundColor:colors.surface,alignItems:"center",justifyContent:"center"}}><Icon name={"chat"} size={21}/></View>
    <View style={{flex:1,gap:4}}><Body numberOfLines={1} style={{fontSize:16,fontFamily:g.unread?"GeistSemibold":"GeistMedium"}}>{g.name}</Body><Body numberOfLines={1} style={{fontSize:13,color:colors.muted}}>{g.preview|| (g.kind==="direct"?"Direct message":"Channel")}</Body></View>
    {g.unread?<View style={{width:7,height:7,borderRadius:4,backgroundColor:colors.foreground}}/>:<View style={{transform:[{rotate:"-90deg"}]}}><Icon name="down" size={16} color={colors.muted}/></View>}
   </Pressable>)}
   {!suggested.length&&<Pressable accessibilityRole="button" onPress={onBrowse} style={{padding:16,borderRadius:24,backgroundColor:colors.surface,flexDirection:"row",gap:10,justifyContent:"center"}}><Icon name="plus"/><Body>Browse servers</Body></Pressable>}
  </ScrollView>
 </View>;
}
