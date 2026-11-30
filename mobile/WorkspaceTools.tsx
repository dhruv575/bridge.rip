import {useRetainedRead} from "./useRetainedRead";
import { GlassMenu, MenuItem } from "./GlassMenu";
import { MediaGallery } from "./MediaGallery";
import { MediaPlayer } from "./MediaPlayer";
import { PrivateImage } from "./PrivateImage";
import { LoadingRows, EmptyState, AppSheet, ActionButton } from "./Ui";
import React, { useEffect, useState } from "react";
import { Modal, ScrollView, StyleSheet, View } from "react-native";
import * as Haptics from "expo-haptics";
import { SafeAreaView } from "react-native-safe-area-context";
import { Body, Button, TextField } from "../packages/ui/src/native";
import { colors } from "../packages/ui/src/native/tokens";
import { ActivityIndicator } from "react-native";
import { MessageContent } from "./MessageContent";
import { nativeSecret } from "./vault";
import { NotificationPreferences } from "./NotificationPreferences";
export function NativeWorkspace({
  request,
  account,
  initialView = "Library",
  onSignOut,
  token,
  server,
  onClose,
  onDM,
  onJump,
}: {
  initialView?: string;
  account: string;
  onSignOut: () => void;
  request: (path: string, data?: unknown, method?: string) => Promise<any>;
  token: string;
  server: string;
  onClose: () => void;
  onDM: (id: string) => void;
  onJump: (message: { id: string; groupId: string; timestamp: number }) => void;
}) {
  const [more, setMore] = useState(false);
  const [view, setView] = useState(initialView),
    [recovery, setRecovery] = useState(""),
    [query, setQuery] = useState(""),
    [person, setPerson] = useState(""),
    [offset, setOffset] = useState(0),
    [days, setDays] = useState(1),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0),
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
    setOffset(0);
  }, [view, query, person, days]);
  const route = view === "Search" ? "/search?q=" + encodeURIComponent(query) + "&offset=" + offset
    : view === "Catch up" ? "/catch-up?days=" + days
    : view === "People" ? person ? "/people/" + encodeURIComponent(person) : "/people?q=" + encodeURIComponent(query)
    : view === "Follow-ups" ? "/saved"
    : view === "Library" ? "/library?q=" + encodeURIComponent(query) + "&offset=" + offset : "/me";
  const {data,stale,pending,error:readError}=useRetainedRead<any>(token+":"+view+":"+person+":"+days,route,
    ()=>view==="Search"&&!query.trim()?Promise.resolve({messages:[]}):request(route),revision);
  const open = (id: string) =>
    void act(async () => setSource(await request("/message/" + id)));
  const messages =
    Array.isArray(data) && view === "Follow-ups"
      ? data
      : (data?.messages ?? []);
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <ActionButton label="Back to chat" icon="back" onPress={onClose} />
        {view !== "Search" && (
          <Body accessibilityRole="header" style={styles.title}>
            {view}
          </Body>
        )}
        <View style={{ flex: 1 }} /><ActionButton label="More tools" icon="more" onPress={()=>setMore(true)}/>
      </View>
      {["Search", "Library", "People"].includes(view) && !person && (
        <View style={styles.search}>
          <TextField
            label="Search"
            labelHidden
            appearance="search"
            placeholder={
              view === "Search"
                ? "Search messages"
                : `Search ${view.toLowerCase()}`
            }
            value={query}
            onChangeText={setQuery}
          />
        </View>
      )}
      {!!(error||readError) && (
        <View style={{padding:12,gap:8}}><Body accessibilityRole="alert" style={styles.error}>
          {error||(data?"Could not refresh. Your content is still here.":readError)}
        </Body><Button secondary small title="Try again" onPress={()=>{setError("");setRevision(n=>n+1);}}/></View>
      )}
      {pending&&data&&<View style={{padding:12,flexDirection:"row",gap:8}}><ActivityIndicator size="small" color={colors.muted}/><Body style={{color:colors.muted,fontSize:12}}>Updating...</Body></View>}
      <ScrollView
        pointerEvents={stale?"none":"auto"}
        accessibilityElementsHidden={stale}
        style={{opacity:stale?.45:1}}
        contentContainerStyle={styles.content}
        keyboardDismissMode="interactive"
      >
        {data === null && pending && <LoadingRows />}
        {view === "Search" && !query.trim() && (
          <EmptyState
            title="Find a message"
            detail="Search across your conversations."
          />
        )}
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
                })
              }
            />
          </>
        )}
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
            <View
              key={r.id}
              style={{
                gap: 8,
                padding: 14,
                backgroundColor: colors.surfaceSubtle,
                borderRadius: 16,
              }}
            >
              {r.kind === "images" && (
                <MediaGallery
                  server={server}
                  token={token}
                  photos={[{ id: r.id, url: r.url, width: 1, height: 1 }]}
                />
              )}
              {(r.kind === "video" || r.kind === "audio") && (
                <MediaPlayer
                  file={{ ...r, name: r.title }}
                  server={server}
                  token={token}
                />
              )}
              {r.image && (
                <PrivateImage
                  source={{
                    uri: server + r.image,
                    headers: { Authorization: "Bearer " + token },
                  }}
                  style={{ height: 180, width: "100%", borderRadius: 12 }}
                  resizeMode="cover"
                />
              )}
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
            <NotificationPreferences account={account} request={request}/>
            <View
              style={{
                backgroundColor: colors.surfaceSubtle,
                padding: 20,
                borderRadius: 20,
                gap: 12,
              }}
            >
              <Body style={{ fontFamily: "GeistSemibold", fontSize: 18 }}>
                Encrypted history
              </Body>
              <Body style={{ color: colors.muted, lineHeight: 21 }}>
                Save a recovery key so you can unlock your history on another
                device.
              </Body>
              <Button
                secondary
                title={recovery ? "Hide recovery key" : "Show recovery key"}
                onPress={() => setRecovery(recovery ? "" : nativeSecret())}
              />
              {!!recovery && <Body selectable>{recovery}</Body>}
            </View>
            <View
              style={{
                backgroundColor: colors.surfaceSubtle,
                padding: 20,
                borderRadius: 20,
                gap: 12,
              }}
            >
              <Body style={{ fontFamily: "GeistSemibold", fontSize: 18 }}>
                This device
              </Body>
              <Button quiet title="End session" onPress={onSignOut} />
            </View>
            <Body style={{ color: colors.muted, fontSize: 12 }}>
              Your history is encrypted. Search stays on this device.
            </Body>
          </>
        )}
        {["Search", "Library"].includes(view) &&
          data &&
          (offset > 0 || data.hasMore) && (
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
      <GlassMenu visible={more} onClose={() => setMore(false)} label="Explore">
        {["Library", "People", "Catch up", "Follow-ups", "Settings"].map((v) => (
          <MenuItem
            key={v}
            icon={({Library:"photo",People:"people","Catch up":"clock","Follow-ups":"bookmark",Settings:"settings"} as const)[v as "Library"]}
            label={v}
            onPress={() => {
              setView(v);
              setPerson("");
              setQuery("");
              setMore(false);
            }}
          />
        ))}
      </GlassMenu>
      <AppSheet visible={!!source} title="Message" onClose={()=>setSource(null)}>
          {source && (
            <ScrollView>
              <Body>
                {source.senderName} -{" "}
                {new Date(source.timestamp).toLocaleString()}
              </Body>
              {!!source.photos?.length&&<MediaGallery photos={source.photos} token={token} server={server}/>}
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
      </AppSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    minHeight: 52,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  title: { fontFamily: "GeistSemibold", fontSize: 15 },
  search: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  error: {
    marginHorizontal: 16,
    padding: 10,
    color: colors.danger,
    backgroundColor: colors.surfaceSubtle,
    borderRadius: 8,
  },
  content: {
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 24,
  },
  loading: { alignItems: "center", paddingVertical: 48 },
  result: {
    gap: 7,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 11,
    padding: 13,
    backgroundColor: colors.background,
  },
  nav: {
    flexGrow: 0,
    borderTopWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.background,
  },
  navContent: { gap: 4, paddingHorizontal: 12, paddingVertical: 9 },
  navItem: { minHeight: 34, paddingHorizontal: 12 },
  navSelected: { backgroundColor: colors.surface },
});
