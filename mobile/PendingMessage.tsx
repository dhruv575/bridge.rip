import {View} from "react-native";
import {Body,Button} from "../vendor/cosign-ui/src/native";
import {colors} from "../vendor/cosign-ui/src/native/tokens";
import type {PendingSend} from "../src/chatStore";
export function PendingMessage({pending:p,onRetry}:{pending:PendingSend;onRetry:()=>void}){
 return <View testID={"pending-"+p.id} style={{paddingVertical:12,paddingLeft:56,paddingRight:12,gap:5}}>
  {!!p.reply&&<Body numberOfLines={1} style={{color:colors.muted,fontSize:12}}>Reply to {p.reply.senderName||"Signal member"}: {p.reply.body}</Body>}
  {!!p.body&&<Body style={{fontSize:16,lineHeight:22}}>{p.body}</Body>}
  {p.uploads.map(f=><Body key={f.id} style={{color:colors.muted,fontSize:12}}>{f.name}</Body>)}
  <Body accessibilityLiveRegion="polite" style={{fontSize:12,color:colors.muted}}>{p.state==="sending"?"Sending…":p.state==="unconfirmed"?"Delivery not confirmed":"Couldn’t send"}</Body>
  {p.state!=="sending"&&<><Body style={{fontSize:12,color:colors.muted}}>{p.error||"The app closed before delivery was confirmed."}</Body><Button quiet title="Retry safely" onPress={onRetry}/></>}
 </View>;
}
