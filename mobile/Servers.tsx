import {serverConversations} from "../shared/serverScope";
import { useEffect, useState } from "react";
import { Image, Pressable, ScrollView, View } from "react-native";
import * as Crypto from "expo-crypto";
import { Body } from "../packages/ui/src/native";
import { colors } from "../packages/ui/src/native/tokens";
import { Icon, ActionButton } from "./Ui";
import { selectionFeedback } from "./haptics";
import { ServerEditor, type ServerDraft } from "./ServerEditor";
import type { useServers } from "../shared/useServers";
import type { Group } from "../shared/types";
export function NativeServers({
  model,
  groups,
  onSelect,
  onDirect,
  direct,
  editRequest,
}: {
  model: ReturnType<typeof useServers>;
  groups: Group[];
  onSelect?: () => void;
  onDirect?: () => void;
  direct?: boolean;
  editRequest?: number;
}) {
  const [editing, setEditing] = useState<ServerDraft | null>(null);
  const edit = (c = model.current) => {
    setEditing(
      c
        ? {
            id: c.id,
            name: c.name,
            icon: c.icon,
            channels: [...c.channels],
            requestId: Crypto.randomUUID(),
          }
        : { name: "", channels: [], requestId: Crypto.randomUUID() },
    );
  };
  useEffect(() => {
    if (editRequest) edit();
  }, [editRequest]);
  return (
    <View
      style={{
        width: 60,
        paddingHorizontal: 8,
        paddingVertical: 12,
        gap: 12,
        backgroundColor: colors.surfaceSubtle,
      }}
    >
      <ScrollView
        contentContainerStyle={{ gap: 12 }}
        accessibilityLabel="Servers"
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Direct messages"
          accessibilityState={{ selected: direct }}
          onPress={() => {
            selectionFeedback();
            onDirect?.();
          }}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.surface,
            borderWidth: direct ? 1 : 0,
            borderColor: colors.muted,
          }}
        >
          <Icon name="chat" />
        </Pressable>
        <View
          style={{
            height: 1,
            marginHorizontal: 8,
            backgroundColor: colors.line,
          }}
        />
        {model.servers.map((s) => (
          <Pressable
            key={s.id}
            accessibilityRole="button"
            accessibilityLabel={s.name}
            accessibilityState={{
              selected: !direct && model.selected === s.id,
            }}
            onPress={() => {
              selectionFeedback();
              model.select(s.id);
              onSelect?.();
            }}
            onLongPress={() => edit(s)}
            style={{
              width: 44,
              height: 44,
              borderRadius: 15,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.surface,
              borderWidth: !direct && model.selected === s.id ? 2 : 0,
              borderColor: colors.muted,
            }}
          >
            {serverConversations(groups,s).some(g=>g.unread)&&<View accessibilityLabel="Unread messages" style={{position:"absolute",left:-8,width:4,height:8,borderRadius:3,backgroundColor:colors.foreground}}/>}
            {s.icon ? (
              <Image
                source={{ uri: s.icon }}
                style={{ width: 40, height: 40, borderRadius: 13 }}
              />
            ) : (
              <Body style={{ fontFamily: "GeistMedium", fontSize: 15 }}>
                {s.name
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((w) => w[0])
                  .join("")}
              </Body>
            )}
          </Pressable>
        ))}
        <ActionButton
          label="Create server"
          icon="plus"
          onPress={() =>
            setEditing({
              name: "",
              channels: [],
              requestId: Crypto.randomUUID(),
            })
          }
        />
      </ScrollView>
      {model.current && (
        <ActionButton label="Edit server" icon="more" onPress={() => edit()} />
      )}{" "}
      {!!model.error && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retry loading servers"
          onPress={() => void model.refresh()}
        >
          <Icon name="more" />
        </Pressable>
      )}
      {editing && (
        <ServerEditor
          key={editing.requestId}
          initial={editing}
          model={model}
          onClose={() =>
            setEditing((old) =>
              old?.requestId === editing.requestId ? null : old,
            )
          }
        />
      )}
    </View>
  );
}
