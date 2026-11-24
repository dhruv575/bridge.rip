import React, {useRef,useMemo} from "react";
import { Image, Pressable, View } from "react-native";
import { Body } from "../vendor/cosign-ui/src/native";
import { colors } from "../vendor/cosign-ui/src/native/tokens";
import { avatarColor } from "../src/avatarColor";
import { SwipeMessage } from "./SwipeMessage";
import { MessageContent } from "./MessageContent";
import { MediaGallery } from "./MediaGallery";
import { NativeMessageActions } from "./MessageActions";
import type { Message } from "../src/api";
function MessageBubbleContent({
  message: m,
  previous,
  next,
  direct,
  focused,
  token,
  server,
  onReply,
  onHold,
  onClose,
  active,
  request,
  onRefresh,
  onError,
  onPerson,
  onQuote,
}: {
  message: Message;
  previous?: Message;
  next?: Message;
  direct: boolean;
  focused?: boolean;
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
  const bubbleAnchor=useRef<React.ComponentRef<typeof View>>(null);
  const sameDay =
    previous &&
    new Date(previous.timestamp).toDateString() ===
      new Date(m.timestamp).toDateString();
  const grouped =
    sameDay &&
    previous.sender === m.sender &&
    previous.outgoing === m.outgoing &&
    m.timestamp - previous.timestamp < 300000;
  const continues = next && next.sender === m.sender && next.outgoing === m.outgoing && next.timestamp - m.timestamp < 300000 && new Date(next.timestamp).toDateString() === new Date(m.timestamp).toDateString();
  const showAvatar = !direct && !m.outgoing && !continues;
  const nameColors = ["#e99159", "#b399e8", "#78b8dc", "#77c8ad", "#df91b0"];
  const nameColor = nameColors[Array.from(m.sender).reduce((sum,c)=>sum+c.charCodeAt(0),0)%nameColors.length];
  return (
    <View>
      {!sameDay && (
        <Body
          style={{
            alignSelf: "center",
            fontSize: 11,
            color: colors.muted,
            marginTop: 18,
            marginBottom: 14,
          }}
        >
          {new Date(m.timestamp).toLocaleDateString([], {
            month: "short",
            day: "numeric",
          })}
        </Body>
      )}
      <View style={{ alignSelf:m.outgoing?"flex-end":"flex-start",maxWidth:direct?"88%":"90%",marginLeft: !direct && !m.outgoing ? 36 : 0, marginTop: m.reactions?.length ? 28 : grouped ? 2 : 14, marginBottom: m.reactions?.length ? 8 : 0 }}>
      {showAvatar && <Pressable accessibilityRole="button" accessibilityLabel={m.senderName || "View person"} onPress={() => onPerson(m.sender)} style={{position:"absolute",left:-36,bottom:0,width:28,height:28,borderRadius:14,overflow:"hidden",backgroundColor:avatarColor(m.sender),alignItems:"center",justifyContent:"center"}}>
        {m.senderAvatar ? <Image source={{uri:server+m.senderAvatar,headers:{Authorization:"Bearer "+token}}} style={{width:28,height:28}}/> : <Body style={{fontSize:12,color:"white"}}>{(m.senderName || "?").slice(0,1)}</Body>}
      </Pressable>}
      <View testID={`reaction-badges-${m.id}`} style={{position:"absolute",top:-22,left:m.outgoing?8:undefined,right:m.outgoing?undefined:8,zIndex:4}}>
        <NativeMessageActions
          message={m}
          bubbleAnchor={bubbleAnchor}
          active={active}
          onClose={onClose}
          request={request}
          onReply={onReply}
          onRefresh={onRefresh}
        />
      </View>
      <View testID={`message-bubble-${m.id}`} ref={bubbleAnchor} collapsable={false}>
      <SwipeMessage
        onReply={onReply}
        onHold={onHold}
        style={{
          maxWidth: "100%",
          alignSelf: m.outgoing ? "flex-end" : "flex-start",
          backgroundColor: focused
            ? colors.accentSubtle
            : m.outgoing
              ? "#303d59"
              : "#2b2b2d",
          paddingHorizontal: 12,
          paddingVertical: 6,
          borderRadius: 20,
          borderTopLeftRadius: !m.outgoing && grouped ? 5 : 20,
          borderTopRightRadius: m.outgoing && grouped ? 5 : 20,
          borderBottomLeftRadius: m.outgoing ? 20 : continues ? 5 : 20,
          borderBottomRightRadius: m.outgoing && continues ? 5 : 20,
          marginTop: 0,
          marginBottom: 1,
        }}
      >
        {!direct && !m.outgoing && !grouped && (
          <Body
            style={{
              fontSize: 13,
              fontFamily: "GeistSemibold",
              color: nameColor,
              marginBottom: 2,
            }}
          >
            {m.senderName || "Signal member"}
          </Body>
        )}
        {m.quote && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Reply to ${m.quote.name}: ${m.quote.body}`}
            disabled={!m.quote.id}
            onPress={() => m.quote?.id && onQuote(m.quote.id)}
            style={{
              borderLeftWidth: 3,
              borderColor: colors.muted,
              paddingLeft: 8,
              paddingVertical: 5,
              marginBottom: 7,
            }}
          >
            <Body
              style={{
                fontSize: 12,
                fontFamily: "GeistMedium",
                color: colors.mutedStrong,
              }}
            >
              {m.quote.name}
            </Body>
            <Body
              numberOfLines={2}
              style={{ fontSize: 13, lineHeight: 18, color: colors.muted }}
            >
              {m.quote.body || "Attachment"}
            </Body>
          </Pressable>
        )}
        {!!m.photos?.length && (
          <MediaGallery photos={m.photos} token={token} server={server} context={{sender:m.outgoing?"You":m.senderName||m.sender,timestamp:m.timestamp,caption:m.body}} />
        )}
        <MessageContent
          message={m}
          token={token}
          server={server}
          onError={onError}
          onPerson={onPerson}
        />
        <Body
          style={{
            alignSelf: "flex-end",
            fontSize: 10,
            lineHeight: 12,
            color: colors.muted,
            marginTop: 2,
          }}
        >
          {new Date(m.timestamp).toLocaleTimeString([], {
            hour: "numeric",
            minute: "2-digit",
          })}

        </Body>
      </SwipeMessage>
      </View>

      </View>
    </View>
  );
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
