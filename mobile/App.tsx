import {Onboarding} from "./Onboarding";
import {sendPending} from "../shared/sendPending";
import {nativeChats} from "./chatStorage";
import type {PendingSend} from "../shared/chatStore";
import {PendingMessage} from "./PendingMessage";
import {ConversationMotion,type ConversationOrigin} from "./ConversationMotion";
import {CHAT_NAVIGATION_LANE} from "./chatGestureLayout";
import {recoverRead,isTransientReadError} from "../shared/readRecovery";
import {MotionStage} from "./Motion";
import { messageAttention } from "./messagePresentation";
import {PrivateCollection} from "./PrivateCollection";
import {ChatBackGesture} from "./ChatBackGesture";
import {BridgeSplash,BridgeReveal} from "./BridgeSplash";
import {InboxLanding} from "./InboxLanding";
import {useReadReceipt} from "../shared/useReadReceipt";
import type { ComponentRef } from "react";
import { mergeMessageDelta, type MessageDelta } from "../shared/messageDelta";
import { InlineSearch } from "./InlineSearch";
import { GlassMenu, MenuItem } from "./GlassMenu";
import { belongsToServer, serverConversations } from "../shared/serverScope";
import { MessageBubble } from "./MessageBubble";
import { ChannelGuide } from "./ChannelGuide";
import { GlassSurface } from "./GlassSurface";
import { loadSessionSnapshot } from "./sessionBootstrap";
import { MediaGallery } from "./MediaGallery";
import { Drawer } from "react-native-drawer-layout";
import { useWindowDimensions } from "react-native";
import { fetchWithDeadline } from "../shared/request";
import { ChatComposer } from "./ChatComposer";
import { SwipeMessage } from "./SwipeMessage";
import { LoadingRows, AppSheet, ActionButton, Icon } from "./Ui";
import { selectionFeedback, successFeedback } from "./haptics";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import {
  KeyboardProvider,
  KeyboardAvoidingView,
} from "react-native-keyboard-controller";
import * as ImagePicker from "expo-image-picker";
import { PairingScanner } from "./PairingScanner";
import { parsePairingCode } from "../shared/pairingCode";
import { PrivateImage } from "./PrivateImage";
import { NativeServers } from "./Servers";
import { useServers } from "../shared/useServers";
import { avatarColor } from "../shared/avatarColor";
import {
  prepareNativeVault,
  decodeNative,
  decodeNativePage,
  saveNativeSecret,
  clearNativeVault,
} from "./vault";
import { publicKey, unwrapSecret } from "../shared/vaultCrypto";
import { localHistoryQuery } from "../shared/localHistory";
import {searchHistoryQuery,warmSearch,setSearchActive} from "../shared/searchHistory";
import { initials } from "../packages/ui/src/initials";
import { NativeWorkspace } from "./WorkspaceTools";
import { NativeMessageActions } from "./MessageActions";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { editMentions } from "../shared/mentionRanges";
import { MessageContent } from "./MessageContent";
import { decodeResponse } from "../shared/response";
import { useNotifications } from "./notifications";
import { handleNotificationAction } from "../shared/notificationActions";
import type {
  Message as SharedMessage,
  Upload,
  Member,
  Mention,
} from "../shared/types";
import React, { useEffect, useRef, useState, useMemo } from "react";
import {
  Alert,
  FlatList,
  AppState,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  Keyboard,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import { Body, Button, TextField } from "../packages/ui/src/native";
import { BrandMark } from "./BrandMark";
import { ActivityIndicator } from "react-native";
import { colors } from "../packages/ui/src/native/tokens";
import Svg, { Path } from "react-native-svg";
const SERVER =
  process.env.EXPO_PUBLIC_BRIDGE_URL ??
  "https://bridge-production-66be6215.up.railway.app";
const TOKEN_STORE = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
} as const;
type Group = import("../shared/types").Group;
type Message = SharedMessage;
type Me = {
  selfIds?: string[];
  id: string;
  vaultKey: string;
  vaultLocked: boolean;
  linked: boolean;
  link?: { status: string; qr?: string; error?: string };
};
function GroupIcon({
  src,
  token,
  person = false,
  name = "",
  identity = "",
}: {
  src?: string;
  token: string;
  person?: boolean;
  name?: string;
  identity?: string;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (src && !failed)
    return (
      <PrivateImage
        accessibilityLabel={person ? "Profile picture" : "Group picture"}
        source={{
          uri: SERVER + src,
          headers: { Authorization: "Bearer " + token },
          cache: "reload",
        }}
        style={[
          s.groupIcon,
          { overflow: "hidden" },
          person && { width: 36, height: 36, borderRadius: 18 },
        ]}
        onError={() => setFailed(true)}
      />
    );
  if (person)
    return (
      <View
        style={[
          s.groupIcon,
          {
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: avatarColor(identity || name),
          },
        ]}
      >
        <Body style={{ color: "#fff", fontSize: 13, fontWeight: "600" }}>
          {initials(name)}
        </Body>
      </View>
    );
  return (
    <View
      style={[
        s.groupIcon,
        person && { width: 36, height: 36, borderRadius: 18 },
      ]}
    >
      <Svg
        width={20}
        height={20}
        viewBox="0 0 24 24"
        fill="none"
        stroke={colors.muted}
        strokeWidth={1.5}
        strokeLinecap="round"
      >
        <Path
          d={
            person
              ? "M5 21v-2a7 7 0 0 1 14 0v2M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0"
              : "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0"
          }
        />
      </Svg>
    </View>
  );
}
function Screen() {
  const { width } = useWindowDimensions();
  const [serverEditRequest, setServerEditRequest] = useState(0);
  const [conversationOrigin,setConversationOrigin]=useState<ConversationOrigin|null>(null);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [showLatest, setShowLatest] = useState(false);
  const [token, setToken] = useState(""),
    [ready, setReady] = useState(false),
    [me, setMe] = useState<Me | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [groups, setGroups] = useState<Group[]>([]),
    [group, setGroup] = useState<Group | null>(null),
    [jump, setJump] = useState<{
      id: string;
      group: string;
      timestamp: number;
    } | null>(null),
    [messages, setMessages] = useState<Message[]>([]),
    [drafts, setDrafts] = useState<Record<string, string>>({});
  const [collectionOpen,setCollectionOpen]=useState(false);
  const [firstSetup,setFirstSetup]=useState(false),[recoveryReminder,setRecoveryReminder]=useState(false);
  useEffect(()=>{let alive=true;setRecoveryReminder(false);if(me?.id)void SecureStore.getItemAsync("bridge-recovery-prompt-"+me.id).then(value=>{if(alive)setRecoveryReminder(value==="pending");}).catch(()=>{});return()=>{alive=false;};},[me?.id]);
  function finishFirstSetup(){setFirstSetup(false);setDrawerOpen(true);setRecoveryReminder(true);if(me?.id)void SecureStore.setItemAsync("bridge-recovery-prompt-"+me.id,"pending").catch(()=>{});}

  const [laptopHelp,setLaptopHelp]=useState(false);
  const [uploads, setUploads] = useState<Record<string, Upload[]>>({}),
    [mentions, setMentions] = useState<Record<string, Mention[]>>({});
  const [privacy, setPrivacy] = useState(false);
  const [connectionIssue,setConnectionIssue]=useState("");
  const [messagesOwner,setMessagesOwner]=useState("");
  const [pendingSends,setPendingSends]=useState<PendingSend[]>([]);
  const [pendingOwner,setPendingOwner]=useState("");
  const sendingIds=useRef(new Set<string>());
  const messageCache = useRef(new Map<string, Message[]>());
  const [messageAccessError,setMessageAccessError]=useState(false);
  const [messageError, setMessageError] = useState("");
  const [loadRevision, setLoadRevision] = useState(0);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messageAction, setMessageAction] = useState<string | null>(null);
  const [chatScope, setChatScope] = useState<"channels" | "direct">("channels");
  const activeCredential = useRef(token);
  function updateCredential(value: string) {
    activeCredential.current = value;
    setToken(value);
  }
  const [workspace, setWorkspace] = useState(false);
  const pendingTool=useRef<string|null>(null);
  function finishTool(){if(pendingTool.current){setToolView(pendingTool.current);pendingTool.current=null;setWorkspace(true);}}
  const roomToolsAnchor=useRef<ComponentRef<typeof View>>(null),guideToolsAnchor=useRef<ComponentRef<typeof View>>(null);
  const [toolsFromGuide,setToolsFromGuide]=useState(false);
  const [toolView,setToolView]=useState("Library"),[toolsOpen,setToolsOpen]=useState(false);
  const [searching,setSearching]=useState(false),[searchText,setSearchText]=useState(""),[searchGroup,setSearchGroup]=useState<string|undefined>();
  const dragging=useRef(false),positioned=useRef(false);
  const [newMessages,setNewMessages]=useState(0);
  const lastTail=useRef<string|undefined>(undefined);
  const jumpAttempts=useRef(0),jumpTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const jumpIndex=useRef<number|null>(null);
  const outgoingIds=useMemo(()=>new Set(messages.filter(m=>m.outgoing).map(m=>m.id)),[messages]);
  const visibleMessages=messagesOwner===token+":"+(group?.id??"")?messages:[];
  const currentTranscript=useRef(visibleMessages);currentTranscript.current=visibleMessages;
  const newestFirst=useMemo(()=>[...visibleMessages].reverse(),[visibleMessages]);
  const searchOrigin=useRef(false);
  function openSearch(scope?:string){setConversationOrigin(null);if(!searching)searchOrigin.current=drawerOpen;setSearchGroup(scope);setSearchText("");setSearching(true);setDrawerOpen(false); }
  function closeSearch(restore=false){Keyboard.dismiss();setSearching(false);setSearchText("");if(restore)setDrawerOpen(searchOrigin.current);}
  function jumpLatest(){setJump(null);nearBottom.current=true;dragging.current=false;setShowLatest(false);setNewMessages(0);scroll.current?.scrollToOffset({offset:0,animated:true});}
  function openSearchMessage(m:SharedMessage){const target=groups.find(g=>g.id===m.groupId);if(!target)return;closeSearch();nearBottom.current=false;setJump({id:m.id,group:m.groupId!,timestamp:m.timestamp});setGroup(target);}

  const [pairing, setPairing] = useState(false);
  const [scanningPair, setScanningPair] = useState(false);
  const [manualPair, setManualPair] = useState(false);
  const [pairingCode, setPairingCode] = useState("");
  const [recoveryKey, setRecoveryKey] = useState("");
  const [replies, setReplies] = useState<Record<string, Message | undefined>>(
    {},
  );
  const [original, setOriginal] = useState<Message | null>(null);
  const historyStart = useRef<number | null>(null);
  const [hasOlder, setHasOlder] = useState(false);
  const currentGroup = useRef(group?.id),
    scroll = useRef<FlatList<Message>>(null),
    nearBottom = useRef(true);
  currentGroup.current = group?.id;
  async function request(
    path: string,
    data?: unknown,
    method = data ? "POST" : "GET",
    credential = token,
    signal?:AbortSignal,
  ): Promise<any> {
    if (method === "GET" && /^\/search(\?|$)/.test(path))return searchHistoryQuery(path,p=>request(p,undefined,"GET",credential));
    if (method === "GET" && /^\/library(\?|$)/.test(path))
      return localHistoryQuery(path, (p) =>
        request(p, undefined, "GET", credential),
      );
    if (path === "/link") {
      const current = await request("/me", undefined, "GET", credential);
      if (current.vaultLocked) throw Error("Unlock encrypted history first");
    }
    const base = new URL(SERVER);
    if (base.protocol !== "https:" && !__DEV__)
      throw new Error("Server must use HTTPS");
    const response = await fetchWithDeadline(base.origin + "/api" + path, {
      method,
      signal,
      headers: {
        "Content-Type": "application/json",
        ...(credential ? { Authorization: "Bearer " + credential } : {}),
      },
      body: data ? JSON.stringify(data) : undefined,
    },path.includes("wait=")?35000:20000);
    if (response.status === 401 && credential === activeCredential.current) {
      clearNativeVault();
      await SecureStore.deleteItemAsync("bridge-token", TOKEN_STORE);
      updateCredential("");
      setMe(null);
      setGroups([]);
      setGroup(null);
      setMessages([]);
    }
    const value = await decodeResponse(response);
    if (credential && credential !== activeCredential.current)
      throw Error("Session changed");
    if (path === "/logout") clearNativeVault();
    if (path === "/me")
      return prepareNativeVault(value, (publicKey) =>
        request("/vault", { publicKey }, "POST", credential),
      );
    return Array.isArray(value?.messages) ? decodeNativePage(value) : decodeNative(value);
  }
  const acting = useRef(false);
  async function action(fn: () => Promise<void>) {
    if (acting.current) return;
    acting.current = true;
    setError("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      acting.current = false;
      setBusy(false);
    }
  }
  const servers = useServers(
    request,
    token && me?.linked && !me.vaultLocked ? me.id : "",
    true,
  );
  useEffect(()=>{
    if(!token||!me?.linked||me.vaultLocked)return;
    setSearchActive(AppState.currentState==="active");
    let stop=AppState.currentState==="active"?warmSearch(p=>request(p)):()=>{};
    const listener=AppState.addEventListener("change",state=>{stop();setSearchActive(state==="active");stop=state==="active"?warmSearch(p=>request(p)):()=>{};});
    return()=>{stop();listener.remove();};
  },[token,me?.linked,me?.vaultLocked]);
  useEffect(() => {
    if (!servers.current) return;
    let alive = true;
    void request("/groups")
      .then((gs) => {
        if (alive) setGroups(gs);
      })
      .catch((e) => {
        if (alive) setConnectionIssue("Reconnecting to Signal");
      });
    return () => {
      alive = false;
    };
  }, [servers.selected, servers.current?.channels.join("|")]);
  const workspaceOrder=chatScope==="direct"?-1:servers.servers.findIndex(s=>s.id===servers.selected);
  const previousWorkspaceOrder=useRef(workspaceOrder);
  const workspaceDirection=workspaceOrder<previousWorkspaceOrder.current?-1:1;
  useEffect(()=>{previousWorkspaceOrder.current=workspaceOrder;},[workspaceOrder]);
  const lastServer=useRef(servers.selected);
  useEffect(()=>{if(lastServer.current===servers.selected)return;lastServer.current=servers.selected;setChatScope("channels");closeSearch();if(group&&!belongsToServer(group.id,servers.current)){setGroup(null);setJump(null);}setDrawerOpen(true);},[servers.selected]);
  useEffect(() => {
    void SecureStore.getItemAsync("bridge-token", TOKEN_STORE)
      .then((t) => {
        if (t) updateCredential(t);
      })
      .catch(() =>
        setError(
          "Secure session storage is unavailable. Restart the app and try again.",
        ),
      )
      .finally(() => setReady(true));
  }, []);
  useEffect(() => {
    messageCache.current.clear();
    setPendingSends([]);
    setPendingOwner(token);
    setFirstSetup(false);
    setDrafts({});
    setUploads({});
    setMentions({});
    setReplies({});
  }, [token]);
  useEffect(()=>{
    const store=nativeChats();if(!store||!me?.linked||me.vaultLocked)return;
    let alive=true;
    void store.ready.then(async()=>{
      await store.retain(groups.map(g=>g.id));
      if(alive&&group&&!groups.some(g=>g.id===group.id)){setGroup(null);setMessages([]);messageCache.current.delete(group.id);}
      if(alive){setPendingOwner(token);setPendingSends(store.pending());}
    }).catch(()=>{});
    return()=>{alive=false;};
  },[token,me?.id,me?.linked,me?.vaultLocked,groups]);
  useEffect(() => {
    if (!token) return;
    let alive = true,
      running = false;
    let cursor:number|undefined,timer:ReturnType<typeof setTimeout>|undefined,controller:AbortController|undefined;
    const tick = async () => {
      if (AppState.currentState !== "active" || running) return;
      running = true;controller=new AbortController();
      let delay=me?.linked?500:3000;
      try {
        if(me?.linked&&!me.vaultLocked){const update=await request("/updates?wait=15000"+(cursor===undefined?"":"&cursor="+cursor),undefined,"GET",token,controller.signal);if(!alive)return;cursor=update.cursor;}
        const snapshot = await recoverRead(() => loadSessionSnapshot<Me, Group>(request), () => alive);
        if (!alive) return;
        if (snapshot.groups) {
          setGroups(previous=>JSON.stringify(previous)===JSON.stringify(snapshot.groups)?previous:snapshot.groups!);
        }
        setMe(previous=>JSON.stringify(previous)===JSON.stringify(snapshot.me)?previous:snapshot.me);setConnectionIssue("");
      } catch (e) {
        delay=3000;
        if (alive&&AppState.currentState==="active"&&(e as Error).name!=="AbortError") setConnectionIssue("Reconnecting to Signal");
      } finally {
        running = false;
        if(alive)timer=setTimeout(()=>void tick(),delay);
      }
    };
    void tick();
    const foreground = AppState.addEventListener("change", (state) => {
      clearTimeout(timer);if (state === "active") void tick();else controller?.abort();
    });
    return () => {
      alive = false;
      foreground.remove();
      clearTimeout(timer);controller?.abort();
    };
  }, [token, loadRevision, me?.linked]);
  useEffect(() => {
    positioned.current=false;dragging.current=false;lastTail.current=undefined;setNewMessages(0);setShowLatest(false);
    nearBottom.current=!(jump && jump.group===group?.id);
    const saved = group ? nativeChats()?.snapshot(group.id) : undefined;
    const cached = saved && groups.find(g=>g.id===group?.id)?.cursor===saved.cursor ? saved.messages : undefined;
    setMessagesOwner(token+":"+(group?.id??""));
    setMessageAction(null);
    setMessages(
      cached?.filter((m) => !m.expires || m.expires > Date.now()) ?? [],
    );
    setMessageError("");setMessageAccessError(false);
    setMessagesLoading(!!group && !cached);
    historyStart.current =
      jump && jump.group === group?.id ? jump.timestamp : null;
    setHasOlder((!!jump && jump.group === group?.id)||!!saved?.hasOlder);
    if (!group) return;
    let alive = true;
    const id = group.id, credential=token, store=nativeChats();
    let running=false, syncCursor:number|undefined, seed:Message[]|undefined, first=true;
    let timer:ReturnType<typeof setTimeout>|undefined, controller:AbortController|undefined;
    const tick=async()=>{
      if(!alive||AppState.currentState!=="active"||running)return;
      running=true;controller=new AbortController();
      let delay=0;
      try{
        if(first){
          await store?.ready;
          if(!alive)return;
          const saved=store?.snapshot(id);
          if(saved&&!jump){
            seed=saved.messages;syncCursor=saved.cursor;setHasOlder(saved.hasOlder);
            const authorized=groups.find(g=>g.id===id);
            if(authorized?.cursor===saved.cursor){setMessages(seed);seed=undefined;setMessagesLoading(false);}
          }
          first=false;
        }
        const started=Date.now();
        let delta:MessageDelta=await request("/messages/sync?group="+encodeURIComponent(id)+(syncCursor===undefined?"":"&cursor="+syncCursor)+(syncCursor===undefined||seed?"":"&wait=15000"),undefined,"GET",credential,controller.signal);
        if(!alive)return;
        delay=Math.max(0,500-(Date.now()-started));
        let restored=seed;
        if(delta.hasMore&&!restored)restored=currentTranscript.current;
        while(delta.hasMore){
          restored=mergeMessageDelta(restored??[],delta);
          delta=await request("/messages/sync?group="+encodeURIComponent(id)+"&cursor="+delta.cursor,undefined,"GET",credential,controller.signal);
          if(!alive)return;
        }
        const context=syncCursor===undefined&&jump?.group===id?await request("/messages?group="+encodeURIComponent(id)+"&since="+jump.timestamp):undefined;
        if(!alive)return;
        syncCursor=delta.cursor;
        if(delta.reset)setHasOlder(context?true:!!delta.hasOlder);
        const initial=restored;
        seed=undefined;
        setMessages(previous=>{
          const ms=context??mergeMessageDelta(initial??previous,delta);
          historyStart.current=ms[0]?.timestamp??null;
          messageCache.current.set(id,ms);
          if(messageCache.current.size>8)messageCache.current.delete(messageCache.current.keys().next().value!);
          if(!jump&&store&&(initial||delta.reset||delta.messages.length||delta.removed.length))
            void store.save(id,{cursor:delta.cursor,messages:ms,hasOlder:!!delta.hasOlder||ms.length>=100,updated:Date.now()}).catch(()=>{});
          return ms;
        });
        setMessageError("");setMessageAccessError(false);
      }catch(e){
        if(alive&&AppState.currentState==="active"){
          delay=3000;
          if((e as Error).name==="AbortError")return;
          if(!isTransientReadError(e)){setMessages([]);messageCache.current.delete(id);void store?.revoke(id).catch(()=>{});setPendingSends(rows=>rows.filter(p=>p.group!==id));}
          setMessageAccessError(!isTransientReadError(e));setMessageError((e as Error).message);
        }
      }finally{
        running=false;
        if(alive){setMessagesLoading(false);timer=setTimeout(()=>void tick(),delay);}
      }
    };
    void tick();
    const foreground=AppState.addEventListener("change",state=>{
      clearTimeout(timer);
      if(state==="active")void tick();else controller?.abort();
    });
    return()=>{alive=false;clearTimeout(timer);controller?.abort();foreground.remove();};
  }, [group?.id, token, jump?.id, loadRevision]);
  useEffect(() => {
    const timer = setInterval(
      () =>
        setMessages((ms) => ms.some(m=>m.expires&&m.expires<=Date.now())
          ? ms.filter((m) => !m.expires || m.expires > Date.now()) : ms),
      1000,
    );
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!jump || !messages.length) return;
    const index = newestFirst.findIndex((m) => m.id === jump.id);
    if (index >= 0) {
      nearBottom.current = false;
      jumpIndex.current=index;jumpAttempts.current=0;
      scroll.current?.scrollToIndex({
        index,
        viewPosition: 0.5,
        animated: false,
      });
    }
  }, [jump?.id, messages.length]);
  useReadReceipt({session:token??"",group:group?.id,messages:visibleMessages,request,onRead:(id,through)=>setGroups(rows=>rows.map(g=>g.id===id&&(!g.lastIncoming||g.lastIncoming<=through)?{...g,unread:0}:g)),visible:()=>AppState.currentState==="active"&&!drawerOpen&&!searching&&!workspace&&!laptopHelp&&!jump&&nearBottom.current});
  useEffect(()=>{const tail=messages.at(-1)?.id;if(lastTail.current && tail!==lastTail.current && !nearBottom.current){const i=messages.findIndex(m=>m.id===lastTail.current);if(i>=0)setNewMessages(n=>n+messages.length-i-1);}lastTail.current=tail;
    if(nearBottom.current&&!dragging.current){const frame=requestAnimationFrame(()=>scroll.current?.scrollToOffset({offset:0,animated:false}));return()=>cancelAnimationFrame(frame);}
  },[messages.at(-1)?.id]);
  useEffect(()=>()=>{if(jumpTimer.current)clearTimeout(jumpTimer.current);},[]);
  async function connect() {
    let credential = token;
    if (!credential) {
      const result = await request("/session", { consent: true, native: true, explicitServer: true });
      credential = result.token;
      await SecureStore.setItemAsync("bridge-token", credential, TOKEN_STORE);
      updateCredential(credential);
    }
    await request("/link", { consent: true }, "POST", credential);
    const snapshot = await loadSessionSnapshot<Me, Group>((path) =>
      request(path, undefined, "GET", credential),
    );
    if (snapshot.groups) {
      setGroups(snapshot.groups);
    }
    setMe(snapshot.me);
  }
  async function endSession() {
    await request("/logout", {});
    await SecureStore.deleteItemAsync("bridge-token", TOKEN_STORE);
    updateCredential("");
    setMe(null);
    setGroup(null);
    setMessages([]);
    setGroups([]);
  }
  async function pickFiles(photos = false) {
    if (!group) return;
    const id = group.id,
      result = photos
        ? await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ["images", "videos"],
            allowsMultipleSelection: true,
            selectionLimit: 10,
            quality: 1,
          })
        : await DocumentPicker.getDocumentAsync({
            multiple: true,
            copyToCacheDirectory: true,
          });
    if (result.canceled) return;
    const files = result.assets.map((f: any) => ({
      ...f,
      size: f.size ?? f.fileSize,
      name: f.name ?? f.fileName ?? "Attachment",
    }));
    if (
      files.length + (uploads[id]?.length ?? 0) > 10 ||
      files.reduce((n, f) => n + (f.size ?? 0), 0) +
        (uploads[id] ?? []).reduce((n, f) => n + f.size, 0) >
        25 * 1024 * 1024
    )
      throw Error("Attach up to 10 files, totaling 25 MB.");
    for (const file of files) {
      try {
        const response = await FileSystem.uploadAsync(
          SERVER + "/api/uploads?group=" + encodeURIComponent(id),
          file.uri,
          {
            httpMethod: "POST",
            uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
            headers: {
              Authorization: "Bearer " + token,
              "Content-Type": "application/octet-stream",
              "X-File-Name": encodeURIComponent(file.name),
            },
          },
        );
        let uploaded: any;
        try {
          uploaded = JSON.parse(response.body);
        } catch {}
        if (response.status !== 200)
          throw Error(
            typeof uploaded?.error === "string"
              ? uploaded.error
              : "Bridge could not upload this file. Try again shortly.",
          );
        if (!uploaded?.id || typeof uploaded.name !== "string")
          throw Error(
            "Bridge returned an unexpected upload response. Try again shortly.",
          );
        setUploads((u) => ({ ...u, [id]: [...(u[id] ?? []), uploaded] }));
      } finally {
        if (
          FileSystem.cacheDirectory &&
          file.uri.startsWith(FileSystem.cacheDirectory)
        )
          await FileSystem.deleteAsync(file.uri, { idempotent: true });
      }
    }
  }
  async function openDirect(recipient: string) {
    setConversationOrigin(null);
    const result = await request("/direct", { recipient });
    const gs = await request("/groups");
    setGroups(gs);
    setGroup(gs.find((g: Group) => g.id === result.id) ?? null);
    setDrawerOpen(false);
  }
  async function deliver(p:PendingSend){
    const credential=token,store=nativeChats();
    if(!store||sendingIds.current.has(p.id))return;
    sendingIds.current.add(p.id);
    const publish=()=>{if(activeCredential.current===credential){setPendingOwner(credential);setPendingSends([...store.pending()]);}};
    try{
      await sendPending(p,store,async body=>{
        if(p.state!=="sending"){
          const receipt=await request("/messages/status?group="+encodeURIComponent(p.group)+"&requestId="+p.id,undefined,"GET",credential);
          if(receipt.state==="sent")return receipt;
          if(receipt.state==="unconfirmed")throw Object.assign(Error("Delivery is still unconfirmed. Check Signal before sending again."),{status:409});
        }
        return request("/messages",body,"POST",credential);
      },()=>activeCredential.current===credential,publish,message=>{
        if(message&&currentGroup.current===p.group)setMessages(previous=>[...previous.filter(m=>m.id!==message.id),message].sort((a,b)=>a.timestamp-b.timestamp||a.id.localeCompare(b.id)));
        successFeedback();
      });
    }finally{sendingIds.current.delete(p.id);}
  }
  async function send() {
    if(!group)return;
    const id=group.id,body=drafts[id]??"",store=nativeChats(),credential=token;
    if(!body.trim()&&!uploads[id]?.length)return;
    if(!store)throw Error("Unlock history before sending");
    const p:PendingSend={id:Crypto.randomUUID(),group:id,body,uploads:uploads[id]??[],mentions:mentions[id]??[],reply:replies[id],created:Date.now(),state:"sending"};
    // Show feedback immediately, but persist the idempotency key before networking.
    setPendingOwner(credential);setPendingSends(rows=>[...rows,p]);
    try{await store.enqueue(p);}catch(e){setPendingSends(rows=>rows.filter(row=>row.id!==p.id));throw e;}
    if(activeCredential.current!==credential)return;
    setReplies(r=>({...r,[id]:undefined}));setUploads(u=>({...u,[id]:[]}));
    setMentions(m=>({...m,[id]:[]}));setDrafts(d=>({...d,[id]:d[id]===body?"":d[id]}));
    void deliver(p);
  }
  useNotifications({
    account: me?.id, credential: token, group: !drawerOpen && !workspace && !searching ? group?.id : undefined,
    ready: !!me?.linked && !me.vaultLocked && ready && groups.length > 0,
    unread: groups.reduce((sum, chat) => sum + (chat.unread ?? 0), 0),
    request, onError: setError,
    onResponse: async response => {
      const credential = token;
      if (!me) return;
      await handleNotificationAction({
        identifier: response.notification.request.identifier, action: response.actionIdentifier,
        data: response.notification.request.content.data, text: response.userText,
      }, {
        account: me.id, current: () => activeCredential.current === credential,
        request, store: nativeChats,
        digest: value => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, value),
        open: message => {
          const destination = groups.find(chat => chat.id === message.groupId);
          if (!destination) throw Error("This conversation is no longer available.");
          setGroup(destination); setDrawerOpen(false); setWorkspace(false); closeSearch(); setConversationOrigin(null);
        },
        publish: pending => { setPendingOwner(credential); setPendingSends(pending); },
        deliver,
      });
    },
  });
  return (
    <SafeAreaView style={s.safe}>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        style={s.fill}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {!!error && (
          <View style={s.error}>
            <Body style={s.errorText} accessibilityRole="alert">
              {error}
            </Body>
            <Button quiet small title="Dismiss" onPress={() => setError("")} />
          </View>
        )}
        {!ready || (!!token && !me) ? (
          <View style={{ flex: 1 }}>
            <View style={{padding:24,gap:18}}><Body style={{fontSize:20,fontFamily:"GeistSemibold"}}>Opening your conversations</Body><LoadingRows count={6}/><Body style={s.note}>{connectionIssue?"Still connecting. We will keep trying.":"Syncing with Signal..."}</Body></View>
            {!!(error || connectionIssue) && (
              <Button
                secondary
                title="Retry connection"
                onPress={() => {
                  setError("");
                  setLoadRevision((n) => n + 1);
                }}
              />
            )}
          </View>
        ) : me?.vaultLocked && !pairing ? (
          <View style={s.connect}>
            <Body style={s.title}>Unlock your history</Body>
            <TextField
              label="Recovery key"
              value={recoveryKey}
              onChangeText={setRecoveryKey}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
            />
            <Button
              title="Unlock history"
              busy={busy}
              onPress={() =>
                void action(async () => {
                  if (publicKey(recoveryKey.trim()) !== me.vaultKey)
                    throw Error("That key does not match this account");
                  await saveNativeSecret(me.id, recoveryKey.trim());
                  setRecoveryKey("");
                  setMe({ ...me, vaultLocked: false });
                })
              }
            />
            <Button secondary title="Connect from another device" onPress={()=>setPairing(true)}/>
          </View>
        ) : !me?.linked || pairing ? (
          <ScrollView
            contentContainerStyle={[s.connect, pairing && s.pairingPage]}
            keyboardShouldPersistTaps="handled"
          >
            {pairing ? (
              <View style={s.connectBack}>
                <Button
                  quiet
                  back
                  title="Back"
                  disabled={busy}
                  onPress={() => {
                    setPairing(false);
                    setScanningPair(false);
                    setPairingCode("");
                    setManualPair(false);
                    setError("");
                  }}
                />
              </View>
            ) : (
              <BrandMark size={44} />
            )}
            <Body
              accessibilityRole="header"
              style={[s.connectTitle, pairing && s.pairingTitle]}
            >
              {pairing
                ? "Connect your account"
                : me?.link?.status === "waiting"
                  ? "Scan with Signal"
                  : "Your Signal conversations, together."}
            </Body>
            {pairing ? (
              <View style={{ gap: 16, width: "100%" }}>
                <Body style={s.copy}>
                  On your other device, open Bridge and go to:
                </Body>
                <Body style={s.pairingLocation}>
                  Continue on iPhone (or Settings / Connect your phone)
                </Body>
                {scanningPair ? (
                  <PairingScanner
                    onCode={(code) => {
                      setPairingCode(code);
                      setScanningPair(false);
                      setManualPair(false);
                    }}
                    onCancel={() => {
                      setScanningPair(false);
                      setManualPair(true);
                    }}
                  />
                ) : (
                  <>
                    <Button
                      secondary
                      disabled={busy}
                      title={
                        pairingCode ? "Scan another QR code" : "Scan QR code"
                      }
                      onPress={() => {
                        setPairingCode("");
                        setScanningPair(true);
                      }}
                    />
                    {!manualPair && !pairingCode && (
                      <Button
                        secondary
                        disabled={busy}
                        title="Paste a code instead"
                        onPress={() => setManualPair(true)}
                      />
                    )}
                    {manualPair && (
                      <TextField
                        label="Pairing code"
                        accessibilityLabel="Pairing code"
                        placeholder="Paste your code"
                        value={pairingCode}
                        onChangeText={setPairingCode}
                        autoCapitalize="none"
                        autoCorrect={false}
                        maxLength={120}
                        editable={!busy}
                      />
                    )}
                    {!!pairingCode && !manualPair && (
                      <Body style={s.copy}>
                        QR code scanned. Continue to connect this phone.
                      </Body>
                    )}
                  </>
                )}
                {!scanningPair && (manualPair || !!pairingCode) && (
                  <Button
                    title="Continue"
                    busy={busy}
                    disabled={!pairingCode.includes(".")}
                    onPress={() =>
                      void action(async () => {
                        const { code, transferKey } =
                          parsePairingCode(pairingCode);
                        if (!transferKey)
                          throw Error("Paste the complete pairing code");
                        const result = await request(
                          "/pairing/redeem",
                          { code, consent: true },
                          "POST",
                          "",
                        );
                        const secret = unwrapSecret(
                          result.wrappedKey,
                          transferKey,
                        );
                        if (publicKey(secret) !== result.vaultKey)
                          throw Error("Pairing history key does not match");
                        await saveNativeSecret(result.id, secret);
                        await SecureStore.setItemAsync(
                          "bridge-token",
                          result.token,
                          TOKEN_STORE,
                        );
                        updateCredential(result.token);
                        setMe(null);
                        setGroups([]);
                        setPairingCode("");
                        setPairing(false);
                      })
                    }
                  />
                )}
              </View>
            ) : me?.link?.status === "waiting" ? (
              <>
                <View style={s.qrFrame}>
                  <PrivateImage
                    accessibilityLabel="Signal linking QR code"
                    source={{ uri: me.link.qr }}
                    style={s.qr}
                  />
                </View>
                <View style={s.steps}>
                  <Body style={s.copy}>1. Open Signal on your phone.</Body>
                  <Body style={s.copy}>
                    2. Go to Settings → Linked devices.
                  </Body>
                  <Body style={s.copy}>
                    3. Tap Link new device and scan this code.
                  </Body>
                </View>
                <Body style={s.note}>
                  Scan this code with Signal on your other device.
                </Body>
                <Button quiet title="Use my laptop instead" onPress={()=>setLaptopHelp(true)}/>
              </>
            ) : (
              <>
                <Body style={[s.copy, { textAlign: "center" }]}>
                  Organize your chats into spaces that feel like yours.
                </Body>
                <Button
                  title={
                    me?.link?.status === "error"
                      ? "Generate a new QR code"
                      : "Connect Signal"
                  }
                  busy={busy}
                  onPress={() => setLaptopHelp(true)}
                  style={s.connectButton}
                />
              </>
            )}
            {!pairing && me?.link?.status !== "waiting" && (
              <View style={s.connectSecondary}>
                <Button
                  secondary
                  style={s.secondaryConnectButton}
                  title="Already use Bridge?"
                  disabled={busy}
                  onPress={() => {
                    setPairing(true);
                    setError("");
                  }}
                />
              </View>
            )}
            {!pairing && me?.link?.error && (
              <Body style={s.errorText}>{me.link.error}</Body>
            )}
            {!pairing && (
              <View style={s.privacy}>
                <Button
                  quiet
                  small
                  title="Privacy"
                  expanded={privacy}
                  onPress={() => setPrivacy(!privacy)}
                />
                {privacy && (
                  <Body style={s.note}>
                    Connecting lets this server act as a linked Signal device
                    and decrypt incoming messages. Messages and files from
                    selected channels and DMs with their members are saved
                    encrypted for your devices. Signal temporarily downloads
                    attachments before filtering; other attachments are deleted
                    after processing. Each device keeps a private session.
                    Revoke access in Signal’s Linked devices settings.
                  </Body>
                )}
              </View>
            )}
          </ScrollView>
        ) : !servers.loaded ? (
          <View style={{flex:1,padding:24,gap:16}}><Body style={{fontSize:20,fontFamily:"GeistSemibold"}}>Opening your servers</Body><LoadingRows count={6}/>{!!servers.error&&<><Body style={s.note}>Still connecting. Your servers will appear here.</Body><Button secondary title="Retry now" onPress={()=>void servers.refresh()}/></>}</View>
        ) : (!servers.servers.length || firstSetup) ? (
          <Onboarding keyboardManaged key={me.id} model={{...servers,save:async(value,id)=>{setFirstSetup(true);try{return await servers.save(value,id);}catch(e){setFirstSetup(false);throw e;}}}} token={token} server={SERVER} onClose={finishFirstSetup}/>
        ) : (
          <Drawer
            open={drawerOpen}
            onOpen={() => {
              selectionFeedback();
              setDrawerOpen(true);
            }}
            onClose={() => setDrawerOpen(false)}
            drawerType="slide"
            drawerStyle={{
              width: Math.max(280, width - 40),
              backgroundColor: colors.background,
            }}
            swipeEdgeWidth={CHAT_NAVIGATION_LANE}
            swipeEnabled={!searching && !messageAction && !toolsOpen && !workspace && !collectionOpen}
            renderDrawerContent={() => (
              <View style={{ flex: 1, flexDirection: "row" }}>
                <NativeServers
                  editRequest={serverEditRequest}
                  model={servers}
                  groups={groups}
                  onSelect={() => setChatScope("channels")}
                  onDirect={() => setChatScope("direct")}
                  direct={chatScope === "direct"}
                />
                <MotionStage style={{flex:1}} identity={chatScope+servers.selected} direction={workspaceDirection} distance={48}>
                <ChannelGuide
                  history={servers.current?.history}
                  name={servers.current?.name ?? "Your server"}
                  groups={chatScope === "direct" ? groups : serverConversations(groups, servers.current)}
                  channelIds={servers.current?.channels ?? []}
                  directOnly={chatScope === "direct"}
                  selected={group?.id}
                  onSelect={(g,origin) => {
                    setConversationOrigin(origin??null);
                    selectionFeedback();
                    closeSearch();
                    setGroup({ ...g, preview: g.preview ?? undefined });
                    setDrawerOpen(false);
                    setJump(null);
                    nearBottom.current = true;
                  }}
                  onAdd={() => setServerEditRequest((n) => n + 1)}
                  onSearch={() => openSearch()}
                  moreAnchor={guideToolsAnchor}
                  onMore={() => {setToolsFromGuide(true);setToolsOpen(true);}}
                />
                </MotionStage>
              </View>
            )}
          >
            {!group && !searching ? (
              <InboxLanding groups={chatScope==="direct"?groups.filter(g=>g.kind==="direct"):serverConversations(groups,servers.current)} name={chatScope==="direct"?"Direct messages":servers.current?.name??"Bridge"} onBrowse={()=>setDrawerOpen(true)} onSelect={(g,origin)=>{setConversationOrigin(origin??null);setGroup(g);setJump(null);nearBottom.current=true;setDrawerOpen(false);}}/>
            ) : (
              <>
              <MotionStage identity={group?.id??"search"} style={{flex:1}} distance={18}>
              <ChatBackGesture enabled={!drawerOpen && !searching && !messageAction && !toolsOpen} onBack={()=>setDrawerOpen(true)}>
                <View style={s.roomHeader}>
                {searching ? <><Icon name="search" color={colors.muted}/><TextInput autoFocus accessibilityLabel="Search messages" placeholder={searchGroup?"Search this conversation":chatScope==="direct"?"Search direct messages":`Search ${servers.current?.name??"this server"}`} placeholderTextColor={colors.muted} value={searchText} onChangeText={setSearchText} style={{flex:1,minHeight:44,color:colors.foreground,fontFamily:"Geist",fontSize:16}} returnKeyType="search"/><ActionButton label="Close search" icon="close" onPress={()=>closeSearch(true)}/></> : group && <>
                  <GlassSurface style={{ borderRadius: 24 }}>
                    <ActionButton
                      label="Conversations"
                      icon="back"
                      onPress={() => setDrawerOpen(true)}
                    />
                  </GlassSurface>
                  <ConversationMotion identity={group.id} origin={conversationOrigin}>
                  <GroupIcon
                    person={group.kind === "direct"}
                    name={group.name}
                    identity={group.id}
                    src={group.avatar}
                    token={token}
                  />
                  <Body
                    accessibilityRole="header"
                    numberOfLines={1}
                    style={s.roomTitle}
                  >
                    {group.name}
                  </Body>
                  </ConversationMotion>
                  <ActionButton
                    label="Search messages"
                    icon="search"
                    onPress={() => openSearch(group?.id)}
                  />
                  <View ref={roomToolsAnchor} collapsable={false}><ActionButton label="Conversation options" icon="more" onPress={()=>{setToolsFromGuide(false);setToolsOpen(true);}}/></View>
                </>}
                </View>
                {!!connectionIssue&&<View style={{paddingHorizontal:16,paddingVertical:5,flexDirection:"row",gap:8,alignItems:"center"}}><ActivityIndicator size="small" color={colors.muted}/><Body accessibilityLiveRegion="polite" style={{fontSize:12,color:colors.muted}}>{connectionIssue}</Body></View>}
                <View style={{flex:1}}>
                {searching&&<InlineSearch sessionKey={token} query={searchText} group={searchGroup} groups={searchGroup?undefined:(chatScope==="direct"?groups.filter(g=>g.kind==="direct"):serverConversations(groups,servers.current)).map(g=>g.id)} request={request} onSelect={openSearchMessage}/>}

                <FlatList
                  ListHeaderComponent={pendingOwner===token&&!messageAccessError?<View>{pendingSends.filter(p=>p.group===group?.id).map(p=><PendingMessage key={p.id} pending={p} onRetry={()=>void deliver(p)}/>)}</View>:undefined}
                  ref={scroll}
                  style={s.fill}
                  contentContainerStyle={s.messages}
                  keyboardDismissMode="interactive"
                  inverted
                  accessibilityElementsHidden={searching&&!!searchText.trim()}
                  importantForAccessibility={searching&&!!searchText.trim()?"no-hide-descendants":"auto"}
                  onScrollBeginDrag={()=>{dragging.current=true;}}
                  onScrollEndDrag={()=>{dragging.current=false;}}
                  onMomentumScrollBegin={()=>{dragging.current=true;}}
                  onMomentumScrollEnd={()=>{dragging.current=false;}}
                  onScroll={(e)=>{const {contentOffset,layoutMeasurement}=e.nativeEvent;const bottom=contentOffset.y<8;if(dragging.current)nearBottom.current=bottom;if(bottom){setShowLatest(false);setNewMessages(0);}else setShowLatest(contentOffset.y>Math.max(160,layoutMeasurement.height*.6));}}
                  scrollEventThrottle={100}
                  onLayout={()=>{if(nearBottom.current&&!dragging.current)scroll.current?.scrollToOffset({offset:0,animated:false});}}
                  onContentSizeChange={()=>{if(!positioned.current){positioned.current=true;if(nearBottom.current)scroll.current?.scrollToOffset({offset:0,animated:false});}}}
                  data={newestFirst}
                  keyExtractor={(m) => m.id}
                  initialNumToRender={20}
                  maxToRenderPerBatch={12}
                  windowSize={7}
                  maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
                  onScrollToIndexFailed={(info)=>{if(++jumpAttempts.current>5)return;scroll.current?.scrollToOffset({offset:info.averageItemLength*info.index,animated:false});if(jumpTimer.current)clearTimeout(jumpTimer.current);jumpTimer.current=setTimeout(()=>{if(jumpIndex.current!==null)scroll.current?.scrollToIndex({index:jumpIndex.current,viewPosition:.5,animated:false});},200);}}
                  ListFooterComponent={
                    <>
                      {hasOlder && (
                        <Button
                          title="Load older messages"
                          secondary
                          small
                          disabled={busy}
                          onPress={() =>
                            void action(async () => {
                              const first = messages[0],
                                id = group!.id;
                              if (!first) return;
                              const older = await request(
                                "/messages?group=" +
                                  encodeURIComponent(id) +
                                  "&before=" +
                                  first.timestamp +
                                  "&beforeId=" +
                                  first.id,
                              );
                              if (currentGroup.current !== id) return;
                              nearBottom.current = false;
                              historyStart.current =
                                older[0]?.timestamp ?? first.timestamp;
                              setHasOlder(older.length === 200);
                              setMessages((ms) =>
                                [
                                  ...new Map(
                                    [...older, ...ms].map((m) => [m.id, m]),
                                  ).values(),
                                ].sort(
                                  (a, b) =>
                                    a.timestamp - b.timestamp ||
                                    a.id.localeCompare(b.id),
                                ),
                              );
                            })
                          }
                        />
                      )}
                      {(messagesLoading || messagesOwner!==token+":"+(group?.id??"")) && !visibleMessages.length && (
                        <LoadingRows chat />
                      )}
                      {messagesOwner===token+":"+(group?.id??"") && !messagesLoading &&
                        !messageError &&
                        !messages.length && (
                          <View style={s.empty}>
                            <Body>{servers.current?.history && ["waiting","queued","running"].includes(servers.current.history.state)?"Bringing in your messages":"No messages yet"}</Body>
                            <Body style={s.note}>
                              {servers.current?.history && ["waiting","queued","running"].includes(servers.current.history.state)?"Your history is still syncing. Messages will appear here as they arrive.":"New messages from this chat will appear here."}
                            </Body>
                          </View>
                        )}
                      {messagesOwner===token+":"+(group?.id??"") && !!messageError && (
                        <View style={{ padding: 16, gap: 8 }}>
                          <Body style={{ color: colors.muted }}>
                            {messageAccessError?messageError:messages.length?"Reconnecting. Your messages are still here.":"Could not load messages yet. We are still trying."}
                          </Body>
                          <Button
                            secondary
                            title="Try again"
                            onPress={() => setLoadRevision((n) => n + 1)}
                          />
                        </View>
                      )}
                    </>
                  }
                  renderItem={({ item: m, index }) => (
                    <MessageBubble
                      message={m}
                      attention={messageAttention(m, me?.selfIds ?? [], outgoingIds)}
                      previous={newestFirst[index + 1]}
                      next={newestFirst[index - 1]}
                      direct={group?.kind === "direct"}
                      focused={jump?.id === m.id}
                      token={token}
                      server={SERVER}
                      onReply={() =>
                        setReplies((r) => ({ ...r, [group!.id]: m }))
                      }
                      onHold={() => setMessageAction(m.id)}
                      onClose={() => setMessageAction(null)}
                      active={messageAction === m.id}
                      request={request}
                      onRefresh={async () => {
                        const id = group!.id;
                        const ms = await request(
                          "/messages?group=" +
                            encodeURIComponent(id) +
                            (historyStart.current
                              ? "&since=" + historyStart.current
                              : ""),
                        );
                        if (currentGroup.current === id) setMessages(ms);
                      }}
                      onError={setError}
                      onPerson={(id) => void action(() => openDirect(id))}
                      onQuote={(id) =>
                        void action(async () =>
                          setOriginal(await request("/message/" + id)),
                        )
                      }
                    />
                  )}
                />

                {showLatest && !searching && <View style={{position:"absolute",right:14,bottom:12}}><GlassSurface style={{borderRadius:24}}><ActionButton label={newMessages?`${newMessages} new messages. Jump to latest`:"Jump to latest message"} icon="down" onPress={jumpLatest}/></GlassSurface>{newMessages>0&&<Body style={{position:"absolute",right:0,top:-6,fontSize:10,backgroundColor:colors.foreground,color:colors.background,borderRadius:10,paddingHorizontal:5}}>{newMessages}</Body>}</View>}
                </View>
                </ChatBackGesture>
                </MotionStage>
                {group && !searching && <MotionStage identity={group.id} distance={14}><ChatComposer key={group.id}
                  value={drafts[group.id] ?? ""}
                  busy={busy}
                  direct={group?.kind === "direct"}
                  placeholder="Message"
                  reply={replies[group.id]}
                  uploads={uploads[group.id] ?? []}
                  onCancelReply={() =>
                    setReplies((r) => ({ ...r, [group.id]: undefined }))
                  }
                  onRemove={(id) => {
                    setUploads((u) => ({
                      ...u,
                      [group.id]: (u[group.id] ?? []).filter(
                        (f) => f.id !== id,
                      ),
                    }));
                    void request("/uploads/" + id, undefined, "DELETE").catch(
                      () => {},
                    );
                  }}
                  onChange={(text) => {
                    setDrafts((d) => ({ ...d, [group.id]: text }));
                    setMentions((r) => ({
                      ...r,
                      [group.id]: editMentions(
                        drafts[group.id] ?? "",
                        text,
                        r[group.id] ?? [],
                      ),
                    }));
                  }}
                  onSend={() => void action(send)}
                  onCollection={()=>setCollectionOpen(true)}
                  onAttach={(photos) => void action(() => pickFiles(photos))}
                  loadMembers={() => request("/members?group=" + encodeURIComponent(group.id))}
                  onInsertMention={(text,member,start,length)=>{
                    setDrafts(d=>({...d,[group.id]:text}));
                    setMentions(r=>({...r,[group.id]:[...editMentions(drafts[group.id]??"",text,r[group.id]??[]),{start,length,recipient:member.id,name:member.name}]}));
                  }}
                /></MotionStage>}
              </>
            )}
          </Drawer>
        )}
        <GlassMenu anchor={toolsFromGuide?guideToolsAnchor:roomToolsAnchor} visible={toolsOpen} label="Conversation options" onClose={()=>setToolsOpen(false)} onDismiss={finishTool}>
          {([['Library','photo'],['People','people'],['Catch up','clock'],['Follow-ups','bookmark'],['Settings','settings']] as const).map(([label,icon])=><MenuItem key={label} label={label} icon={icon} onPress={()=>{pendingTool.current=label;setToolsOpen(false);if(Platform.OS!=="ios")finishTool();}}/>)}
        </GlassMenu>
        <Modal
          visible={workspace && !!me?.linked}
          animationType="slide"
          onRequestClose={() => setWorkspace(false)}
        >
          {workspace && (
            <NativeWorkspace
              account={me!.id}
              initialView={toolView}
              onSignOut={() =>
                Alert.alert(
                  "End this session?",
                  "Other devices stay connected.",
                  [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "End session",
                      style: "destructive",
                      onPress: () => {
                        setWorkspace(false);
                        void action(endSession);
                      },
                    },
                  ],
                )
              }
              request={request}
              token={token}
              server={SERVER}
              onClose={() => setWorkspace(false)}
              onDM={(id) =>
                void action(async () => {
                  await openDirect(id);
                  setWorkspace(false);
                })
              }
              onJump={(message) => {
                const target = groups.find(
                  (candidate) => candidate.id === message.groupId,
                );
                if (!target) {
                  setError("That conversation is no longer available.");
                  return;
                }
                nearBottom.current = false;
                setJump({
                  id: message.id,
                  group: message.groupId,
                  timestamp: message.timestamp,
                });
                setGroup(target);
                setDrawerOpen(false);
                setWorkspace(false);
              }}
            />
          )}
        </Modal>
        {collectionOpen&&group&&<PrivateCollection key={token+group.id} server={SERVER} token={token} group={group.id} uploads={uploads[group.id]??[]} request={request} onClose={()=>setCollectionOpen(false)} onAttach={(file,credit)=>{setUploads(u=>({...u,[group.id]:[...(u[group.id]??[]),file]}));if(credit)setDrafts(d=>({...d,[group.id]:[d[group.id],credit].filter(Boolean).join("\n\n")}));}}/>}
        {recoveryReminder&&!firstSetup&&<View style={{flexDirection:"row",alignItems:"center",justifyContent:"center",gap:8}}><Button quiet small title="Save recovery key" onPress={()=>{setToolView("Settings");setWorkspace(true);}}/><Button quiet small title="I've saved it" onPress={()=>{setRecoveryReminder(false);if(me?.id)void SecureStore.setItemAsync("bridge-recovery-prompt-"+me.id,"saved").catch(()=>{});}}/></View>}
        <AppSheet visible={laptopHelp} title="Connect Signal" onClose={()=>setLaptopHelp(false)}>
          <View style={{padding:24,gap:20}}><Body style={{fontSize:26,fontFamily:"GeistSemibold"}}>Start on your laptop</Body><Body>Open bridge.rip on your laptop and choose Connect Signal. Scan that code with Signal / Settings / Linked devices.</Body><Body>Then choose Continue on iPhone on your laptop. Scan the new code with Bridge to pick up right here.</Body><Button title="Scan with Bridge" onPress={()=>{setLaptopHelp(false);setPairing(true);setScanningPair(true);}}/><Button quiet title="Signal is on another device" onPress={()=>{setLaptopHelp(false);void action(connect);}}/></View>
        </AppSheet>
        <AppSheet visible={!!original} title="Message" onClose={()=>setOriginal(null)}>
            {original && (
              <ScrollView>
                <Body>
                  {original.senderName} -{" "}
                  {new Date(original.timestamp).toLocaleString()}
                </Body>
                {!!original.photos?.length&&<MediaGallery photos={original.photos} token={token} server={SERVER} context={{sender:original.outgoing?"You":original.senderName||original.sender,timestamp:original.timestamp,caption:original.body}}/>}
                <MessageContent
                  message={original}
                  token={token}
                  server={SERVER}
                  onError={setError}
                  onPerson={(id) =>
                    void action(async () => {
                      await openDirect(id);
                      setOriginal(null);
                    })
                  }
                />
              </ScrollView>
            )}
        </AppSheet>
      </KeyboardAvoidingView>
      <BridgeReveal ready={ready && (!token || !!me && (!me.linked || me.vaultLocked || servers.loaded))}/>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  header: {
    backgroundColor: colors.surfaceSubtle,
    height: 58,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderColor: colors.line,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  brand: { fontFamily: "GeistMedium", fontSize: 21, letterSpacing: -0.6 },
  composerAction: {
    fontFamily: "GeistMedium",
    fontSize: 20,
    color: colors.mutedStrong,
  },
  brandDetail: {
    fontSize: 14,
    color: colors.muted,
    fontFamily: "Geist",
    letterSpacing: 0,
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  connect: {
    paddingHorizontal: 32,
    flexGrow: 1,
    justifyContent: "center",
    paddingTop: 24,
    paddingBottom: 24,
    alignItems: "center",
    gap: 18,
  },
  title: {
    fontFamily: "GeistMedium",
    fontSize: 27,
    lineHeight: 34,
    letterSpacing: -0.5,
  },
  copy: { fontSize: 14, lineHeight: 23, color: colors.mutedStrong },
  note: { fontSize: 12, lineHeight: 19, color: colors.muted },
  pairingPage: { justifyContent: "flex-start", alignItems: "stretch", gap: 12 },
  pairingTitle: { textAlign: "left", fontSize: 28, lineHeight: 34 },
  pairingLocation: { fontSize: 13, color: colors.foreground, marginBottom: 20 },
  secondaryConnectButton: {
    width: "100%",
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderColor: colors.line,
  },
  connectBack: { alignSelf: "flex-start", marginLeft: 0, marginBottom: 48 },
  connectTitle: {
    fontFamily: "GeistMedium",
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.8,
    textAlign: "center",
  },
  connectSecondary: { width: "100%", alignItems: "center" },
  connectButton: {
    width: "100%",
    minHeight: 50,
    borderRadius: 14,
    marginTop: 26,
  },
  privacy: { width: "100%", alignItems: "center", marginTop: 24, gap: 12 },
  qrFrame: {
    backgroundColor: "#ffffff",
    padding: 12,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 8,
  },
  qr: { width: 240, height: 240 },
  steps: { gap: 12 },
  error: {
    padding: 14,
    borderLeftWidth: 2,
    borderColor: colors.danger,
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
  },
  errorText: {
    color: colors.danger,
    fontSize: 13,
    lineHeight: 20,
    flexShrink: 1,
  },
  pageHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 16,
  },
  search: { paddingHorizontal: 14, paddingBottom: 12 },
  choiceList: { paddingHorizontal: 20 },
  chatRow: {
    minHeight: 54,
    paddingHorizontal: 14,
    marginHorizontal: 6,
    gap: 12,
    borderRadius: 16,
  },
  groupIcon: {
    width: 40,
    height: 40,
    backgroundColor: colors.surfaceSubtle,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  rowCopy: { flex: 1, gap: 4 },
  rowTitle: {
    fontFamily: "GeistMedium",
    fontSize: 15,
    lineHeight: 21,
    flexShrink: 1,
  },
  preview: { fontSize: 13, lineHeight: 19, color: colors.muted },
  time: { fontSize: 10, lineHeight: 17, color: colors.muted },
  footer: {
    borderTopWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  selectionFooter: {
    borderTopWidth: 1,
    borderColor: colors.line,
    padding: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  check: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    marginLeft: "auto",
    alignItems: "center",
    justifyContent: "center",
  },
  checked: {
    backgroundColor: colors.foreground,
    borderColor: colors.foreground,
  },
  checkMark: { fontSize: 13, lineHeight: 18, color: colors.background },
  roomHeader: {
    height: 60,
    borderBottomWidth: 0,
    borderColor: colors.line,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  roomTitle: { fontFamily: "GeistSemibold", fontSize: 18, flex: 1 },
  messages: { paddingHorizontal: 0, paddingVertical: 12, gap: 0 },
  message: {
    maxWidth: "86%",
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    marginVertical: 1,
  },
  channelMessage: {
    maxWidth: "100%",
    width: "100%",
    paddingHorizontal: 4,
    borderRadius: 0,
    backgroundColor: "transparent",
  },
  incoming: {
    alignSelf: "flex-start",
    backgroundColor: colors.surfaceSubtle,
    borderBottomLeftRadius: 6,
  },
  messageFocused: {
    backgroundColor: colors.accentSubtle,
    borderLeftWidth: 2,
    borderLeftColor: colors.accent,
  },
  outgoing: {
    alignSelf: "flex-end",
    backgroundColor: "#24344f",
    borderRadius: 20,
    borderBottomRightRadius: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  meta: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    alignItems: "center",
    marginBottom: 6,
  },
  sender: { fontFamily: "GeistSemibold", fontSize: 12 },
  messageText: { fontSize: 15, lineHeight: 23 },
  empty: { alignItems: "center", paddingVertical: 40, gap: 10 },
  composer: {
    marginHorizontal: 12,
    marginTop: 6,
    marginBottom: 10,
    padding: 10,
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 26,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
  },
});
export default function App() {
  const [fonts, error] = useFonts({
    Geist: require("./assets/fonts/Geist-Regular.ttf"),
    GeistMedium: require("./assets/fonts/Geist-Medium.ttf"),
    GeistSemibold: require("./assets/fonts/Geist-SemiBold.ttf"),
  });
  if (!fonts && !error) return <BridgeSplash/>;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <KeyboardProvider>
          <Screen />
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
