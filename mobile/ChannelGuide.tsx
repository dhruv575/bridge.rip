import type {ConversationOrigin} from "./ConversationMotion";
import { historyLabel } from "../src/historyStatus";
import type { HistoryStatus } from "../src/useServers";
import { useRef, useState, type ComponentRef, type RefObject } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { Body } from "../vendor/cosign-ui/src/native";
import { colors } from "../vendor/cosign-ui/src/native/tokens";
import { Icon, ActionButton } from "./Ui";
import { GlassSurface } from "./GlassSurface";
import { initials } from "../vendor/cosign-ui/src/initials";
import { avatarColor } from "../src/avatarColor";
import type { Group } from "../src/api";
export function ChannelGuide({
  history,
  name,
  groups,
  channelIds,
  directOnly,
  selected,
  onSelect,
  onAdd,
  onSearch,
  onMore,
  moreAnchor,
}: {
  history?: HistoryStatus;
  name: string;
  groups: Group[];
  channelIds: string[];
  directOnly: boolean;
  selected?: string;
  onSelect: (group: Group, origin?:ConversationOrigin) => void;
  onAdd: () => void;
  onSearch: () => void;
  onMore?: () => void;
  moreAnchor?: RefObject<ComponentRef<typeof View>|null>;
}) {
  const rowRefs=useRef(new Map<string,React.ComponentRef<typeof View>>());
  const [query, setQuery] = useState(""),
    [channelsOpen, setChannelsOpen] = useState(true),
    [directOpen, setDirectOpen] = useState(true);
  const matches = groups.filter((g) =>
      g.name.toLowerCase().includes(query.toLowerCase()),
    ),
    channels = matches.filter(
      (g) => g.kind !== "direct" && channelIds.includes(g.id),
    ),
    directs = matches.filter((g) => g.kind === "direct");
  const section = (title: string, open: boolean, toggle: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      onPress={toggle}
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 16,
        paddingTop: 22,
        paddingBottom: 10,
        gap: 10,
      }}
    >
      <Body
        style={{
          flex: 1,
          fontSize: 14,
          fontFamily: "GeistSemibold",
          color: colors.mutedStrong,
        }}
      >
        {title}
      </Body>
      <View style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}>
        <Icon name="down" size={17} color={colors.muted} />
      </View>
    </Pressable>
  );
  const row = (g: Group) => (
    <Pressable
      key={g.id}
      ref={node=>{if(node)rowRefs.current.set(g.id,node);else rowRefs.current.delete(g.id);}}
      collapsable={false}
      accessibilityRole="button"
      accessibilityState={{ selected: selected === g.id }}
      onPress={() => {const row=rowRefs.current.get(g.id);if(row)row.measureInWindow((x,y,width,height)=>onSelect(g,{x:x+12,y:y+8,width,height}));else onSelect(g);}}
      style={({ pressed }) => ({
        minHeight: g.kind === "direct" ? 52 : 43,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: 12,
        paddingVertical: 8,
        marginHorizontal: 6,
        borderRadius: 10,
        backgroundColor:
          selected === g.id
            ? colors.surface
            : pressed
              ? colors.surfaceSubtle
              : "transparent",
      })}
    >
      {g.kind === "direct" ? (
        <View
          style={{
            width: 28,
            height: 28,
            borderRadius: 10,
            backgroundColor: avatarColor(g.id),
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Body style={{ fontSize: 11, color: "white" }}>
            {initials(g.name)}
          </Body>
        </View>
      ) : (
        <Icon name="chat" size={21} color={colors.muted} />
      )}
      <Body
        numberOfLines={2}
        style={{
          flex: 1,
          fontSize: 16,
          lineHeight: 21,
          color: selected === g.id || g.unread ? colors.foreground : colors.mutedStrong,
          fontFamily:g.unread?"GeistSemibold":"Geist",
        }}
      >
        {g.name}
      </Body>
      {!!g.unread&&<View accessibilityLabel={`${g.unread} unread messages`} style={{width:7,height:7,borderRadius:4,backgroundColor:colors.foreground}}/>}
    </Pressable>
  );
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingLeft: 16,
          paddingRight: 8,
          paddingTop: 14,
          paddingBottom: 10,
        }}
      >
        <Body
          numberOfLines={1}
          style={{ fontSize: 22, fontFamily: "GeistSemibold", flex: 1 }}
        >
          {directOnly ? "Direct messages" : name}
        </Body>
        <GlassSurface style={{ borderRadius: 24 }}>
          <ActionButton
            label="Search messages and media"
            icon="search"
            onPress={onSearch}
          />
        </GlassSurface>
        {onMore&&<View ref={moreAnchor} collapsable={false}><ActionButton label="Server options" icon="more" onPress={onMore}/></View>}
      </View>
      <View
        style={{
          marginHorizontal: 12,
          marginBottom: 6,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingHorizontal: 12,
          borderRadius: 12,
          backgroundColor: colors.surfaceSubtle,
        }}
      >
        <Icon name="search" size={17} color={colors.muted} />
        <TextInput
          accessibilityLabel="Find a conversation"
          placeholder="Find a conversation"
          placeholderTextColor={colors.muted}
          value={query}
          onChangeText={setQuery}
          style={{
            flex: 1,
            minHeight: 42,
            color: colors.foreground,
            fontSize: 14,
            fontFamily: "Geist",
          }}
        />
      </View>
      {!directOnly&&history&&<View style={{paddingHorizontal:16,paddingVertical:8,flexDirection:"row",gap:8,alignItems:"center"}}><Icon name={history.state==="complete"?"check":"clock"} size={15} color={colors.muted}/><Body accessibilityLiveRegion="polite" style={{fontSize:12,lineHeight:17,color:colors.muted,flex:1}}>{historyLabel(history)}</Body></View>}
      <ScrollView
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 28 }}
      >
        {!directOnly && (
          <>
            {section("Channels", channelsOpen, () =>
              setChannelsOpen(!channelsOpen),
            )}
            {channelsOpen && (
              <>
                {channels.map(row)}
                <Pressable
                  accessibilityRole="button"
                  onPress={onAdd}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    minHeight: 46,
                    paddingHorizontal: 18,
                  }}
                >
                  <Icon name="plus" size={20} color={colors.muted} />
                  <Body style={{ fontSize: 16, color: colors.muted }}>
                    Add channels
                  </Body>
                </Pressable>
              </>
            )}
          </>
        )}
        <View
          style={{
            marginTop: 12,
            borderTopWidth: directOnly ? 0 : 1,
            borderColor: colors.line,
          }}
        >
          {section("Direct messages", directOpen, () =>
            setDirectOpen(!directOpen),
          )}
          {directOpen && directs.map(row)}
        </View>
        {!!query && !channels.length && !directs.length && (
          <Body style={{ padding: 20, color: colors.muted }}>
            No matching conversations
          </Body>
        )}
      </ScrollView>
    </View>
  );
}
