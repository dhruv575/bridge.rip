import React, { useEffect, useState } from "react";
import { Modal, ScrollView, StyleSheet, View } from "react-native";
import * as Haptics from "expo-haptics";
import { SafeAreaView } from "react-native-safe-area-context";
import { Body, Button, TextField } from "../vendor/cosign-ui/src/native";
import { colors } from "../vendor/cosign-ui/src/native/tokens";
import { CosignLoader } from "../vendor/cosign-ui/src/native/CosignLoader";
import { MessageContent } from "./MessageContent";
export function NativeWorkspace({
  request,
  token,
  server,
  onClose,
  onDM,
  onJump,
}: {
  request: (path: string, data?: unknown, method?: string) => Promise<any>;
  token: string;
  server: string;
  onClose: () => void;
  onDM: (id: string) => void;
  onJump: (message: { id: string; groupId: string; timestamp: number }) => void;
}) {
  const [view, setView] = useState("Search"),
    [query, setQuery] = useState(""),
    [person, setPerson] = useState(""),
    [offset, setOffset] = useState(0),
    [days, setDays] = useState(1),
    [data, setData] = useState<any>(null),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0),
    [answer, setAnswer] = useState<any>(null),
    [settings, setSettings] = useState<any>(null),
    [busy, setBusy] = useState(false),
    [source, setSource] = useState<any>(null);
  async function act(fn: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await fn();
      setRevision((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    setData(null);
    setAnswer(null);
    setOffset(0);
  }, [view, query, person, days]);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      const route =
        view === "Search"
          ? "/search?q=" + encodeURIComponent(query) + "&offset=" + offset
          : view === "Catch up"
            ? "/catch-up?days=" + days
            : view === "People"
              ? person
                ? "/people/" + encodeURIComponent(person)
                : "/people?q=" + encodeURIComponent(query)
              : view === "Follow-ups"
                ? "/saved"
                : view === "Library"
                  ? "/library?q=" +
                    encodeURIComponent(query) +
                    "&offset=" +
                    offset
                  : "/ai/settings";
      void request(route)
        .then((x) => active && setData(x))
        .catch((e) => active && setError(e.message));
      void request("/ai/settings")
        .then((x) => active && setSettings(x))
        .catch(() => {});
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [view, query, person, days, offset, revision]);
  useEffect(() => {
    const timer = setInterval(() => {
      setRevision((n) => n + 1);
      if (answer?.id)
        void request("/ai/results/" + answer.id).catch(() => setAnswer(null));
      if (source)
        void request("/message/" + source.id)
          .then(setSource)
          .catch(() => setSource(null));
    }, 5000);
    return () => clearInterval(timer);
  }, [answer?.id, source?.id]);
  const open = (id: string) =>
    void act(async () => setSource(await request("/message/" + id)));
  const messages =
    Array.isArray(data) && view === "Follow-ups"
      ? data
      : (data?.messages ?? []);
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Button quiet back title="Chats" onPress={onClose} />
        {view !== "Search" && <Body accessibilityRole="header" style={styles.title}>{view}</Body>}
        <View style={{ flex: 1 }} />
      </View>
      {["Search", "Library", "People"].includes(view) && !person && (
        <View style={styles.search}><TextField label="Search" labelHidden appearance="search" placeholder={view === "Search" ? "Search messages" : `Search ${view.toLowerCase()}`} value={query} onChangeText={setQuery}/></View>
      )}
      {!!error && <Body accessibilityRole="alert" style={styles.error}>{error}</Body>}
      <ScrollView contentContainerStyle={styles.content} keyboardDismissMode="interactive">
        {data === null && !error && <View style={styles.loading}><CosignLoader size={28}/></View>}
        {view === "Catch up" && (
          <>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {[1, 7, 30].map((d) => (
                <Button
                  key={d}
                  small
                  quiet
                  selected={days === d}
                  title={d === 1 ? "24 hours" : d + " days"}
                  onPress={() => setDays(d)}
                />
              ))}
            </View>
            {data?.due > 0 && <Body>{data.due} reminders due</Body>}
            <Button
              small
              title="Mark caught up"
              disabled={!data?.through || busy}
              onPress={() =>
                void act(async () => {
                  await request("/read", { through: data.through });
                  setAnswer(null);
                })
              }
            />
          </>
        )}
        {(view === "Search" ||
          view === "Catch up" ||
          (view === "People" && person)) && (
          <>
            <Button
              small
              title={settings?.enabled ? "Ask Luna" : "Enable Luna"}
              disabled={busy}
              onPress={() =>
                void act(async () => {
                  if (!settings?.enabled) {
                    await request("/ai/settings", { enabled: true }, "PUT");
                    return;
                  }
                  setAnswer(
                    await request("/ai/answer", {
                      kind:
                        view === "People"
                          ? "person"
                          : view === "Catch up"
                            ? "catch-up"
                            : "search",
                      q: query,
                      person: person || undefined,
                      days,
                    }),
                  );
                })
              }
            />
            <Body style={{ fontSize: 12, color: colors.muted }}>
              When enabled, asking Luna sends relevant message excerpts to
              OpenAI.
            </Body>
          </>
        )}
        {answer?.items?.map((item: any, i: number) => (
          <View key={i} style={{ gap: 6 }}>
            <Body>{item.text}</Body>
            {item.sourceIds.map((id: string, j: number) => (
              <Button
                key={id}
                quiet
                small
                title={"Source " + (j + 1)}
                onPress={() => open(id)}
              />
            ))}
          </View>
        ))}
        {view === "People" &&
          (person ? (
            <>
              <Body>{data?.name}</Body>
              <Button small title="All people" onPress={() => setPerson("")} />
              <Button
                small
                title="Message on Signal"
                onPress={() => onDM(person)}
              />
            </>
          ) : (
            Array.isArray(data) &&
            data.map((p: any) => (
              <Button
                key={p.id}
                row
                title={
                  p.name + " - " + p.channels.map((c: any) => c.name).join(", ")
                }
                onPress={() => setPerson(p.id)}
              />
            ))
          ))}
        {messages.map((m: any) => (
          <View key={m.id} style={styles.result}>
            <Body style={{ fontFamily: "GeistSemibold" }}>
              {m.senderName} - {m.groupName}
            </Body>
            <Body style={{ fontSize: 12, color: colors.muted }}>
              {new Date(m.timestamp).toLocaleString()}
            </Body>
            {m.quote && (
              <Button
                quiet
                small
                title={"Replying to " + m.quote.name + ": " + m.quote.body}
                disabled={!m.quote.id}
                onPress={() => open(m.quote.id)}
              />
            )}
            <MessageContent
              message={m}
              token={token}
              server={server}
              onError={setError}
              onPerson={(id) => {
                setSource(null);
                setPerson(id);
                setView("People");
              }}
            />
            <Button
              small
              quiet
              title="Jump to message"
              disabled={!m.groupId}
              onPress={() => onJump(m)}
            />
            {view === "Follow-ups" ? (
              <>
                <Body>
                  {m.state}
                  {m.due ? " - " + new Date(m.due).toLocaleString() : ""}
                </Body>
                {m.note && <Body>{m.note}</Body>}
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
                >
                  {["Tomorrow", "Waiting", "Done", "Remove"].map((label) => (
                    <Button
                      key={label}
                      small
                      quiet
                      title={label}
                      onPress={() =>
                        void act(async () => {
                          await request(
                            "/saved/" + m.id,
                            label === "Remove"
                              ? undefined
                              : {
                                  state:
                                    label === "Done"
                                      ? "done"
                                      : label === "Waiting"
                                        ? "waiting"
                                        : "saved",
                                  due:
                                    label === "Tomorrow"
                                      ? Date.now() + 86400000
                                      : m.due,
                                  note: m.note,
                                },
                            label === "Remove" ? "DELETE" : "PUT",
                          );
                        })
                      }
                    />
                  ))}
                </View>
              </>
            ) : (
              <Button
                small
                quiet
                title={m.saved ? "Saved" : "Save for later"}
                onPress={() =>
                  void act(async () => {
                    await request("/saved/" + m.id, { state: "saved" }, "PUT");
                  })
                }
              />
            )}
          </View>
        ))}
        {view === "Library" &&
          data?.items?.map((r: any) => (
            <View key={r.id} style={{ gap: 6 }}>
              <Body style={{ fontFamily: "GeistSemibold" }}>{r.title}</Body>
              <Body>{r.description || r.kind}</Body>
              {r.sources.slice(0, 3).map((s: any) => (
                <Button
                  key={s.id}
                  small
                  quiet
                  title={"Open in " + s.groupName + " - " + s.senderName}
                  onPress={() => open(s.id)}
                />
              ))}
            </View>
          ))}
        {view === "Settings" && (
          <>
            <Body>Luna: {settings?.model}</Body>
            <Button
              title={settings?.enabled ? "Disable Luna" : "Enable Luna"}
              onPress={() =>
                void act(async () => {
                  await request(
                    "/ai/settings",
                    { enabled: !settings?.enabled },
                    "PUT",
                  );
                  setAnswer(null);
                })
              }
            />
            <Body>
              Shared profile pictures are managed in the backend by stable
              Signal ID. Configure read-only MCP connections in Bridge on web or
              desktop.
            </Body>
          </>
        )}
        {["Search", "Library"].includes(view) && (
          <View style={{ flexDirection: "row", gap: 12 }}>
            <Button
              small
              title="Previous"
              disabled={!offset}
              onPress={() => setOffset(Math.max(0, offset - 50))}
            />
            <Button
              small
              title="Next"
              disabled={!data?.hasMore}
              onPress={() => setOffset(offset + 50)}
            />
          </View>
        )}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.nav} contentContainerStyle={styles.navContent}>
        {["Search", "Catch up", "People", "Follow-ups", "Library", "Settings"].map((v) => (
          <Button small pill quiet selected={view === v} key={v} title={v} style={[styles.navItem, view === v && styles.navSelected]} onPress={() => {
            void Haptics.selectionAsync();
            setView(v); setPerson(""); setQuery("");
          }}/>
        ))}
      </ScrollView>
      <Modal
        visible={!!source}
        presentationStyle="pageSheet"
        onRequestClose={() => setSource(null)}
      >
        <SafeAreaView style={{ flex: 1, padding: 20, gap: 12 }}>
          <Button quiet title="Close message" onPress={() => setSource(null)} />
          {source && (
            <ScrollView>
              <Body>
                {source.senderName} -{" "}
                {new Date(source.timestamp).toLocaleString()}
              </Body>
              <MessageContent
                message={source}
                token={token}
                server={server}
                onError={setError}
                onPerson={(id) => {
                  setSource(null);
                  setPerson(id);
                  setView("People");
                }}
              />
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { minHeight: 52, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderColor: colors.line },
  title: { fontFamily: "GeistSemibold", fontSize: 15 },
  search: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  error: { marginHorizontal: 16, padding: 10, color: colors.danger, backgroundColor: colors.surfaceSubtle, borderRadius: 8 },
  content: { gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 24 },
  loading: { alignItems: "center", paddingVertical: 48 },
  result: { gap: 7, borderWidth: 1, borderColor: colors.line, borderRadius: 11, padding: 13, backgroundColor: colors.background },
  nav: { flexGrow: 0, borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.background },
  navContent: { gap: 4, paddingHorizontal: 12, paddingVertical: 9 },
  navItem: { minHeight: 34, paddingHorizontal: 12 },
  navSelected: { backgroundColor: colors.surface },
});
