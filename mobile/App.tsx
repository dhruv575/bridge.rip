import { avatarColor } from "../src/avatarColor";
import { initials } from "../vendor/cosign-ui/src/initials";
import { NativeWorkspace } from "./WorkspaceTools";
import { NativeMessageActions } from "./MessageActions";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { editMentions } from "../src/mentionRanges";
import { MessageContent } from "./MessageContent";
import { decodeResponse } from "../src/api";
import type {
  Message as SharedMessage,
  Upload,
  Member,
  Mention,
} from "../src/api";
import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  AppState,
  Image,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  useColorScheme,
  type ScrollViewInstance,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import * as Haptics from "expo-haptics";
import Animated, { FadeInDown, LinearTransition, ReduceMotion } from "react-native-reanimated";
import { Body, Button, TextField } from "../vendor/cosign-ui/src/native";
import { CosignMark } from "../vendor/cosign-ui/src/native/CosignMark";
import { CosignLoader } from "../vendor/cosign-ui/src/native/CosignLoader";
import { colors } from "../vendor/cosign-ui/src/native/tokens";
import Svg, { Path } from "react-native-svg";
const SERVER =
  process.env.EXPO_PUBLIC_BRIDGE_URL ??
  "https://coslack.co";
const TOKEN_STORE = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
} as const;
type Group = {
  kind?: "group" | "direct";
  id: string;
  name: string;
  avatar?: string;
  allowed?: boolean;
  preview?: string;
  updated?: number;
};
type Message = SharedMessage;
type Me = {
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
      <Image
        accessibilityLabel={person ? "Profile picture" : "Group picture"}
        source={{
          uri: SERVER + src,
          headers: { Authorization: "Bearer " + token },
          cache: "reload",
        }}
        style={[
          s.groupIcon,
          { overflow: "hidden" },
          person && { width: 24, height: 24, borderRadius: 12 },
        ]}
        onError={() => setFailed(true)}
      />
    );
  if (person) return <View style={[s.groupIcon, { width: 24, height: 24, borderRadius: 8, backgroundColor: avatarColor(identity || name) }]}><Body style={{ color: "#fff", fontSize: 10, fontWeight: "600" }}>{initials(name)}</Body></View>;
  return (
    <View
      style={[
        s.groupIcon,
        person && { width: 24, height: 24, borderRadius: 12 },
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
function NativePhotos({
  photos,
  token,
}: {
  photos: NonNullable<Message["photos"]>;
  token: string;
}) {
  const [opened, setOpened] = useState<string | null>(null),
    [failed, setFailed] = useState<Set<string>>(new Set());
  const selected = photos.find((p) => p.id === opened);
  const source = (url: string) => ({
    uri: SERVER + url,
    headers: { Authorization: "Bearer " + token },
    cache: "reload" as const,
  });
  return (
    <View style={{ gap: 8, marginVertical: 8 }}>
      {photos.map((p) => (
        <Button
          key={p.id}
          quiet
          title="Open photo"
          disabled={failed.has(p.id)}
          onPress={() => setOpened(p.id)}
        >
          {failed.has(p.id) ? (
            <Body>Photo unavailable</Body>
          ) : (
            <Image
              accessibilityLabel="Photo shared in chat"
              source={source(p.url)}
              style={{
                width: 250,
                maxWidth: "100%",
                aspectRatio: p.width / p.height,
                borderRadius: 8,
              }}
              resizeMode="contain"
              onError={() => setFailed((v) => new Set([...v, p.id]))}
            />
          )}
        </Button>
      ))}
      <Modal
        visible={!!selected}
        onRequestClose={() => setOpened(null)}
        animationType="none"
      >
        <SafeAreaView style={s.safe}>
          <View style={{ padding: 16 }}>
            <Button quiet title="Close photo" onPress={() => setOpened(null)} />
          </View>
          {selected && (
            <Image
              accessibilityLabel="Full-size chat photo"
              source={source(selected.url)}
              style={{ flex: 1, width: "100%" }}
              resizeMode="contain"
            />
          )}
        </SafeAreaView>
      </Modal>
    </View>
  );
}
function Screen() {
  const [token, setToken] = useState(""),
    [ready, setReady] = useState(false),
    [me, setMe] = useState<Me | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [groups, setGroups] = useState<Group[]>([]),
    [group, setGroup] = useState<Group | null>(null),
    [jump, setJump] = useState<{ id: string; group: string; timestamp: number } | null>(null),
    [messages, setMessages] = useState<Message[]>([]),
    [drafts, setDrafts] = useState<Record<string, string>>({});
  const [uploads, setUploads] = useState<Record<string, Upload[]>>({}),
    [mentions, setMentions] = useState<Record<string, Mention[]>>({}),
    [mentionMembers, setMentionMembers] = useState<Member[] | null>(null);
  const [choices, setChoices] = useState<Group[] | null>(null),
    [selected, setSelected] = useState<Set<string>>(new Set()),
    [query, setQuery] = useState(""),
    [privacy, setPrivacy] = useState(false);
  const [workspace, setWorkspace] = useState(false);
  const [replies, setReplies] = useState<Record<string, Message | undefined>>(
    {},
  );
  const [original, setOriginal] = useState<Message | null>(null);
  const historyStart = useRef<number | null>(null);
  const [hasOlder, setHasOlder] = useState(false);
  const requestId = useRef<{ body: string; group: string; id: string } | null>(
      null,
    ),
    currentGroup = useRef(group?.id),
    scroll = useRef<ScrollViewInstance>(null),
    nearBottom = useRef(true);
  currentGroup.current = group?.id;
  const colorScheme = useColorScheme();
  async function request(
    path: string,
    data?: unknown,
    method = data ? "POST" : "GET",
    credential = token,
  ) {
    const base = new URL(SERVER);
    if (base.protocol !== "https:" && !__DEV__)
      throw new Error("Server must use HTTPS");
    const response = await fetch(base.origin + "/api" + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(credential ? { Authorization: "Bearer " + credential } : {}),
      },
      body: data ? JSON.stringify(data) : undefined,
    });
    if (response.status === 401) {
      await SecureStore.deleteItemAsync("bridge-token", TOKEN_STORE);
      setToken("");
      setMe(null);
      setGroups([]);
      setGroup(null);
      setMessages([]);
      setChoices(null);
    }
    return decodeResponse(response);
  }
  async function action(fn: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const choose = async () => {
    const result = await request("/groups/available");
    setChoices(result);
    setSelected(
      new Set(result.filter((g: Group) => g.allowed).map((g: Group) => g.id)),
    );
    setQuery("");
  };
  useEffect(() => {
    void SecureStore.getItemAsync("bridge-token", TOKEN_STORE)
      .then((t) => { if (t) setToken(t); })
      .catch(() => setError("Secure session storage is unavailable. Restart the app and try again."))
      .finally(() => setReady(true));
  }, []);
  useEffect(() => {
    if (!token) return;
    let alive = true;
    const tick = async () => {
      if (AppState.currentState !== "active") return;
      try {
        const m = await request("/me");
        if (!alive) return;
        setMe(m);
        if (m.linked) {
          const gs = await request("/groups");
          if (alive) setGroups(gs);
        }
      } catch (e) {
        if (alive) setError((e as Error).message);
      }
    };
    void tick();
    const timer = setInterval(() => void tick(), 3000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [token]);
  useEffect(() => {
    if (me?.linked && !groups.length)
      void choose().catch((e) => setError(e.message));
  }, [me?.linked]);
  useEffect(() => {
    setMessages([]);
    historyStart.current = jump && jump.group === group?.id ? jump.timestamp : null;
    setHasOlder(!!jump && jump.group === group?.id);
    if (!group) return;
    let alive = true;
    const id = group.id;
    const tick = async () => {
      if (AppState.currentState !== "active") return;
      const start = historyStart.current;
      try {
        const ms = await request(
          "/messages?group=" +
            encodeURIComponent(id) +
            (historyStart.current ? "&since=" + historyStart.current : ""),
        );
        if (alive && start === historyStart.current) {
          if (!historyStart.current) setHasOlder(ms.length === 200);
          historyStart.current = ms[0]?.timestamp ?? historyStart.current;
          setMessages(ms);
        }
      } catch (e) {
        if (alive) {
          setMessages([]);
          setError((e as Error).message);
        }
      }
    };
    void tick();
    const timer = setInterval(() => void tick(), 3000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [group?.id, token, jump?.id]);
  useEffect(() => {
    const timer = setInterval(
      () =>
        setMessages((ms) =>
          ms.filter((m) => !m.expires || m.expires > Date.now()),
        ),
      1000,
    );
    return () => clearInterval(timer);
  }, []);
  async function connect() {
    let credential = token;
    if (!credential) {
      const result = await request("/session", { consent: true, native: true });
      credential = result.token;
      await SecureStore.setItemAsync("bridge-token", credential, TOKEN_STORE);
      setToken(credential);
    }
    await request("/link", { consent: true }, "POST", credential);
    setMe(await request("/me", undefined, "GET", credential));
  }
  async function endSession() {
    await request("/logout", {});
    await SecureStore.deleteItemAsync("bridge-token", TOKEN_STORE);
    setToken("");
    setMe(null);
    setGroup(null);
    setMessages([]);
    setGroups([]);
    setChoices(null);
  }
  async function pickFiles() {
    if (!group) return;
    const id = group.id,
      result = await DocumentPicker.getDocumentAsync({
        multiple: true,
        copyToCacheDirectory: true,
      });
    if (result.canceled) return;
    const files = result.assets;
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
        try { uploaded = JSON.parse(response.body); } catch {}
        if (response.status !== 200)
          throw Error(typeof uploaded?.error === "string" ? uploaded.error : "Coslack could not upload this file. Try again shortly.");
        if (!uploaded?.id || typeof uploaded.name !== "string")
          throw Error("Coslack returned an unexpected upload response. Try again shortly.");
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
    const result = await request("/direct", { recipient });
    const gs = await request("/groups");
    setGroups(gs);
    setGroup(gs.find((g: Group) => g.id === result.id) ?? null);
  }
  async function send() {
    if (!group) return;
    const id = group.id,
      body = drafts[id] ?? "";
    if (!body.trim() && !uploads[id]?.length) return;
    const contentKey = JSON.stringify([
      body,
      uploads[id]?.map((f) => f.id),
      mentions[id],
      replies[id]?.id,
    ]);
    const previous = requestId.current;
    const send =
      previous?.body === contentKey && previous.group === id
        ? previous
        : { body: contentKey, group: id, id: Crypto.randomUUID() };
    requestId.current = send;
    await request("/messages", {
      group: id,
      body,
      requestId: send.id,
      uploads: uploads[id]?.map((f) => f.id),
      mentions: mentions[id],
      replyTo: replies[id]?.id,
    });
    setReplies((r) => ({ ...r, [id]: undefined }));
    setUploads((u) => ({ ...u, [id]: [] }));
    setMentions((m) => ({ ...m, [id]: [] }));
    requestId.current = null;
    setDrafts((d) => ({ ...d, [id]: "" }));
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const ms = await request(
      "/messages?group=" +
        encodeURIComponent(id) +
        (historyStart.current ? "&since=" + historyStart.current : ""),
    );
    if (currentGroup.current === id) setMessages(ms);
  }
  return (
    <SafeAreaView style={s.safe}>
      <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
      <KeyboardAvoidingView
        style={s.fill}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={s.header}>
          <CosignMark size={23} />
          <Body style={s.brand}>
            Coslack
          </Body>
          <View style={s.fill} />
          {me?.linked && (
            <Button
              quiet
              small
              title="Workspace"
              onPress={() => setWorkspace(true)}
            />
          )}
          {me?.linked && (
            <Button
              quiet
              small
              title="End session"
              onPress={() =>
                Alert.alert(
                  "End this session?",
                  "You will need to link Signal again. Revoke the device in Signal’s settings to remove its key.",
                  [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "End session",
                      style: "destructive",
                      onPress: () => void action(endSession),
                    },
                  ],
                )
              }
            />
          )}
        </View>
        {!!error && (
          <View style={s.error}>
            <Body style={s.errorText} accessibilityRole="alert">
              {error}
            </Body>
            <Button quiet small title="Dismiss" onPress={() => setError("")} />
          </View>
        )}
        {!ready ? (
          <View style={s.center}>
            <CosignLoader size={32} />
          </View>
        ) : !me?.linked ? (
          <ScrollView contentContainerStyle={s.connect}>
            <CosignMark size={48} />
            <Body accessibilityRole="header" style={s.title}>
              {me?.link?.status === "waiting"
                ? "Link this device"
                : "Connect Signal"}
            </Body>
            {me?.link?.status === "waiting" ? (
              <>
                <View style={s.qrFrame}>
                  <Image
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
                  If Signal is on this phone, display a screenshot of this QR
                  code on another screen.
                </Body>
              </>
            ) : (
              <>
                <Body style={[s.copy, { textAlign: "center" }]}>
                  Bring the Signal chats you choose into Coslack.
                </Body>
                <Button
                  title={
                    me?.link?.status === "error"
                      ? "Generate a new QR code"
                      : "Connect Signal"
                  }
                  busy={busy}
                  onPress={() => void action(connect)}
                  style={s.connectButton}
                />
                <Body style={s.note}>No separate account or password.</Body>
              </>
            )}
            {me?.link?.error && (
              <Body style={s.errorText}>{me.link.error}</Body>
            )}
            <View style={s.privacy}>
              <Button
                quiet
                small
                title="How your messages are handled"
                expanded={privacy}
                onPress={() => setPrivacy(!privacy)}
              />
              {privacy && (
                <Body style={s.note}>
                  Connecting lets this server act as a linked Signal device and
                  decrypt incoming messages. Messages and files from selected
                  channels and DMs with their members are saved. Signal
                  temporarily downloads attachments before filtering; other
                  attachments are deleted after processing. Each device keeps a
                  private session. Revoke access in Signal’s Linked devices
                  settings.
                </Body>
              )}
            </View>
          </ScrollView>
        ) : choices ? (
          <>
            <View style={s.pageHeading}>
              <Body accessibilityRole="header" style={s.title}>
                Choose your chats
              </Body>
              {groups.length > 0 && (
                <Button
                  quiet
                  title="Cancel"
                  onPress={() => {
                    setChoices(null);
                    setQuery("");
                  }}
                />
              )}
            </View>
            <View style={s.search}>
              <TextField
                label="Search Signal chats"
                labelHidden
                appearance="search"
                placeholder="Search chats"
                value={query}
                onChangeText={setQuery}
              />
            </View>
            <ScrollView contentContainerStyle={s.choiceList}>
              {choices
                .filter((g) =>
                  g.name.toLowerCase().includes(query.toLowerCase()),
                )
                .map((g) => (
                  <Button
                    key={g.id}
                    title={g.name}
                    row
                    selected={selected.has(g.id)}
                    onPress={() =>
                      setSelected((old) => {
                        const next = new Set(old);
                        next.has(g.id) ? next.delete(g.id) : next.add(g.id);
                        return next;
                      })
                    }
                    style={s.chatRow}
                  >
                    <GroupIcon person={g.kind === "direct"} name={g.name} identity={g.id} src={g.avatar} token={token} />
                    <Body style={s.rowTitle}>
                      {g.kind === "direct" ? "" : "# "}
                      {g.name}
                    </Body>
                    <Body style={{ fontSize: 10, color: colors.muted }}>
                      {g.kind === "direct" ? "Direct message" : "Channel"}
                    </Body>
                    <View style={[s.check, selected.has(g.id) && s.checked]}>
                      {selected.has(g.id) && <Body style={s.checkMark}>✓</Body>}
                    </View>
                  </Button>
                ))}
              {!choices.length && (
                <Body style={s.note}>
                  No Signal groups found yet. They may take a moment to sync.
                </Body>
              )}
            </ScrollView>
            <View style={s.selectionFooter}>
              <Body style={s.note}>{selected.size} selected</Body>
              <Button
                title="Open inbox"
                busy={busy}
                onPress={() =>
                  void action(async () => {
                    await request("/groups", { ids: [...selected] }, "PUT");
                    setGroups(await request("/groups"));
                    setChoices(null);
                    setGroup(null);
                    setQuery("");
                  })
                }
              />
            </View>
          </>
        ) : !group ? (
          <>
            <View style={s.pageHeading}>
              <Body accessibilityRole="header" style={s.title}>
                Chats
              </Body>
              <Button
                quiet
                title="Choose chats"
                onPress={() => void action(choose)}
              />
            </View>
            <View style={s.search}>
              <TextField
                label="Search chats"
                labelHidden
                appearance="search"
                placeholder="Search chats"
                value={query}
                onChangeText={setQuery}
              />
            </View>
            <ScrollView>
              {groups
                .filter((g) =>
                  g.name.toLowerCase().includes(query.toLowerCase()),
                )
                .map((g) => (
                  <Button
                    key={g.id}
                    title={g.name}
                    row
                    onPress={() => {
                      setGroup(g);
                      setJump(null);
                      nearBottom.current = true;
                    }}
                    style={s.chatRow}
                  >
                    <GroupIcon person={g.kind === "direct"} name={g.name} identity={g.id} src={g.avatar} token={token} />
                    <View style={s.rowCopy}>
                      <Body style={s.rowTitle}>{g.name}</Body>
                      <Body numberOfLines={1} style={s.preview}>
                        {g.preview || "No messages yet"}
                      </Body>
                    </View>
                    {!!g.updated && (
                      <Body style={s.time}>
                        {new Date(g.updated).toLocaleTimeString([], {
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                      </Body>
                    )}
                  </Button>
                ))}
            </ScrollView>
            <View style={s.footer}>
              <Body style={s.note}>Connected to Signal</Body>
            </View>
          </>
        ) : (
          <>
            <View style={s.roomHeader}>
              <Button quiet back title="Chats" onPress={() => setGroup(null)} />
              <Body
                accessibilityRole="header"
                numberOfLines={1}
                style={s.roomTitle}
              >
                {group.name}
              </Body>
            </View>
            <ScrollView
              ref={scroll}
              style={s.fill}
              contentContainerStyle={s.messages}
              keyboardDismissMode="interactive"
              onScroll={(e) => {
                const n = e.nativeEvent;
                nearBottom.current =
                  n.contentSize.height -
                    n.contentOffset.y -
                    n.layoutMeasurement.height <
                  100;
              }}
              scrollEventThrottle={100}
              onContentSizeChange={() => {
                if (nearBottom.current)
                  scroll.current?.scrollToEnd({ animated: false });
              }}
            >
              {hasOlder && (
                <Button
                  title="Load older messages"
                  secondary
                  small
                  disabled={busy}
                  onPress={() =>
                    void action(async () => {
                      const first = messages[0],
                        id = group.id;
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
              {!messages.length && (
                <View style={s.empty}>
                  <Body>No messages yet</Body>
                  <Body style={s.note}>
                    New messages from this chat will appear here.
                  </Body>
                </View>
              )}
              {messages.map((m) => (
                <Animated.View key={m.id} entering={FadeInDown.duration(180).reduceMotion(ReduceMotion.System)} layout={LinearTransition.duration(160).reduceMotion(ReduceMotion.System)} style={[s.message, jump?.id === m.id && s.messageFocused]} onLayout={(event) => {
                  if (jump?.id !== m.id) return;
                  nearBottom.current = false;
                  scroll.current?.scrollTo({ y: Math.max(0, event.nativeEvent.layout.y - 120), animated: true });
                }}>
                  <View style={s.meta}>
                    <GroupIcon person name={m.senderName} identity={m.sender} src={m.senderAvatar} token={token} />
                    <Body style={s.sender}>
                      {m.outgoing ? "You" : (m.senderName ?? "Signal member")}
                    </Body>
                    <Body style={s.time}>
                      {new Date(m.timestamp).toLocaleTimeString([], {
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                      {m.expires ? " · Disappearing" : ""}
                    </Body>
                  </View>
                  {m.quote && (
                    <Button
                      quiet
                      title={
                        "Replying to " + m.quote.name + ": " + m.quote.body
                      }
                      disabled={!m.quote.id}
                      onPress={() =>
                        void action(async () =>
                          setOriginal(await request("/message/" + m.quote!.id)),
                        )
                      }
                    />
                  )}
                  {m.photos?.length ? (
                    <NativePhotos photos={m.photos} token={token} />
                  ) : null}
                  <MessageContent
                    message={m}
                    token={token}
                    server={SERVER}
                    onError={setError}
                    onPerson={(id) => void action(() => openDirect(id))}
                  />
                  <NativeMessageActions
                    message={m}
                    request={request}
                    onReply={() => setReplies((r) => ({ ...r, [group.id]: m }))}
                    onRefresh={async () => {
                      const id = group.id;
                      const ms = await request(
                        "/messages?group=" +
                          encodeURIComponent(id) +
                          (historyStart.current
                            ? "&since=" + historyStart.current
                            : ""),
                      );
                      if (currentGroup.current === id) setMessages(ms);
                    }}
                  />
                </Animated.View>
              ))}
            </ScrollView>
            <View style={{ paddingHorizontal: 12, gap: 4 }}>
              {uploads[group.id]?.map((f) => (
                <View
                  key={f.id}
                  style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
                >
                  <Body style={{ fontSize: 12, flex: 1 }} numberOfLines={1}>
                    {f.name}
                  </Body>
                  <Button
                    title="Remove"
                    quiet
                    small
                    disabled={busy}
                    onPress={() => {
                      setUploads((u) => ({
                        ...u,
                        [group.id]: (u[group.id] ?? []).filter(
                          (x) => x.id !== f.id,
                        ),
                      }));
                      void request(
                        "/uploads/" + f.id,
                        undefined,
                        "DELETE",
                      ).catch(() => {});
                    }}
                  />
                </View>
              ))}
            </View>
            <View
              style={{ flexDirection: "row", paddingHorizontal: 12, gap: 8 }}
            >
              <Button
                title="Attach file"
                quiet
                small
                disabled={busy}
                onPress={() => void action(pickFiles)}
              ><Body style={s.composerAction}>＋</Body></Button>
              <Button
                title="@ Mention"
                quiet
                small
                disabled={busy || group.kind === "direct"}
                onPress={() =>
                  void action(async () =>
                    setMentionMembers(
                      await request(
                        "/members?group=" + encodeURIComponent(group.id),
                      ),
                    ),
                  )
                }
              ><Body style={s.composerAction}>@</Body></Button>
            </View>
            <Modal
              visible={!!mentionMembers}
              animationType="slide"
              presentationStyle="pageSheet"
              onRequestClose={() => setMentionMembers(null)}
            >
              <SafeAreaView style={{ flex: 1, padding: 20 }}>
                <Button
                  title="Close"
                  quiet
                  onPress={() => setMentionMembers(null)}
                />
                <ScrollView>
                  {mentionMembers?.map((m) => (
                    <Button
                      key={m.id}
                      title={m.name}
                      row
                      onPress={() => {
                        const body = drafts[group.id] ?? "",
                          prefix =
                            body + (body && !body.endsWith(" ") ? " " : ""),
                          label = "@" + m.name;
                        setDrafts((d) => ({
                          ...d,
                          [group.id]: prefix + label + " ",
                        }));
                        setMentions((r) => ({
                          ...r,
                          [group.id]: [
                            ...(r[group.id] ?? []),
                            {
                              start: prefix.length,
                              length: label.length,
                              recipient: m.id,
                            },
                          ],
                        }));
                        setMentionMembers(null);
                      }}
                    />
                  ))}
                </ScrollView>
              </SafeAreaView>
            </Modal>
            {replies[group.id] && (
              <View style={{ paddingHorizontal: 20, gap: 4 }}>
                <Body>Replying to {replies[group.id]!.senderName}</Body>
                <Body numberOfLines={2}>{replies[group.id]!.body}</Body>
                <Button
                  small
                  quiet
                  title="Cancel reply"
                  onPress={() =>
                    setReplies((r) => ({ ...r, [group.id]: undefined }))
                  }
                />
              </View>
            )}
            <View style={s.composer}>
              <View style={s.fill}>
                <TextField
                  label="Message"
                  labelHidden
                  appearance="message"
                  multiline
                  value={drafts[group.id] ?? ""}
                  onChangeText={(text) => {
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
                  placeholder="Message"
                  maxLength={10000}
                />
              </View>
              <Button
                title="Send"
                busy={busy}
                disabled={
                  !(drafts[group.id] ?? "").trim() && !uploads[group.id]?.length
                }
                onPress={() => void action(send)}
              />
            </View>
          </>
        )}
        <Modal
          visible={workspace && !!me?.linked}
          animationType="slide"
          onRequestClose={() => setWorkspace(false)}
        >
          {workspace && (
            <NativeWorkspace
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
                const target = groups.find((candidate) => candidate.id === message.groupId);
                if (!target) { setError("That conversation is no longer available."); return; }
                nearBottom.current = false;
                setJump({ id: message.id, group: message.groupId, timestamp: message.timestamp });
                setGroup(target);
                setWorkspace(false);
              }}
            />
          )}
        </Modal>
        <Modal
          visible={!!original}
          presentationStyle="pageSheet"
          onRequestClose={() => setOriginal(null)}
        >
          <SafeAreaView style={{ flex: 1, padding: 20, gap: 12 }}>
            <Button
              title="Close original message"
              quiet
              onPress={() => setOriginal(null)}
            />
            {original && (
              <ScrollView>
                <Body>
                  {original.senderName} -{" "}
                  {new Date(original.timestamp).toLocaleString()}
                </Body>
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
          </SafeAreaView>
        </Modal>
      </KeyboardAvoidingView>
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
  composerAction: { fontFamily: "GeistMedium", fontSize: 20, color: colors.mutedStrong },
  brandDetail: {
    fontSize: 14,
    color: colors.muted,
    fontFamily: "Geist",
    letterSpacing: 0,
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  connect: {
    paddingHorizontal: 24,
    paddingTop: 72,
    paddingBottom: 32,
    alignItems: "center",
    gap: 18,
  },
  title: {
    fontFamily: "GeistMedium",
    fontSize: 22,
    lineHeight: 29,
    letterSpacing: -0.5,
  },
  copy: { fontSize: 14, lineHeight: 23, color: colors.mutedStrong },
  note: { fontSize: 12, lineHeight: 19, color: colors.muted },
  connectButton: { width: 240, marginTop: 10 },
  privacy: {
    width: "100%",
    borderTopWidth: 1,
    borderColor: colors.line,
    paddingTop: 20,
    marginTop: 18,
    alignItems: "center",
    gap: 12,
  },
  qrFrame: {
    backgroundColor: colors.background,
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
  search: { paddingHorizontal: 20, paddingBottom: 20 },
  choiceList: { paddingHorizontal: 20 },
  chatRow: { minHeight: 82, paddingHorizontal: 20, gap: 12, borderRadius: 0 },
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
    height: 62,
    borderBottomWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 20,
  },
  roomTitle: { fontFamily: "GeistMedium", fontSize: 15, flex: 1 },
  messages: { paddingHorizontal: 16, paddingVertical: 18, gap: 4 },
  message: { width: "100%", alignSelf: "stretch", paddingVertical: 9, paddingHorizontal: 8, borderRadius: 10 },
  messageFocused: { backgroundColor: colors.accentSubtle, borderLeftWidth: 2, borderLeftColor: colors.accent },
  outgoing: {
    alignSelf: "flex-end",
    backgroundColor: colors.surface,
    borderRadius: 8,
    padding: 14,
  },
  meta: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    alignItems: "center",
    marginBottom: 6,
  },
  sender: { fontFamily: "GeistSemibold", fontSize: 14 },
  messageText: { fontSize: 15, lineHeight: 23 },
  empty: { alignItems: "center", paddingVertical: 40, gap: 10 },
  composer: {
    margin: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    borderRadius: 8,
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
  if (!fonts && !error) return null;
  return (
    <SafeAreaProvider>
      <Screen />
    </SafeAreaProvider>
  );
}
