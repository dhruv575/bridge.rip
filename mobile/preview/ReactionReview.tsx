import {useState} from "react";
import {View,Text,useWindowDimensions} from "react-native";
import {SafeAreaInsetsContext} from "react-native-safe-area-context";
import {MessageBubble} from "../MessageBubble";
import type {Message} from "../../shared/types";
export function ReactionReview(){
 const query=new URLSearchParams(globalThis.location?.search),{height}=useWindowDimensions();
 const [active,setActive]=useState(false),[revision,setRevision]=useState(0);
 const place=query.get("place")??"middle",fail=query.has("fail"),long=query.has("long");
 const top=place==="top"?90:place==="bottom"?height-180:height*.48;
 const people=["Arush Mehta","Joy Liu","Matt Park","Ria Shah","Logan Brown","Dhruv Gupta"];
 const message:Message={id:"review",sender:"me",senderName:"You",outgoing:query.has("incoming")?0:1,timestamp:1794871800000,expires:null,body:long?"This is a longer message with several lines. ".repeat(12):"alright lets do this wednesday?\n\nthumbs up if can make it",reactions:[{emoji:"\u{1f44d}",mine:true,count:6,people}]};
 return <SafeAreaInsetsContext.Provider value={{top:59,bottom:34,left:0,right:0}}><View style={{flex:1,backgroundColor:"#101012"}}>
  <Text style={{color:"white",position:"absolute",top:65,left:24,fontSize:18}}>Weekend plans</Text>
  <Text style={{color:"#bbb",position:"absolute",top:top-100,left:30}}>Earlier conversation stays in place</Text>
  <View style={{position:"absolute",top,left:12,right:12}}><MessageBubble message={message} direct token="" server="" active={active} onHold={()=>setActive(true)} onClose={()=>setActive(false)} onReply={()=>{}} onRefresh={async()=>{setRevision(n=>n+1);}} request={async(path,data)=>{const host=globalThis as any;host.__reactionRequests??=[];host.__reactionRequests.push({path,data});if(fail)throw Error("Could not confirm reaction. Try again.");return {};}} onError={()=>{}} onPerson={()=>{}} onQuote={()=>{}}/></View>
  <Text testID="review-refresh-count" style={{position:"absolute",bottom:12,color:"#aaa"}}>{revision}</Text>
 </View></SafeAreaInsetsContext.Provider>;
}
