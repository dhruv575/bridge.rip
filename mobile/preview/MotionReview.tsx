import {useRef,useState} from "react";
import {View,TextInput} from "react-native";
import {Body,Button} from "../../vendor/cosign-ui/src/native";
import {colors} from "../../vendor/cosign-ui/src/native/tokens";
import {BridgeReveal} from "../BridgeSplash";
import {InlineSearch} from "../InlineSearch";
import {MotionStage} from "../Motion";
import {GlassMenu,MenuItem} from "../GlassMenu";
import {ActionButton} from "../Ui";
import {ConversationMotion,type ConversationOrigin} from "../ConversationMotion";
import {InboxLanding} from "../InboxLanding";
import type {Group} from "../../src/api";
const groups:Group[]=[{id:"one",name:"Weekend people",kind:"group",preview:"See you Saturday",updated:1},{id:"two",name:"Design studio",kind:"group",preview:"New ideas",updated:2}];
export function MotionReview(){
 const [query,setQuery]=useState("first"),[account,setAccount]=useState("A"),[replay,setReplay]=useState(0),[selected,setSelected]=useState<Group|null>(null),[origin,setOrigin]=useState<ConversationOrigin|null>(null),[menu,setMenu]=useState(false),[scope,setScope]=useState(0);
 const anchor=useRef<React.ComponentRef<typeof View>>(null);
 const request=async(path:string)=>{
   const term=new URL("https://fixture.invalid"+path).searchParams.get("q")??"";
   await new Promise(resolve=>setTimeout(resolve,term==="slow"?1800:500));
   if(term==="fail")throw Error("Fixture offline");
   if(term==="denied")throw Object.assign(Error("Access removed"),{status:403});
   return {messages:term==="empty"?[]:[{id:account+term,groupName:account+" results",sender:"peer",body:term+" message",timestamp:1,outgoing:0,expires:null}],total:term==="empty"?0:1,hasMore:false};
 };
 return <View style={{flex:1}}>
   <View style={{padding:12,flexDirection:"row",gap:8,flexWrap:"wrap"}}><Button small title="Replay splash" onPress={()=>setReplay(n=>n+1)}/><Button small title="Switch account" onPress={()=>setAccount(x=>x==="A"?"B":"A")}/><Button small title="Switch workspace" onPress={()=>setScope(n=>n+1)}/><View ref={anchor} collapsable={false}><ActionButton label="Open menu" icon="more" onPress={()=>setMenu(true)}/></View></View>
   <MotionStage style={{height:220}} identity={scope} direction={scope%2?1:-1} distance={48}>
    {selected?<View style={{padding:16,flex:1}}><ConversationMotion identity={selected.id} origin={origin}><Body style={{fontSize:20}}>{selected.name}</Body></ConversationMotion><Button title="Back to conversations" onPress={()=>setSelected(null)}/></View>:<InboxLanding groups={groups} name={scope%2?"Studio":"Friends"} onBrowse={()=>{}} onSelect={(g,rect)=>{setOrigin(rect??null);setSelected(g);}}/>}
   </MotionStage>
   <TextInput accessibilityLabel="Review query" value={query} onChangeText={setQuery} style={{padding:16,color:colors.foreground,borderWidth:1,borderColor:colors.line}}/>
   <View style={{flex:1}}><InlineSearch sessionKey={account} group="fixture" query={query} request={request} onSelect={()=>{}}/></View>
   <GlassMenu visible={menu} onClose={()=>setMenu(false)} label="Review menu" anchor={anchor}><MenuItem label="Close menu" icon="close" onPress={()=>setMenu(false)}/></GlassMenu>
   <BridgeReveal key={replay} ready/>
 </View>;
}
