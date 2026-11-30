import {useState,useMemo} from "react";
import {Gesture,GestureDetector} from "react-native-gesture-handler";
import {DrawerGestureContext} from "react-native-drawer-layout";
import {scheduleOnRN} from "react-native-worklets";
import {ScrollView,View} from "react-native";
import {Body} from "../../vendor/cosign-ui/src/native";
import {MessageBubble} from "../MessageBubble";
import {ChatComposer} from "../ChatComposer";
import {ActionButton} from "../Ui";
import {messageAttention} from "../messagePresentation";
import type {Message} from "../../src/api";

const stamp=new Date(2026,10,24,15,41).getTime();
const rows:Message[]=[
 {id:"1",sender:"maya",senderName:"Maya Chen",body:"Anyone up for dinner after the demo?",timestamp:stamp,outgoing:0,expires:null},
 {id:"2",sender:"maya",senderName:"Maya Chen",body:"I found a place near the water. Looks great.",timestamp:stamp+1000,outgoing:0,expires:null,reactions:[{emoji:"\u2764\ufe0f",count:3,mine:true,people:["You","Alex","Sam"]}]},
 {id:"3",sender:"self",senderName:"Dhruv",body:"I'm in. Let's book for 7?",timestamp:stamp+10000,outgoing:1,expires:null},
 {id:"4",sender:"alex",senderName:"Alex Rivera",body:"7 works! I'll book a table for everyone.",timestamp:stamp+20000,outgoing:0,expires:null,quote:{id:"3",author:"self",name:"You",body:"I'm in. Let's book for 7?",timestamp:stamp+10000}},
 {id:"5",sender:"sam",senderName:"Sam Park",body:"@Dhruv can you bring the prototype?",mentions:[{start:0,length:6,recipient:"self",name:"Dhruv"}],timestamp:stamp+30000,outgoing:0,expires:null},
 {id:"6",sender:"sam",senderName:"Sam Park",body:"Would love to see what you've been working on.",timestamp:stamp+40000,outgoing:0,expires:null},
];
export function ChatReview(){
 const [opened,setOpened]=useState(false);
 const drawer=useMemo(()=>Gesture.Pan().hitSlop({left:0,width:56}).activeOffsetX([-5,5]).failOffsetY([-5,5]).onEnd((e,success)=>{if(success&&e.translationX>40)scheduleOnRN(setOpened,true);}),[]);
 const [draft,setDraft]=useState(""),[reply,setReply]=useState<Message|undefined>(),[active,setActive]=useState<string|null>(null);
 return <DrawerGestureContext.Provider value={drawer}><GestureDetector gesture={drawer}><View style={{flex:1,backgroundColor:"#101012"}}>
  {opened&&<Body testID="drawer-opened" style={{position:"absolute",right:0,top:0}}>Drawer opened</Body>}
  <View style={{height:64,flexDirection:"row",alignItems:"center",paddingHorizontal:8,gap:4,borderBottomWidth:1,borderBottomColor:"#ffffff10"}}><ActionButton label="Back" icon="back" onPress={()=>{}}/><Body style={{flex:1,fontSize:17,fontFamily:"GeistSemibold"}}>Weekend plans</Body><ActionButton label="Search" icon="search" onPress={()=>{}}/></View>
  <ScrollView contentContainerStyle={{paddingBottom:20}}>{rows.map((m,i)=><MessageBubble key={m.id} message={m} previous={rows[i-1]} next={rows[i+1]} direct={false} attention={messageAttention(m,["self"])} token="" server="" active={active===m.id} onHold={()=>setActive(m.id)} onClose={()=>setActive(null)} onReply={()=>setReply(m)} onRefresh={async()=>{}} request={async()=>({})} onError={()=>{}} onPerson={()=>{}} onQuote={()=>setReply(rows[2])}/>)}</ScrollView>
  <ChatComposer value={draft} onChange={setDraft} onSend={()=>{setDraft("");setReply(undefined);}} onAttach={()=>{}} onCollection={()=>{}} reply={reply} onCancelReply={()=>setReply(undefined)} uploads={[]} onRemove={()=>{}} busy={false} direct={false} placeholder="Message Weekend plans" loadMembers={async()=>[{id:"maya",name:"Maya Chen"},{id:"sam",name:"Sam Park"}]} onInsertMention={text=>setDraft(text)}/>
 </View></GestureDetector></DrawerGestureContext.Provider>;
}
