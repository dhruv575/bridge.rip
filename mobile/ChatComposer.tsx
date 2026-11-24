import { ReactionEmoji } from "./ReactionEmoji";
import { GlassMenu, MenuItem } from "./GlassMenu";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Keyboard, Platform, Pressable, ScrollView, TextInput, View, useWindowDimensions } from "react-native";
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
  const {height: windowHeight} = useWindowDimensions();
  const [expanded,setExpanded] = useState(false), [keyboardHeight,setKeyboardHeight] = useState(0), [emojiOpen,setEmojiOpen] = useState(false);
  useEffect(()=>{const show=Keyboard.addListener("keyboardDidShow",e=>setKeyboardHeight(e.endCoordinates.height));const hide=Keyboard.addListener("keyboardDidHide",()=>setKeyboardHeight(0));return()=>{show.remove();hide.remove();};},[]);
  const expandedHeight=Math.max(140,Math.min(460,windowHeight-keyboardHeight-240));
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
  function insertText(text:string) {
    const start=Math.min(selection.start,value.length), end=Math.min(selection.end,value.length);
    const prefix=text==="@" && start>0 && !/\s/.test(value[start-1]) ? " " : "";
    onChange(value.slice(0,start)+prefix+text+value.slice(end));
    const cursor=start+prefix.length+text.length;setSelection({start:cursor,end:cursor});input.current?.focus();
  }
  const canSend = !!value.trim() || uploads.length > 0;
  return (
    <View
      style={{ paddingHorizontal: 10, paddingTop: 6, paddingBottom: 8, gap: 6 }}
    >
      {open && <View style={{position:"absolute",bottom:"100%",left:10,right:10,zIndex:20,paddingBottom:8}}>
        <GlassSurface style={{borderRadius:20,overflow:"hidden"}}>
          <ScrollView keyboardShouldPersistTaps="always" style={{maxHeight:220}} contentContainerStyle={{padding:5}}>
            {loading ? <View style={{padding:16}}><ActivityIndicator accessibilityLabel="Loading people"/></View> : error ?
              <Pressable onPress={()=>setRetry(n=>n+1)} style={{padding:16}}><Body>Could not load people. Tap to retry</Body></Pressable> :
              matches.length ? matches.map(m=><Pressable key={m.id} accessibilityRole="button" accessibilityLabel={`Mention ${m.name}`} onPointerDown={e=>{if(Platform.OS==="web")e.preventDefault();}} onPress={()=>choose(m)} style={({pressed})=>({minHeight:48,paddingHorizontal:12,borderRadius:12,flexDirection:"row",alignItems:"center",gap:10,backgroundColor:pressed?colors.surface:"transparent"})}>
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
      <GlassSurface style={{borderRadius:22,overflow:"hidden"}}>
        <View testID="chat-composer" style={{padding:5}}>
          <View style={{paddingRight:38}}>
            <TextInput
              ref={input} accessibilityLabel="Message" editable={!busy} multiline maxLength={10000}
              value={value} selection={selection}
              onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)}
              onSelectionChange={e=>setSelection(e.nativeEvent.selection)}
              onChangeText={text=>{const pos=Math.max(0,selection.end+text.length-value.length);setSelection({start:pos,end:pos});onChange(text);}}
              placeholder={placeholder} placeholderTextColor={colors.muted} keyboardAppearance="dark"
              scrollEnabled={expanded || height >= 140}
              onContentSizeChange={e=>setHeight(Math.max(44,Math.min(140,e.nativeEvent.contentSize.height)))}
              style={{height:expanded?expandedHeight:value?height:44,paddingTop:12,paddingBottom:10,paddingLeft:12,paddingRight:0,textAlignVertical:"top",includeFontPadding:false,fontFamily:"Geist",fontSize:16,lineHeight:22,color:colors.foreground}}
            />
          </View>
          <View style={{position:"absolute",right:3,top:3}}><ActionButton label={expanded?"Collapse composer":"Expand composer"} icon={expanded?"collapse":"expand"} onPress={()=>{setExpanded(v=>!v);input.current?.focus();}}/></View>
          <View style={{flexDirection:"row",alignItems:"center",gap:0,paddingHorizontal:1}}>
            <ActionButton label="Add attachment" icon="plus" disabled={busy} onPress={()=>setAttachments(true)}/>
            <ActionButton label="Insert emoji" icon="smile" disabled={busy} onPress={()=>setEmojiOpen(v=>!v)}/>
            {!direct && <ActionButton label="Mention someone" icon="mention" disabled={busy} onPress={()=>insertText("@")} />}
            <View style={{flex:1}}/>
            <Pressable accessibilityRole="button" accessibilityLabel="Send message" accessibilityState={{disabled:busy||!canSend,busy}} disabled={busy||!canSend}
              onPress={()=>{selectionFeedback();onSend();}}
              style={({pressed})=>({width:38,height:38,margin:3,borderRadius:12,alignItems:"center",justifyContent:"center",backgroundColor:canSend?"#168568":"transparent",opacity:(busy||!canSend)?0.4:1,transform:[{scale:pressed?0.96:1}]})}>
              {busy?<ActivityIndicator color={colors.foreground}/>:<Icon name="sendPlane" color={canSend?"#ffffff":colors.muted}/>}
            </Pressable>
          </View>
          {emojiOpen && <View accessibilityLabel="Quick emoji" style={{flexDirection:"row",flexWrap:"wrap",padding:6,borderTopWidth:1,borderTopColor:colors.line}}>
            {["\u{1f600}","\u{1f602}","\u2764\ufe0f","\u{1f44d}","\u{1f64c}","\u{1f525}","\u{1f389}","\u2705","\u{1f440}","\u{1f64f}","\u{1f4af}","\u2728"].map(emoji=><Pressable key={emoji} accessibilityRole="button" accessibilityLabel={`Insert ${emoji}`} disabled={busy} onPress={()=>{insertText(emoji);setEmojiOpen(false);}} style={{width:"16.666%",height:44,alignItems:"center",justifyContent:"center"}}><ReactionEmoji value={emoji} size={25}/></Pressable>)}
          </View>}
        </View>
      </GlassSurface>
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
