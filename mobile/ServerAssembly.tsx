import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import type { Group } from "../shared/types";
const ink = "#f3f1eb",
  muted = "#a3a3a3";
function Label({ style, ...props }: React.ComponentProps<typeof Text>) {
  return (
    <Text
      {...props}
      style={[{ fontFamily: "Geist", fontSize: 14, color: ink }, style]}
    />
  );
}
function Channel({
  name,
  selected,
  onPress,
}: {
  name: string;
  selected: boolean;
  onPress: () => void;
}) {
  const enter = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((reduce) => {
        if (!active || reduce) return;
        enter.setValue(0);
        Animated.spring(enter, {
          toValue: 1,
          damping: 20,
          stiffness: 180,
          useNativeDriver: true,
        }).start();
      })
      .catch(() => {});
    return () => {
      active = false;
      enter.stopAnimation();
    };
  }, []);
  return (
    <Animated.View
      style={{
        opacity: enter,
        transform: [
          {
            translateX: enter.interpolate({
              inputRange: [0, 1],
              outputRange: [24, 0],
            }),
          },
        ],
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Preview channel ${name}`}
        accessibilityState={{ selected }}
        aria-selected={selected}
        onPress={onPress}
        style={[
          s.channel,
          { backgroundColor: selected ? "#303034" : "transparent" },
        ]}
      >
        <Label style={{ color: "#77777d" }}>▤</Label>
        <Label numberOfLines={1} style={{ flex: 1 }}>
          {name}
        </Label>
        <View
          style={{
            width: 5,
            height: 5,
            borderRadius: 3,
            backgroundColor: "#77777d",
          }}
        />
      </Pressable>
    </Animated.View>
  );
}
export function ServerAssembly({
  icon,
  name,
  chats,
  naming,
  expanded,
  preview,
  onNameChange,
  onIconPress,
  pickerOpen,
}: {
  icon: string;
  name: string;
  chats: Group[];
  naming: boolean;
  expanded: boolean;
  preview: boolean;
  onNameChange?: (name: string) => void;
  onIconPress?: () => void;
  pickerOpen?: boolean;
}) {
  const [width, setWidth] = useState(320),
    [active, setActive] = useState(""),
    [opened, setOpened] = useState(false),
    [reduced, setReduced] = useState(true);
  const travel = useRef(new Animated.Value(naming ? 0 : 1)).current,
    height = useRef(new Animated.Value(248)).current,
    slide = useRef(new Animated.Value(0)).current;
  const window = useWindowDimensions();
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        if (live) setReduced(v);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduced,
    );
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  useEffect(() => {
    travel.stopAnimation();
    if (reduced) {
      travel.setValue(naming ? 0 : 1);
      return;
    }
    const animation = Animated.spring(travel, {
      toValue: naming ? 0 : 1,
      damping: 23,
      stiffness: 130,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [naming, reduced]);
  useEffect(() => {
    const target = expanded ? Math.max(300, window.height - 320) : 248;
    height.stopAnimation();
    if (reduced) {
      height.setValue(target);
      return;
    }
    const animation = Animated.timing(height, {
      toValue: target,
      duration: 440,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [expanded, window.height, reduced]);
  useEffect(() => {
    const animation = Animated.timing(slide, {
      toValue: opened ? 1 : 0,
      duration: reduced ? 0 : 280,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [opened, reduced]);
  const previous = useRef<string[]>([]);
  useEffect(() => {
    const added = chats.find((g) => !previous.current.includes(g.id));
    if (added) setActive(added.id);
    else if (!chats.some((g) => g.id === active)) setActive(chats[0]?.id || "");
    previous.current = chats.map((g) => g.id);
  }, [chats, active]);
  const current = chats.find((g) => g.id === active),
    guideWidth = Math.max(0, width - 64);
  return (
    <Animated.View
      accessibilityLabel="Your server workspace"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[s.scene, { height }]}
    >
      <Animated.View
        pointerEvents={naming ? "none" : "auto"}
        style={[
          s.rail,
          {
            opacity: travel.interpolate({
              inputRange: [0, 1],
              outputRange: [0, 1],
            }),
          },
        ]}
      >
        <View style={s.home}>
          <Label style={{ fontSize: 20 }}>↗</Label>
        </View>
        <View style={{ height: 44 }} />
        <Label style={{ fontSize: 24, color: muted }}>+</Label>
      </Animated.View>
      <Animated.View
        pointerEvents={naming ? "auto" : "none"}
        style={[
          s.icon,
          {
            transform: [
              {
                translateX: travel.interpolate({
                  inputRange: [0, 1],
                  outputRange: [width / 2 - 32, 0],
                }),
              },
              {
                translateY: travel.interpolate({
                  inputRange: [0, 1],
                  outputRange: [52, 0],
                }),
              },
              {
                scale: travel.interpolate({
                  inputRange: [0, 1],
                  outputRange: [2.1, 1],
                }),
              },
            ],
          },
        ]}
      >
        <Pressable
          accessibilityRole={naming ? "button" : undefined}
          accessibilityLabel={naming ? "Edit server icon" : undefined}
          accessibilityState={{ expanded: pickerOpen }}
          onPress={naming ? onIconPress : undefined}
          disabled={!naming}
        >
          <Image
            accessibilityLabel="Your server icon"
            source={{ uri: icon }}
            style={{ width: 44, height: 44, borderRadius: 14 }}
          />
          {naming && (
            <View
              style={{
                position: "absolute",
                right: -3,
                bottom: -3,
                width: 15,
                height: 15,
                borderRadius: 8,
                backgroundColor: ink,
                borderWidth: 2,
                borderColor: "#101012",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Label style={{ color: "#101012", fontSize: 10, lineHeight: 11 }}>
                +
              </Label>
            </View>
          )}
        </Pressable>
      </Animated.View>
      {naming && (
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            zIndex: 3,
            height: 62,
            borderBottomWidth: 1,
            borderColor: "#2b2e33",
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 20,
            gap: 10,
            backgroundColor: "#1a1a1e",
          }}
        >
          <TextInput
            accessibilityLabel="Server name"
            placeholder="Name your server"
            placeholderTextColor="#77777d"
            value={name}
            onChangeText={onNameChange}
            maxLength={80}
            returnKeyType="done"
            style={{
              flex: 1,
              minWidth: 0,
              height: 60,
              fontFamily: "GeistSemibold",
              fontSize: 18,
              color: ink,
            }}
          />
          <Label style={{ color: muted }}>{"\u270e"}</Label>
        </View>
      )}
      {naming && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Change icon"
          onPress={onIconPress}
          style={{
            position: "absolute",
            bottom: 5,
            left: 0,
            right: 0,
            height: 44,
            zIndex: 3,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Label style={{ fontSize: 12, color: muted }}>Change icon</Label>
        </Pressable>
      )}
      <View
        style={{
          position: "absolute",
          left: 64,
          top: 0,
          bottom: 0,
          right: 0,
          overflow: "hidden",
        }}
      >
        <Animated.View
          pointerEvents={naming || opened ? "none" : "auto"}
          accessibilityElementsHidden={opened || naming}
          importantForAccessibility={
            opened || naming ? "no-hide-descendants" : "auto"
          }
          style={[
            s.guide,
            {
              width: guideWidth,
              opacity: travel.interpolate({
                inputRange: [0, 1],
                outputRange: [0, 1],
              }),
              transform: [
                {
                  translateX: slide.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, -guideWidth],
                  }),
                },
              ],
            },
          ]}
        >
          <View style={s.title}>
            <Label
              numberOfLines={1}
              style={{ fontFamily: "GeistSemibold", flex: 1 }}
            >
              {name || "Your server"}
            </Label>
            <Label style={{ color: muted }}>⌄</Label>
          </View>
          <Label style={s.section}>Channels</Label>
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingHorizontal: 8, paddingBottom: 16 }}
          >
            {chats.map((g) => (
              <Channel
                key={g.id}
                name={g.name}
                selected={active === g.id}
                onPress={() => {
                  setActive(g.id);
                  if (expanded) setOpened(true);
                }}
              />
            ))}
            {!chats.length && (
              <View accessibilityLabel="No channels selected">
                {[80, 60, 72].map((w, i) => (
                  <View key={i} style={s.channel}>
                    <Label style={{ color: "#3a3e44" }}>▤</Label>
                    <View
                      style={{
                        height: 7,
                        width: w,
                        borderRadius: 4,
                        backgroundColor: "#29292f",
                      }}
                    />
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        </Animated.View>
        {expanded && (
          <Animated.View
            pointerEvents={opened ? "auto" : "none"}
            accessibilityElementsHidden={!opened}
            importantForAccessibility={!opened ? "no-hide-descendants" : "auto"}
            style={[
              s.conversation,
              {
                width: guideWidth,
                transform: [
                  {
                    translateX: slide.interpolate({
                      inputRange: [0, 1],
                      outputRange: [guideWidth, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <View style={s.title}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back to preview channels"
                onPress={() => setOpened(false)}
                style={{
                  minWidth: 32,
                  minHeight: 44,
                  justifyContent: "center",
                }}
              >
                <Label style={{ fontSize: 24 }}>‹</Label>
              </Pressable>
              <Label numberOfLines={1} style={{ flex: 1 }}>
                {current?.name || name}
              </Label>
            </View>
            <View style={s.empty}>
              <View style={s.avatar}>
                <Label style={{ fontSize: 22 }}>
                  {current?.name[0] || "↗"}
                </Label>
              </View>
              <Label
                style={{ fontFamily: "GeistSemibold", textAlign: "center" }}
              >
                {current?.name || name}
              </Label>
              <Label
                style={{
                  fontSize: 12,
                  color: "#77777d",
                  textAlign: "center",
                  lineHeight: 18,
                }}
              >
                {preview
                  ? "Your conversation will live here."
                  : "Ready to open in Bridge."}
              </Label>
            </View>
            <View accessible={false} style={s.composer}>
              <Label style={{ color: muted }}>+</Label>
              <Label style={{ color: "#77777d", fontSize: 13, flex: 1 }}>
                Message
              </Label>
              <Label style={{ color: muted }}>↑</Label>
            </View>
          </Animated.View>
        )}
      </View>
    </Animated.View>
  );
}
const s = StyleSheet.create({
  scene: {
    borderWidth: 1,
    borderColor: "#2b2e33",
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: "#101012",
    marginTop: 16,
  },
  rail: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 64,
    backgroundColor: "#17171a",
    borderRightWidth: 1,
    borderColor: "#29292f",
    alignItems: "center",
    paddingTop: 12,
    gap: 12,
  },
  home: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "#38383f",
    alignItems: "center",
    justifyContent: "center",
  },
  icon: {
    position: "absolute",
    left: 10,
    top: 66,
    width: 44,
    height: 44,
    zIndex: 2,
  },
  guide: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "#1a1a1e",
  },
  title: {
    height: 56,
    paddingHorizontal: 16,
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    borderBottomWidth: 1,
    borderColor: "#2b2e33",
  },
  section: {
    fontSize: 12,
    color: muted,
    paddingTop: 19,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  channel: {
    flexDirection: "row",
    gap: 10,
    minHeight: 44,
    alignItems: "center",
    padding: 8,
    borderRadius: 8,
  },
  name: {
    position: "absolute",
    bottom: 22,
    left: 16,
    right: 16,
    textAlign: "center",
    fontSize: 16,
    color: muted,
  },
  conversation: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: "#101012",
  },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 18,
    gap: 12,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: "#242427",
    alignItems: "center",
    justifyContent: "center",
  },
  composer: {
    flexDirection: "row",
    gap: 12,
    margin: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "#303034",
    borderRadius: 24,
  },
});
