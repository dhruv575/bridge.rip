import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  Image,
  KeyboardAvoidingView,
  Platform,
  AppState,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import { StatusBar } from "expo-status-bar";
type Group = { id: string; name: string; allowed?: boolean };
type Message = {
  id: string;
  sender: string;
  body: string;
  timestamp: number;
  outgoing: number;
  expires: number | null;
};
function Screen() {
  const [url, setUrl] = useState(""),
    [token, setToken] = useState(""),
    [name, setName] = useState(""),
    [password, setPassword] = useState("");
  const [me, setMe] = useState<any>(null),
    [groups, setGroups] = useState<Group[]>([]),
    [group, setGroup] = useState<Group | null>(null),
    [messages, setMessages] = useState<Message[]>([]);
  const [body, setBody] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [consent, setConsent] = useState(false);
  const [candidates, setCandidates] = useState<Group[] | null>(null);
  async function request(
    path: string,
    data?: unknown,
    method = data ? "POST" : "GET",
    credential = token,
  ) {
    const base = new URL(url);
    if (base.protocol !== "https:" && !(__DEV__ && base.protocol === "http:"))
      throw new Error("Use an HTTPS server URL");
    const response = await fetch(base.origin + "/api" + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(credential ? { Authorization: "Bearer " + credential } : {}),
      },
      body: data ? JSON.stringify(data) : undefined,
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Request failed");
    return result;
  }
  async function action(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void Promise.all([
      SecureStore.getItemAsync("bridge-url"),
      SecureStore.getItemAsync("bridge-token"),
    ]).then(([u, t]) => {
      if (u) setUrl(u);
      if (t) setToken(t);
    });
  }, []);
  useEffect(() => {
    if (!token || !url) return;
    let stopped = false;
    const tick = async () => {
      if (AppState.currentState !== "active") return;
      try {
        const m = await request("/me");
        if (stopped) return;
        setMe(m);
        if (m.linked) {
          const gs = await request("/groups");
          if (!stopped) setGroups(gs);
        }
      } catch (e) {
        if (!stopped) setError((e as Error).message);
      }
    };
    void tick();
    const timer = setInterval(() => void tick(), 6000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [token, url]);
  useEffect(() => {
    setMessages([]);
    if (!group) return;
    let stopped = false;
    const tick = async () => {
      if (AppState.currentState !== "active") return;
      try {
        const ms = await request(
          "/messages?group=" + encodeURIComponent(group.id),
        );
        if (!stopped) setMessages(ms);
      } catch (e) {
        if (!stopped) {
          setMessages([]);
          setError((e as Error).message);
        }
      }
    };
    void tick();
    const timer = setInterval(() => void tick(), 4000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [group?.id, token]);
  useEffect(() => {
    const timer = setInterval(
      () =>
        setMessages((m) =>
          m.filter((x) => !x.expires || x.expires > Date.now()),
        ),
      1000,
    );
    return () => clearInterval(timer);
  }, []);
  const button = (title: string, onPress: () => void, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || busy}
      style={[s.button, (disabled || busy) && { opacity: 0.5 }]}
      onPress={onPress}
    >
      <Text style={s.buttonText}>{title}</Text>
    </Pressable>
  );
  return (
    <SafeAreaView style={s.safe}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        style={s.fill}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={s.header}>
          <Text style={s.logo}>
            ◈ cosign <Text style={s.sub}>bridge</Text>
          </Text>
          {token &&
            button(
              "Sign out",
              () =>
                void action(async () => {
                  await request("/logout", {});
                  await SecureStore.deleteItemAsync("bridge-token");
                  setToken("");
                  setMe(null);
                  setGroup(null);
                  setGroups([]);
                  setMessages([]);
                }),
            )}
        </View>
        {!!error && (
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
        )}
        {!token ? (
          <ScrollView contentContainerStyle={s.content}>
            <Text style={s.eyebrow}>A LITTLE LESS NOISE</Text>
            <Text style={s.title}>Your people.{"\n"}One quiet place.</Text>
            <Text style={s.copy}>Your community’s Signal chats, together.</Text>
            <TextInput
              style={s.input}
              accessibilityLabel="Server URL"
              placeholder="https://your-bridge.up.railway.app"
              autoCapitalize="none"
              value={url}
              onChangeText={setUrl}
            />
            <TextInput
              style={s.input}
              accessibilityLabel="Username"
              placeholder="Username"
              autoCapitalize="none"
              value={name}
              onChangeText={setName}
            />
            <TextInput
              style={s.input}
              accessibilityLabel="Password"
              placeholder="Password"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
            {button(
              "Enter your space →",
              () =>
                void action(async () => {
                  const r = await request("/login", {
                    name,
                    password,
                    native: true,
                  });
                  await SecureStore.setItemAsync("bridge-url", url);
                  await SecureStore.setItemAsync("bridge-token", r.token);
                  setPassword("");
                  setToken(r.token);
                }),
              !url || !name || !password,
            )}
          </ScrollView>
        ) : !me ? (
          <View style={s.content}>
            <Text>Connecting…</Text>
          </View>
        ) : !me.linked ? (
          <ScrollView contentContainerStyle={s.content}>
            <Text style={s.title}>Bring your people along.</Text>
            <Text style={s.copy}>
              The hosted bridge holds a Signal linked-device key and can decrypt
              incoming account messages. Only approved group text is saved by
              the app. Other chats are discarded; Signal’s local account
              metadata remains.
            </Text>
            {button(
              consent ? "✓ I understand" : "I understand and consent",
              () => setConsent(!consent),
            )}
            {me.link?.qr ? (
              <>
                <Image
                  accessibilityLabel="Signal linking QR"
                  source={{ uri: me.link.qr }}
                  style={s.qr}
                />
                <Text style={s.copy}>
                  Scan using Signal → Settings → Linked devices. If Signal is on
                  this phone, open the bridge on a computer to display the QR.
                </Text>
              </>
            ) : (
              button(
                "Generate linking QR",
                () =>
                  void action(async () => {
                    await request("/link", { consent: true });
                    setMe(await request("/me"));
                  }),
                !consent,
              )
            )}
            <Text style={s.copy}>
              Text-only preview. No calls, attachments, reactions, history
              import, or background push notifications.
            </Text>
          </ScrollView>
        ) : candidates ? (
          <ScrollView contentContainerStyle={s.content}>
            {button("Back", () => setCandidates(null))}
            <Text style={s.title}>Community groups</Text>
            {candidates.map((g) => (
              <View key={g.id} style={s.row}>
                <Text style={s.groupName}>{g.name}</Text>
                {button(
                  g.allowed ? "Remove" : "Approve",
                  () =>
                    void action(async () => {
                      await request(
                        "/admin/groups",
                        { id: g.id, enabled: !g.allowed },
                        "PUT",
                      );
                      setCandidates(await request("/admin/groups"));
                    }),
                )}
              </View>
            ))}
          </ScrollView>
        ) : !group ? (
          <ScrollView contentContainerStyle={s.content}>
            <Text style={s.title}>Your conversations</Text>
            {me.admin &&
              button(
                "Manage groups",
                () =>
                  void action(async () =>
                    setCandidates(await request("/admin/groups")),
                  ),
              )}
            {groups.length === 0 && (
              <Text style={s.copy}>
                Approved groups will appear here. New messages arrive after
                approval.
              </Text>
            )}
            {groups.map((g) => (
              <Pressable
                accessibilityRole="button"
                key={g.id}
                style={s.row}
                onPress={() => setGroup(g)}
              >
                <Text style={s.groupName}>{g.name}</Text>
                <Text>↗</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : (
          <>
            <View style={s.roomHeader}>
              {button("← Chats", () => {
                setGroup(null);
                setBody("");
              })}
              <Text style={s.groupName}>{group.name}</Text>
            </View>
            <ScrollView style={s.fill} contentContainerStyle={s.content}>
              {!messages.length && (
                <Text style={s.copy}>New messages will appear here.</Text>
              )}
              {messages.map((m) => (
                <View
                  key={m.id}
                  style={[
                    s.bubble,
                    m.outgoing
                      ? { backgroundColor: "#e0ead5", alignSelf: "flex-end" }
                      : {},
                  ]}
                >
                  <Text style={s.meta}>
                    {m.outgoing ? "You" : m.sender.slice(0, 12)} ·{" "}
                    {new Date(m.timestamp).toLocaleTimeString()}
                    {m.expires ? " · Disappearing" : ""}
                  </Text>
                  <Text selectable style={s.message}>
                    {m.body}
                  </Text>
                </View>
              ))}
            </ScrollView>
            <View style={s.composer}>
              <TextInput
                style={s.input}
                accessibilityLabel="Message"
                value={body}
                onChangeText={setBody}
                placeholder="A message for your people…"
                multiline
                maxLength={10000}
              />
              {button(
                "Send ↗",
                () =>
                  void action(async () => {
                    const id = Crypto.randomUUID();
                    await request("/messages", {
                      group: group.id,
                      body,
                      requestId: id,
                    });
                    setBody("");
                    setMessages(
                      await request(
                        "/messages?group=" + encodeURIComponent(group.id),
                      ),
                    );
                  }),
                !body.trim(),
              )}
            </View>
          </>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#faf9f6" },
  fill: { flex: 1 },
  header: {
    padding: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderColor: "#e1e5d9",
  },
  logo: { fontSize: 23, fontWeight: "600", color: "#304f3b" },
  sub: { fontSize: 14, fontWeight: "400", color: "#7c857c" },
  content: { padding: 24, gap: 18 },
  eyebrow: { fontSize: 10, letterSpacing: 2, color: "#819275", marginTop: 40 },
  title: {
    fontFamily: Platform.OS === "ios" ? "Georgia" : "serif",
    fontSize: 36,
    color: "#283b34",
  },
  copy: { fontSize: 14, lineHeight: 23, color: "#758074" },
  input: {
    padding: 15,
    borderWidth: 1,
    borderColor: "#dce1d9",
    borderRadius: 10,
    backgroundColor: "white",
    fontSize: 15,
  },
  button: {
    paddingVertical: 12,
    paddingHorizontal: 15,
    backgroundColor: "#304f3b",
    borderRadius: 9,
    alignItems: "center",
  },
  buttonText: { color: "white", fontSize: 12 },
  error: { padding: 14, color: "#964833", backgroundColor: "#f8eae4" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderColor: "#e1e5d9",
  },
  groupName: { fontSize: 16, color: "#304f3b", flexShrink: 1 },
  qr: { width: 280, height: 280, alignSelf: "center" },
  roomHeader: {
    padding: 15,
    flexDirection: "row",
    alignItems: "center",
    gap: 15,
  },
  bubble: {
    padding: 15,
    backgroundColor: "#eef1e7",
    borderRadius: 12,
    maxWidth: "95%",
    alignSelf: "flex-start",
  },
  meta: { fontSize: 10, color: "#758074", marginBottom: 6 },
  message: { fontSize: 15, lineHeight: 23, color: "#283b34" },
  composer: { padding: 15, gap: 8 },
});
export default function App() {
  return (
    <SafeAreaProvider>
      <Screen />
    </SafeAreaProvider>
  );
}
