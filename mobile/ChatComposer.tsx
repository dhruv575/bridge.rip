import { GlassMenu, MenuItem } from "./GlassMenu";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { Body } from "../vendor/cosign-ui/src/native";
import { colors } from "../vendor/cosign-ui/src/native/tokens";
import { GlassSurface } from "./GlassSurface";
import { ActionButton, Icon } from "./Ui";
import type { Member, Message, Upload } from "../src/api";
import { mentionAt } from "../src/mentionRanges";
import { saveServerWithDeadline } from "./serverSave";
import { selectionFeedback } from "./haptics";

export function ChatComposer({
  value,
  onChange,
  onSend,
  onAttach,
  onCollection,
  loadMembers,
  onInsertMention,
  reply,
  onCancelReply,
  uploads,
  onRemove,
  busy,
  placeholder,
  direct,
}: {
  value: string;
  onChange: (text: string) => void;
  onSend: () => void;
  onAttach: (photos: boolean) => void;
  onCollection?: () => void;
  loadMembers?: () => Promise<Member[]>;
  onInsertMention?: (text: string, member: Member, start: number, length: number) => void;
  reply?: Message;
  onCancelReply: () => void;
  uploads: Upload[];
  onRemove: (id: string) => void;
  busy: boolean;
  placeholder: string;
  direct: boolean;
}) {
  const input = useRef<React.ComponentRef<typeof TextInput>>(null),
    [height, setHeight] = useState(44),
    [attachments, setAttachments] = useState(false);
  useEffect(() => {
    if (reply) input.current?.focus();
  }, [reply?.id]);
  const [selection, setSelection] = useState({start:value.length,end:value.length});
  const [focused,setFocused] = useState(false), [members,setMembers] = useState<Member[]>([]),
    [loading,setLoading] = useState(false), [error,setError] = useState(false), [retry,setRetry] = useState(0);
  const loader = useRef(loadMembers); loader.current = loadMembers;
  const active = !direct && focused ? mentionAt(value,selection.start,selection.end) : null;
  const open = !!active;
  useEffect(() => {
    if (!open || !loader.current) return;
    let alive = true; setLoading(true); setError(false);
    void saveServerWithDeadline(() => loader.current!()).then(rows => {if(alive)setMembers(rows);})
      .catch(() => {if(alive)setError(true);}).finally(() => {if(alive)setLoading(false);});
    return () => {alive=false;};
  },[open,retry]);
  const matches = members.filter(m => m.name.toLocaleLowerCase().includes(active?.query.toLocaleLowerCase() ?? "")).slice(0,20);
  function choose(member:Member) {
    if(!active || !onInsertMention)return;
    const label="@"+member.name, text=value.slice(0,active.start)+label+" "+value.slice(active.end);
    onInsertMention(text,member,active.start,label.length);
    const cursor=active.start+label.length+1;
    setSelection({start:cursor,end:cursor}); selectionFeedback(); input.current?.focus();
  }
  const pendingAttachment = useRef<boolean | "collection" | null>(null);
  const finishAttachment = () => {
    const photos = pendingAttachment.current;
    pendingAttachment.current = null;
    if(photos === "collection") onCollection?.(); else if (photos !== null) onAttach(photos);
  };
  const chooseAttachment = (photos: boolean | "collection") => {
    pendingAttachment.current = photos;
    setAttachments(false);
    if (Platform.OS !== "ios") finishAttachment();
  };
  const canSend = !!value.trim() || uploads.length > 0;
  return (
    <View
      style={{ paddingHorizontal: 10, paddingTop: 6, paddingBottom: 8, gap: 6 }}
    >
      {open && <View style={{position:"absolute",bottom:"100%",left:62,right:10,zIndex:20,paddingBottom:8}}>
        <GlassSurface style={{borderRadius:20,overflow:"hidden"}}>
          <ScrollView keyboardShouldPersistTaps="always" style={{maxHeight:220}} contentContainerStyle={{padding:5}}>
            {loading ? <View style={{padding:16}}><ActivityIndicator accessibilityLabel="Loading people"/></View> : error ?
              <Pressable onPress={()=>setRetry(n=>n+1)} style={{padding:16}}><Body>Couldn?t load people. Tap to retry</Body></Pressable> :
              matches.length ? matches.map(m=><Pressable key={m.id} accessibilityRole="button" accessibilityLabel={`Mention ${m.name}`} onPress={()=>choose(m)} style={({pressed})=>({minHeight:48,paddingHorizontal:12,borderRadius:12,flexDirection:"row",alignItems:"center",gap:10,backgroundColor:pressed?colors.surface:"transparent"})}>
                <View style={{width:30,height:30,borderRadius:15,backgroundColor:colors.surface,alignItems:"center",justifyContent:"center"}}><Body style={{fontSize:13}}>{m.name.slice(0,1)}</Body></View><Body numberOfLines={1} style={{flex:1,fontSize:15}}>{m.name}</Body>
              </Pressable>) : <Body style={{padding:15,color:colors.muted}}>No matching people</Body>}
          </ScrollView>
        </GlassSurface>
      </View>}
      {reply && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            borderLeftWidth: 3,
            borderColor: colors.accent,
            paddingLeft: 10,
            marginHorizontal: 8,
          }}
        >
          <View style={{ flex: 1, gap: 3 }}>
            <Body style={{ fontSize: 12, color: colors.muted }}>
              Replying to {reply.outgoing ? "you" : reply.senderName}
            </Body>
            <Body numberOfLines={1} style={{ fontSize: 13 }}>
              {reply.body || "Attachment"}
            </Body>
          </View>
          <ActionButton
            label="Cancel reply"
            icon="close"
            onPress={onCancelReply}
          />
        </View>
      )}
      {!!uploads.length && (
        <View style={{ gap: 4, paddingHorizontal: 8 }}>
          {uploads.map((file) => (
            <View
              key={file.id}
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <Icon name="file" size={18} />
              <Body style={{ flex: 1, fontSize: 13 }} numberOfLines={1}>
                {file.name}
              </Body>
              <ActionButton
                disabled={busy}
                label={`Remove ${file.name}`}
                icon="close"
                onPress={() => onRemove(file.id)}
              />
            </View>
          ))}
        </View>
      )}
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
        <GlassSurface style={{ borderRadius: 24, marginBottom: 4 }}>
          <ActionButton
            label="Add attachment"
            icon="plus"
            disabled={busy}
            onPress={() => setAttachments(true)}
          />
        </GlassSurface>
        <GlassSurface style={{ flex: 1, borderRadius: 26, overflow: "hidden" }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "flex-end",
              padding: 4,
              gap: 2,
            }}
          >
            <TextInput
              ref={input}
              accessibilityLabel="Message"
              editable={!busy}
              multiline
              maxLength={10000}
              value={value}
              selection={selection}
              onFocus={()=>setFocused(true)}
              onBlur={()=>setFocused(false)}
              onSelectionChange={e=>setSelection(e.nativeEvent.selection)}
              onChangeText={text=>{const pos=Math.max(0,selection.end+text.length-value.length);setSelection({start:pos,end:pos});onChange(text);}}
              placeholder={placeholder}
              placeholderTextColor={colors.muted}
              keyboardAppearance="dark"
              scrollEnabled={height >= 140}
              onContentSizeChange={(e) =>
                setHeight(
                  Math.max(44, Math.min(140, e.nativeEvent.contentSize.height)),
                )
              }
              style={{
                flex: 1,
                height: value ? height : 44,
                paddingTop: 11,
                paddingBottom: 11,
                paddingLeft: 12,
                paddingRight: 10,
                textAlignVertical: "top",
                includeFontPadding: false,
                fontFamily: "Geist",
                fontSize: 16,
                lineHeight: 22,
                color: colors.foreground,
              }}
            />
            {canSend || busy ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Send message"
                accessibilityState={{ disabled: busy, busy }}
                disabled={busy}
                onPress={() => {
                  selectionFeedback();
                  onSend();
                }}
                style={({ pressed }) => ({
                  width: 38,
                  height: 38,
                  margin: 3,
                  borderRadius: 19,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: colors.foreground,
                  transform: [{ scale: pressed ? 0.96 : 1 }],
                })}
              >
                {busy ? (
                  <ActivityIndicator color={colors.background} />
                ) : (
                  <Icon name="send" color={colors.background} />
                )}
              </Pressable>
            ) : null}
          </View>
        </GlassSurface>
      </View>
      <GlassMenu
        visible={attachments}
        onClose={() => setAttachments(false)}
        label="Attachments"
        onDismiss={finishAttachment}
      >
        {onCollection&&<MenuItem icon="photo" label="Your collection" onPress={()=>chooseAttachment("collection")}/>}
        <MenuItem
          icon="photo" label="Photos"
          onPress={() => {
            chooseAttachment(true);
          }}
        />
        <MenuItem
          icon="file" label="Files"
          onPress={() => {
            chooseAttachment(false);
          }}
        />

      </GlassMenu>
    </View>
  );
}
