import React, { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeOut, LinearTransition, ReduceMotion, ZoomIn, ZoomOut } from "react-native-reanimated";
import * as Crypto from "expo-crypto";
import * as Haptics from "expo-haptics";
import Svg, { Circle, Path } from "react-native-svg";
import { Body, Button, IconButton, TextField } from "../vendor/cosign-ui/src/native";
import { colors } from "../vendor/cosign-ui/src/native/tokens";
import type { Message } from "../src/api";

function ActionIcon({ name }: { name: "more" | "react" | "reply" | "save" }) {
  const path = name === "react" ? "M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01M21 12a9 9 0 1 1-9-9c1.7 0 3.3.47 4.66 1.28L21 3l-1.28 4.34A8.96 8.96 0 0 1 21 12Z"
    : name === "reply" ? "m9 17-5-5 5-5m-5 5h9a7 7 0 0 1 7 7"
    : name === "save" ? "M6 3h12v18l-6-4-6 4V3Z"
    : "";
  return <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.foreground} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" accessible={false}>
    {name === "more" ? <><Circle cx={5} cy={12} r={1} fill={colors.foreground}/><Circle cx={12} cy={12} r={1} fill={colors.foreground}/><Circle cx={19} cy={12} r={1} fill={colors.foreground}/></> : <Path d={path}/>}
  </Svg>;
}

export function NativeMessageActions({ message: m, request, onReply, onRefresh }: {
  message: Message;
  request: (path: string, data?: unknown, method?: string) => Promise<any>;
  onReply: () => void;
  onRefresh: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false), [picker, setPicker] = useState(false), [emoji, setEmoji] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const pending = useRef<{ key: string; id: string } | null>(null);
  async function react(value: string, remove = false) {
    if (busy) return;
    const key = value + remove;
    pending.current = pending.current?.key === key ? pending.current : { key, id: Crypto.randomUUID() };
    setBusy(true); setError("");
    try {
      await request("/messages/" + m.id + "/reactions", { emoji: value, remove, requestId: pending.current.id });
      pending.current = null; setOpen(false); setPicker(false);
      await Haptics.selectionAsync();
      await onRefresh();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  return <Animated.View layout={LinearTransition.duration(160).reduceMotion(ReduceMotion.System)} style={styles.root}>
    <View style={styles.reactionRow}>
      {m.reactions?.map((r) => <Button key={r.emoji} small pill quiet selected={r.mine} disabled={busy} title={`${r.emoji} ${r.count}`} onPress={() => void react(r.emoji, r.mine)} style={[styles.reaction, r.mine && styles.mine]} />)}
      <IconButton label="Message actions" expanded={open} onPress={() => { void Haptics.selectionAsync(); setOpen(!open); setPicker(false); }} style={styles.more}><ActionIcon name="more"/></IconButton>
    </View>
    {open && <Animated.View entering={FadeIn.duration(150).reduceMotion(ReduceMotion.System)} exiting={FadeOut.duration(100).reduceMotion(ReduceMotion.System)} style={styles.toolbar}>
      <IconButton label="React" selected={picker} onPress={() => setPicker(!picker)} style={styles.action}><ActionIcon name="react"/></IconButton>
      <IconButton label="Reply" onPress={() => { void Haptics.selectionAsync(); onReply(); setOpen(false); }} style={styles.action}><ActionIcon name="reply"/></IconButton>
      <IconButton label={m.saved ? "Saved" : "Save for later"} selected={m.saved} onPress={() => void request("/saved/" + m.id, { state: "saved" }, "PUT").then(() => { void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); return onRefresh(); }).catch((e) => setError(e.message))} style={styles.action}><ActionIcon name="save"/></IconButton>
    </Animated.View>}
    {picker && <Animated.View entering={ZoomIn.duration(180).reduceMotion(ReduceMotion.System)} exiting={ZoomOut.duration(100).reduceMotion(ReduceMotion.System)} style={styles.picker}>
      <View style={styles.emojiRow}>{["👍","❤️","😂","🎉","🙏","👀"].map((value) => <Button key={value} small quiet title={value} disabled={busy} onPress={() => void react(value)} style={styles.emoji}/>)}</View>
      <View style={styles.custom}><TextField label="Custom emoji" labelHidden value={emoji} onChangeText={setEmoji} placeholder="Paste emoji"/><Button small title="Add" disabled={!emoji || busy} onPress={() => void react(emoji)}/></View>
    </Animated.View>}
    {!!error && <Body accessibilityRole="alert" style={styles.error}>{error}</Body>}
  </Animated.View>;
}

const styles = StyleSheet.create({
  root: { alignItems: "flex-start", gap: 6, marginTop: 3 },
  reactionRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4 },
  reaction: { minHeight: 27, paddingHorizontal: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surfaceSubtle },
  mine: { borderColor: colors.accent, backgroundColor: colors.accentSubtle },
  more: { width: 30, minWidth: 30, minHeight: 30, height: 30, borderRadius: 8 },
  toolbar: { flexDirection: "row", padding: 3, borderWidth: 1, borderColor: colors.line, borderRadius: 10, backgroundColor: colors.background, shadowColor: "#000", shadowOpacity: .08, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  action: { width: 38, minWidth: 38, minHeight: 36, height: 36, borderRadius: 8 },
  picker: { gap: 8, padding: 8, borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: colors.background },
  emojiRow: { flexDirection: "row", gap: 2 },
  emoji: { minWidth: 36, minHeight: 36, paddingHorizontal: 4 },
  custom: { flexDirection: "row", alignItems: "center", gap: 8, width: 220 },
  error: { color: colors.danger, fontSize: 12 },
});
