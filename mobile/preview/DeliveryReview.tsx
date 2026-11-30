import {useState} from "react";
import {ScrollView,View} from "react-native";
import {Body,Button} from "../../vendor/cosign-ui/src/native";
import {PendingMessage} from "../PendingMessage";
import {MediaGallery} from "../MediaGallery";
import {MediaPlayer} from "../MediaPlayer";
import type {PendingSend} from "../../src/chatStore";
export function DeliveryReview(){
 const [pending,setPending]=useState<PendingSend>({id:"preview",group:"g",body:"I'll bring the prototype.",uploads:[{id:"attachment",name:"Design notes.pdf",mime:"application/pdf",size:100}],mentions:[],created:Date.now(),state:"sending"});
 return <ScrollView contentContainerStyle={{padding:16,gap:16}}>
  <Body>Delivery and media preview</Body>
  <PendingMessage pending={pending} onRetry={()=>setPending({...pending,state:"sending",error:undefined})}/>
  <Button title="Simulate interrupted send" onPress={()=>setPending({...pending,state:"unconfirmed",error:"Connection lost. Retry uses the same message ID."})}/>
  <View><MediaGallery server={globalThis.location?.origin??""} token="fixture" photos={[{id:"photo",url:"/preview-compat.svg",thumbnailUrl:"/preview-small.svg",originalUrl:"/preview-original.svg",width:640,height:480}]}/></View>
  <MediaPlayer file={{id:"video",name:"Video.mp4",mime:"video/mp4",size:20000000,url:"/api/files/preview-video"}} server={globalThis.location?.origin??""} token="fixture"/>
 </ScrollView>;
}
