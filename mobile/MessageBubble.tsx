import Animated,{useAnimatedRef} from "react-native-reanimated";
import React, {useRef,useMemo} from "react";
import { Image, Pressable, View } from "react-native";
import { Body } from "../vendor/cosign-ui/src/native";
import { colors } from "../vendor/cosign-ui/src/native/tokens";
import { avatarColor } from "../src/avatarColor";
import { SwipeMessage } from "./SwipeMessage";
import { MessageContent } from "./MessageContent";
import { MediaGallery } from "./MediaGallery";
import { NativeMessageActions } from "./MessageActions";
import { groupsWithPrevious } from "./messagePresentation";
import type { Message } from "../src/api";

function MessageBubbleContent({message:m,previous,direct,focused,attention,token,server,onReply,onHold,onClose,active,request,onRefresh,onError,onPerson,onQuote}: {
  message: Message;
  previous?: Message;
  next?: Message;
  direct: boolean;
  focused?: boolean;
  attention?: "mention" | "reply" | null;
  token: string;
  server: string;
  onReply: () => void;
  onHold: () => void;
  onClose: () => void;
  active: boolean;
  request: (path: string, data?: unknown, method?: string) => Promise<any>;
  onRefresh: () => Promise<void>;
  onError: (s: string) => void;
  onPerson: (id: string) => void;
  onQuote: (id: string) => void;
}) {
  const avatarRef=useAnimatedRef<View>();
  const bubbleAnchor=useRef<React.ComponentRef<typeof View>>(null);
  const sameDay=previous && new Date(previous.timestamp).toDateString()===new Date(m.timestamp).toDateString();
  const grouped=groupsWithPrevious(m,previous);
  const name=m.outgoing ? "You" : m.senderName || "Signal member";
  const palette=["#e7b28d","#c2afe8","#91bfdc","#8bcbb7","#e0a5c0"];
  const nameColor=m.outgoing||direct ? colors.foreground : palette[Array.from(m.sender).reduce((n,c)=>n+c.charCodeAt(0),0)%palette.length];
  const time=new Date(m.timestamp).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});
  return <View>
    {!sameDay && <View style={{flexDirection:"row",alignItems:"center",gap:12,marginTop:22,marginBottom:14,paddingHorizontal:14}}>
      <View style={{height:1,backgroundColor:colors.line,flex:1}}/><Body style={{fontSize:11,color:colors.muted}}>{new Date(m.timestamp).toLocaleDateString([],{month:"short",day:"numeric"})}</Body><View style={{height:1,backgroundColor:colors.line,flex:1}}/>
    </View>}
    <View testID={`message-row-${m.id}`} style={{marginTop:grouped?0:14,backgroundColor:attention?"#f0b23218":focused?colors.accentSubtle:"transparent",borderLeftWidth:3,borderLeftColor:attention?"#e9b447":"transparent",paddingTop:3,paddingBottom:3,paddingRight:12}}>
      <View testID={`message-bubble-${m.id}`} ref={bubbleAnchor} collapsable={false}>
        <SwipeMessage reserveAvatarColumn avatarRef={avatarRef} onReply={onReply} onHold={onHold} style={{width:"100%",paddingLeft:53,paddingVertical:1}}>
          {m.quote && <Pressable accessibilityRole="button" accessibilityLabel={`Reply to ${m.quote.name}: ${m.quote.body}`} disabled={!m.quote.id} onPress={()=>m.quote?.id&&onQuote(m.quote.id)} style={{flexDirection:"row",alignItems:"center",gap:6,marginBottom:6,minHeight:20}}>
            <View style={{position:"absolute",left:-32,top:10,width:25,height:15,borderLeftWidth:2,borderTopWidth:2,borderTopLeftRadius:7,borderColor:attention?"#b58b3d":"#50515a"}}/>
            <Body numberOfLines={1} style={{fontSize:12,lineHeight:18,color:attention?"#e9c779":colors.mutedStrong,flexShrink:1}}><Body style={{fontFamily:"GeistSemibold",fontSize:12,color:attention?"#e9c779":colors.mutedStrong}}>{m.quote.name}  </Body>{m.quote.body||"Attachment"}</Body>
          </Pressable>}
          {!grouped && <View style={{flexDirection:"row",alignItems:"baseline",gap:8,marginBottom:3,flexWrap:"wrap"}}>
            <Animated.View collapsable={false} ref={avatarRef} testID={`message-avatar-${m.id}`} style={{position:"absolute",left:-44,top:0,width:34,height:34,borderRadius:17,overflow:"hidden",backgroundColor:avatarColor(m.sender),alignItems:"center",justifyContent:"center"}}><Pressable accessibilityRole="button" accessibilityLabel={m.outgoing?"Your message":`View ${name}`} disabled={!!m.outgoing} onPress={()=>onPerson(m.sender)} style={{width:34,height:34,alignItems:"center",justifyContent:"center"}}>
              {m.senderAvatar?<Image source={{uri:server+m.senderAvatar,headers:{Authorization:"Bearer "+token}}} style={{width:34,height:34}}/>:<Body style={{fontSize:14,fontFamily:"GeistMedium",color:"white"}}>{name.slice(0,1)}</Body>}
            </Pressable></Animated.View>
            <Body style={{fontSize:15,lineHeight:21,fontFamily:"GeistSemibold",color:nameColor,flexShrink:1}}>{name}</Body>
            <Body style={{fontSize:11,lineHeight:17,color:colors.muted}}>{time}</Body>
          </View>}
          <View accessibilityLabel={attention=== "mention"?"Mentions you":attention==="reply"?"Replies to you":undefined}>
            {!!m.photos?.length && <MediaGallery photos={m.photos} token={token} server={server} context={{sender:name,timestamp:m.timestamp,caption:m.body}}/>}
            <MessageContent message={m} token={token} server={server} onError={onError} onPerson={onPerson}/>
          </View>
        </SwipeMessage>
      </View>
      <View testID={`reaction-badges-${m.id}`} style={{marginLeft:53,marginTop:m.reactions?.length?5:0}}>
        <NativeMessageActions message={m} bubbleAnchor={bubbleAnchor} active={active} onClose={onClose} request={request} onReply={onReply} onRefresh={onRefresh}/>
      </View>
    </View>
  </View>;
}

const MemoBubble=React.memo(MessageBubbleContent);
export function MessageBubble(props:Parameters<typeof MessageBubbleContent>[0]) {
 const latest=useRef(props);latest.current=props;
 const handlers=useMemo(()=>({
  onReply:()=>latest.current.onReply(),onHold:()=>latest.current.onHold(),onClose:()=>latest.current.onClose(),
  request:(...args:Parameters<typeof props.request>)=>latest.current.request(...args),
  onRefresh:()=>latest.current.onRefresh(),onError:(...args:Parameters<typeof props.onError>)=>latest.current.onError(...args),
  onPerson:(...args:Parameters<typeof props.onPerson>)=>latest.current.onPerson(...args),
  onQuote:(...args:Parameters<typeof props.onQuote>)=>latest.current.onQuote(...args),
 }),[]);
 return <MemoBubble {...props} {...handlers}/>;
}
