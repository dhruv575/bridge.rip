import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { Body, Button } from "../vendor/cosign-ui/src/native";
import { colors } from "../vendor/cosign-ui/src/native/tokens";
import { ActionButton, AppSheet, Icon, LoadingRows } from "./Ui";
import { GlassMenu, MenuItem } from "./GlassMenu";
import { selectionFeedback } from "./haptics";
import { saveServerWithDeadline } from "./serverSave";
import type { Group } from "../src/api";
import type { ServerInput, useServers } from "../src/useServers";
export type ServerDraft = ServerInput & { id?: string; requestId: string };
export function ServerEditor({
  initial,
  model,
  onClose,
}: {
  initial: ServerDraft;
  model: ReturnType<typeof useServers>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(initial),
    [available, setAvailable] = useState<Group[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [phase, setPhase] = useState<"idle" | "saving" | "image" | "deleting">(
      "idle",
    ),
    [query, setQuery] = useState(""),
    [menu, setMenu] = useState(false),
    [reload, setReload] = useState(0);
  const running = useRef(false),
    alive = useRef(true);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void saveServerWithDeadline(() => model.availableChannels())
      .then((rows: Group[]) => {
        if (active) setAvailable(rows.filter((g) => g.kind !== "direct"));
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reload]);
  async function save() {
    if (running.current) return;
    running.current = true;
    setPhase("saving");
    setError("");
    const value = { ...draft, channels: [...draft.channels] };
    try {
      await saveServerWithDeadline(() => model.save(value, value.id));
      if (alive.current) onClose();
    } catch (e) {
      if (alive.current) setError((e as Error).message);
    } finally {
      running.current = false;
      if (alive.current) setPhase("idle");
    }
  }
  async function image() {
    if (running.current) return;
    running.current = true;
    setPhase("image");
    setError("");
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
      });
      if (result.canceled || !alive.current) return;
      const asset = result.assets[0],
        size = Math.min(asset.width, asset.height),
        context = ImageManipulator.manipulate(asset.uri);
      context
        .crop({
          originX: (asset.width - size) / 2,
          originY: (asset.height - size) / 2,
          width: size,
          height: size,
        })
        .resize({ width: 128, height: 128 });
      const rendered = await context.renderAsync(),
        photo = await rendered.saveAsync({
          format: SaveFormat.PNG,
          base64: true,
        });
      if (alive.current)
        setDraft((d) => ({
          ...d,
          icon: "data:image/png;base64," + photo.base64,
        }));
    } catch (e) {
      if (alive.current) setError((e as Error).message);
    } finally {
      running.current = false;
      if (alive.current) setPhase("idle");
    }
  }
  return (
    <AppSheet
      visible
      title={draft.id ? "Edit server" : "New server"}
      onClose={onClose}
      scroll={false}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 20,
          paddingVertical: 16,
          gap: 14,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Choose server icon"
          disabled={phase !== "idle"}
          onPress={() => void image()}
          style={{
            width: 56,
            height: 56,
            borderRadius: 18,
            backgroundColor: colors.surface,
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
          }}
        >
          {phase === "image" ? (
            <ActivityIndicator color={colors.foreground} />
          ) : draft.icon ? (
            <Image
              source={{ uri: draft.icon }}
              style={{ width: 56, height: 56 }}
            />
          ) : (
            <Icon name="plus" />
          )}
        </Pressable>
        <View
          style={{
            flex: 1,
            backgroundColor: colors.surfaceSubtle,
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderRadius: 12,
          }}
        >
          <Body style={{ fontSize: 11, color: colors.muted }}>Server name</Body>
          <TextInput
            accessibilityLabel="Server name"
            editable={phase === "idle"}
            value={draft.name}
            maxLength={80}
            onChangeText={(name) => setDraft((d) => ({ ...d, name }))}
            style={{
              fontSize: 17,
              fontFamily: "Geist",
              color: colors.foreground,
              paddingVertical: 4,
            }}
          />
        </View>
        {(draft.id || draft.icon) && (
          <ActionButton
            label="Server options"
            icon="more"
            onPress={() => setMenu(true)}
          />
        )}
      </View>
      <View
        style={{
          marginHorizontal: 20,
          marginBottom: 12,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingHorizontal: 12,
          backgroundColor: colors.surfaceSubtle,
          borderRadius: 12,
        }}
      >
        <Icon name="search" size={18} color={colors.muted} />
        <TextInput
          accessibilityLabel="Find channels"
          value={query}
          onChangeText={setQuery}
          placeholder="Find channels"
          placeholderTextColor={colors.muted}
          style={{
            flex: 1,
            minHeight: 42,
            fontSize: 15,
            color: colors.foreground,
            fontFamily: "Geist",
          }}
        />
      </View>
      <FlatList
        style={{ flex: 1 }}
        data={available.filter((g) =>
          g.name.toLowerCase().includes(query.toLowerCase()),
        )}
        keyExtractor={(g) => g.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 12 }}
        ListEmptyComponent={
          loading ? (
            <LoadingRows count={4} />
          ) : (
            <Body style={{ padding: 20, color: colors.muted }}>
              {error
                ? "Channels could not be loaded."
                : query
                  ? "No matching channels"
                  : "No available channels"}
            </Body>
          )
        }
        renderItem={({ item: g }) => (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={g.name}
            accessibilityState={{
              checked: draft.channels.includes(g.id),
              disabled: phase !== "idle",
            }}
            disabled={phase !== "idle"}
            onPress={() => {
              selectionFeedback();
              setDraft((d) => ({
                ...d,
                channels: d.channels.includes(g.id)
                  ? d.channels.filter((id) => id !== g.id)
                  : [...d.channels, g.id],
              }));
            }}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              minHeight: 50,
              paddingHorizontal: 12,
              paddingVertical: 10,
              borderRadius: 10,
              backgroundColor: pressed ? colors.surfaceSubtle : "transparent",
            })}
          >
            <Icon name="chat" size={20} color={colors.muted} />
            <Body style={{ flex: 1, fontSize: 15, lineHeight: 20 }}>
              {g.name}
            </Body>
            {draft.channels.includes(g.id) ? (
              <Icon name="check" size={20} />
            ) : (
              <View
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: colors.lineStrong,
                }}
              />
            )}
          </Pressable>
        )}
      />
      <View
        style={{
          paddingHorizontal: 20,
          paddingTop: 12,
          paddingBottom: 16,
          borderTopWidth: 1,
          borderColor: colors.line,
          gap: 10,
        }}
      >
        <Body style={{fontSize:12,color:colors.muted}}>History imports automatically when Signal Desktop is connected.</Body>
        {!!error && (
          <View style={{ gap: 6 }}>
            <Body
              accessibilityRole="alert"
              style={{ fontSize: 13, lineHeight: 18, color: colors.danger }}
            >
              {error}
            </Body>
            {!available.length && (
              <Button
                quiet
                small
                title="Reload channels"
                onPress={() => setReload((n) => n + 1)}
              />
            )}
          </View>
        )}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
          }}
        >
          <Body style={{ fontSize: 13, color: colors.muted }}>
            {draft.channels.length} selected
          </Body>
          <Button
            title={phase === "saving" ? "Saving..." : "Save"}
            busy={phase === "saving"}
            disabled={phase !== "idle" || !draft.name.trim() || loading}
            onPress={() => void save()}
            style={{ minWidth: 110, borderRadius: 24 }}
          />
        </View>
      </View>
      <GlassMenu
        visible={menu}
        label="Server options"
        onClose={() => setMenu(false)}
      >
        {draft.icon && (
          <MenuItem
            icon="photo" label="Remove icon"
            onPress={() => {
              setDraft((d) => ({ ...d, icon: null }));
              setMenu(false);
            }}
          />
        )}
        {draft.id && (
          <MenuItem
            icon="trash" label="Delete server"
            disabled={phase !== "idle"}
            onPress={() => {
              setMenu(false);
              Alert.alert(
                "Delete server?",
                "Your Signal conversations and history stay intact.",
                [
                  { text: "Cancel", style: "cancel" },
                  {
                    text: "Delete",
                    style: "destructive",
                    onPress: () => {
                      setPhase("deleting");
                      void saveServerWithDeadline(() => model.remove(draft.id!))
                        .then(onClose)
                        .catch((e) => setError(e.message))
                        .finally(() => setPhase("idle"));
                    },
                  },
                ],
              );
            }}
          />
        )}
      </GlassMenu>
    </AppSheet>
  );
}
