import Animated,{useSharedValue,useAnimatedStyle,withSpring,ReduceMotion} from "react-native-reanimated";
import {ReactionEmoji} from "./ReactionEmoji";
import {ReactionOverlay} from "./ReactionOverlay";
import { MenuItem } from "./GlassMenu";
import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import * as Crypto from "expo-crypto";
import { Body, Button, TextField } from "../vendor/cosign-ui/src/native";
import { colors } from "../vendor/cosign-ui/src/native/tokens";

import { selectionFeedback, successFeedback, reactionOpenFeedback, errorFeedback } from "./haptics";
import type { Message } from "../src/api";
export function NativeMessageActions({
  message: m,
  bubbleAnchor,
  request,
  onReply,
  onRefresh,
  active,
  onClose,
}: {
  message: Message;
  bubbleAnchor: React.RefObject<React.ComponentRef<typeof View>|null>;
  request: (path: string, data?: unknown, method?: string) => Promise<any>;
  onReply: () => void;
  onRefresh: () => Promise<void>;
  active?: boolean;
  onClose?: () => void;
}) {
  const [closing,setClosing]=useState(false);
  const [selected,setSelected] = useState<string|null>(null);
  const [open, setOpen] = useState(false),
    [custom, setCustom] = useState(false),
    [emoji, setEmoji] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const anchor = useRef<React.ComponentRef<typeof View>>(null);
  const running = useRef(false),
    pending = useRef<{ key: string; id: string } | null>(null);
  useEffect(() => {
    if (active) setOpen(true);
  }, [active]);
  const badge=useSharedValue(1),badgeY=useSharedValue(0);
  const signature=(m.reactions??[]).map(r=>r.emoji+":"+r.count+":"+r.mine).join("|");
  const previousBadge=useRef(signature);
  useEffect(()=>{
    if(open||closing||previousBadge.current===signature)return;
    previousBadge.current=signature;
    badge.set(.92);badgeY.set(-6);
    const settle={duration:300,dampingRatio:.8,reduceMotion:ReduceMotion.System};
    badge.set(withSpring(1,settle));badgeY.set(withSpring(0,settle));
  },[signature,open,closing]);
  const badgeMotion=useAnimatedStyle(()=>({transform:[{translateY:badgeY.get()},{scale:badge.get()}]}));
  const close = () => {
    setClosing(true);
    setOpen(false);
    setCustom(false);
    onClose?.();
  };
  async function react(value: string, remove = false) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    selectionFeedback();
    setError("");
    const key = value + remove;
    pending.current =
      pending.current?.key === key
        ? pending.current
        : { key, id: Crypto.randomUUID() };
    try {
      await request("/messages/" + m.id + "/reactions", {
        emoji: value,
        remove,
        requestId: pending.current.id,
      });
      pending.current = null;
      close();
      // The reaction was acknowledged; a refresh failure must not report a failed reaction.
      await onRefresh().catch(() => {});
    } catch (e) {
      errorFeedback();
      setError((e as Error).message);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return (
    <View ref={anchor} collapsable={false}>
      <Animated.View
        style={[badgeMotion,{
          opacity:open||closing?0:1,
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 4,
        }]}
      >
        {m.reactions?.map(r => (
          <Pressable key={r.emoji} accessibilityRole="button" accessibilityLabel={`${r.emoji}, ${r.count} reactions. View people`} disabled={busy} onPress={()=>{reactionOpenFeedback();setSelected(r.emoji);setOpen(true);}} style={{minWidth:48,minHeight:30,paddingHorizontal:8,paddingVertical:3,borderRadius:9,backgroundColor:r.mine?"#5865f233":"#28282e",borderWidth:1,borderColor:r.mine?"#8891fa":"#ffffff0a",flexDirection:"row",gap:5,alignItems:"center",justifyContent:"center"}}>
            <ReactionEmoji value={r.emoji} size={18}/><Body style={{fontSize:12,color:r.mine?"#c5c9ff":colors.mutedStrong,fontFamily:"GeistMedium"}}>{r.count}</Body>
          </Pressable>
        ))}
      </Animated.View>
      <ReactionOverlay visible={open} onClose={close} onDismiss={()=>setClosing(false)} anchor={bubbleAnchor} reactions={m.reactions??[]} selected={selected} onSelect={setSelected} busy={busy} error={error} onReact={(value,remove)=>void react(value,remove)}>

        {active && <>
        <MenuItem
          icon="reply" label="Reply"
          onPress={() => {
            selectionFeedback();
            onReply();
            close();
          }}
        />
        <MenuItem
          icon="copy" label="Copy text"
          disabled={!m.body}
          onPress={() =>
            void Clipboard.setStringAsync(m.body)
              .then(close)
              .catch((e) => setError(e.message))
          }
        />
        <MenuItem
          icon="bookmark" label={m.saved ? "Saved for later" : "Save for later"}
          disabled={busy}
          onPress={() => {
            setBusy(true);
            void request("/saved/" + m.id, { state: "saved" }, "PUT")
              .then(async () => {
                successFeedback();
                close();
                await onRefresh();
              })
              .catch((e) => setError(e.message))
              .finally(() => setBusy(false));
          }}
        />
        </>}
        <MenuItem icon="smile" label="More reactions" onPress={() => setCustom(!custom)} />
        {custom && (
          <View style={{ gap: 8 }}>
            <TextField
              label="Emoji"
              value={emoji}
              onChangeText={setEmoji}
              placeholder="Choose an emoji"
            />
            <Button
              title="React"
              disabled={!emoji || busy}
              onPress={() => void react(emoji)}
            />
          </View>
        )}
        {!!error && (
          <Body accessibilityRole="alert" style={{ color: colors.danger }}>
            {error}
          </Body>
        )}
      </ReactionOverlay>
      {!!error && !open && (
        <Body
          accessibilityRole="alert"
          style={{ color: colors.danger, fontSize: 12 }}
        >
          {error}
        </Body>
      )}
    </View>
  );
}
