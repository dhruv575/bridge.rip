import { PrivateImage } from "./PrivateImage";
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { useEffect, useRef, useState } from "react";
import {
  Animated,
  AccessibilityInfo,
  Image,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
  Text,
  TextInput,
  StyleSheet,
} from "react-native";
import * as Crypto from "expo-crypto";
import * as Haptics from "expo-haptics";
import { useFirstServer, type FirstServerSource } from "../src/useFirstServer";
import { palettes, symbols, serverArtwork } from "../src/serverArtwork";
import { saveServerWithDeadline } from "./serverSave";
import type { useServers } from "../src/useServers";

const ink = "#f3f1eb",
  muted = "#a3a3a3",
  paper = "#101012";
function Copy({
  children,
  style,
  ...props
}: React.ComponentProps<typeof Text>) {
  return (
    <Text
      {...props}
      style={[{ fontFamily: "Geist", fontSize: 15, color: ink }, style]}
    >
      {children}
    </Text>
  );
}
function Arrival({ children, style }: React.ComponentProps<typeof View>) {
  const progress = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (!active || reduced) return;
        progress.setValue(0);
        Animated.spring(progress, {
          toValue: 1,
          damping: 20,
          stiffness: 170,
          useNativeDriver: true,
        }).start();
      })
      .catch(() => {});
    return () => {
      active = false;
      progress.stopAnimation();
    };
  }, []);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [14, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
function Tap({
  title,
  onPress,
  selected = false,
  disabled = false,
  children,
  style,
}: {
  title: string;
  onPress: () => void;
  selected?: boolean;
  disabled?: boolean;
  children?: React.ReactNode;
  style?: any;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ selected, disabled }}
      aria-selected={selected}
      disabled={disabled}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [
        {
          minHeight: 44,
          justifyContent: "center",
          opacity: disabled ? 0.35 : pressed ? 0.7 : 1,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
        style,
      ]}
    >
      {children || <Copy>{title}</Copy>}
    </Pressable>
  );
}
export function Onboarding({
  model,
  onClose,
  token = "",
  server = "",
  keyboardManaged = false,
}: {
  model?: ReturnType<typeof useServers>;
  onClose: () => void;
  token?: string;
  server?: string;
  keyboardManaged?: boolean;
}) {
  const source: FirstServerSource | undefined = model
    ? {
        load: () => saveServerWithDeadline(() => model.availableChannels()),
        save: (value) => saveServerWithDeadline(() => model.save(value)),
        requestId: () => Crypto.randomUUID(),
      }
    : undefined;
  const f = useFirstServer(source),
    [color, setColor] = useState(0),
    [symbol, setSymbol] = useState(0),
    [finish, setFinish] = useState(1),
    [custom, setCustom] = useState(false),
    [imageBusy, setImageBusy] = useState(false),
    [imageError, setImageError] = useState(""),
    [example, setExample] = useState(0);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [f.step, f.done]);
  const motion = useRef(new Animated.Value(1)).current,
    reduce = useRef(true);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(
      (v) => (reduce.current = v),
    );
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (v) => (reduce.current = v),
    );
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!custom) f.setIcon(serverArtwork[`${color}-${symbol}-${finish}`]);
  }, [color, symbol, finish, custom]);
  useEffect(() => {
    if (reduce.current) return;
    motion.setValue(0.94);
    Animated.spring(motion, {
      toValue: 1,
      damping: 17,
      stiffness: 180,
      useNativeDriver: true,
    }).start();
    return () => motion.stopAnimation();
  }, [color, symbol, finish, f.step, f.done]);
  async function chooseIcon() {
    if (imageBusy) return;
    setImageBusy(true);
    setImageError("");
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
      });
      if (result.canceled) return;
      const context = ImageManipulator.manipulate(result.assets[0].uri);
      context.resize({ width: 256 });
      const rendered = await context.renderAsync();
      const photo = await rendered.saveAsync({
        format: SaveFormat.PNG,
        base64: true,
      });
      setCustom(true);
      f.setIcon("data:image/png;base64," + photo.base64);
    } catch (e) {
      setImageError((e as Error).message);
    } finally {
      setImageBusy(false);
    }
  }
  const tint = "#242427",
    accent = palettes[color][2],
    art = f.icon || serverArtwork[`${color}-${symbol}-${finish}`];
  const chats = f.rows.filter((g) => f.selected.includes(g.id));
  const heading = f.done
    ? "Your server is ready"
    : f.step === 0
      ? "Your chats, together"
      : f.step === 1
        ? "Connect Signal"
        : f.step === 2
          ? "Create a server"
          : "Choose chats";
  const caption = f.done
    ? f.preview
      ? "This is your preview. Nothing was created."
      : ""
    : f.step === 0
      ? "Organize your Signal conversations."
      : "";
  return (
    <KeyboardAvoidingView
      enabled={!keyboardManaged}
      style={{ flex: 1, backgroundColor: paper }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={s.header}>
        <Tap
          title="Back"
          disabled={f.busy || f.done || f.step === (f.preview ? 0 : 2)}
          onPress={() => f.setStep(f.step - 1)}
        >
          <Copy style={{ fontSize: 20 }}>‹</Copy>
        </Tap>
        <Copy style={{ fontSize: 12, color: muted }}>
          {f.preview ? "Preview" : "Signal connected"}
        </Copy>
        <Tap
          title={f.preview ? "Close" : "Setup"}
          disabled={!f.preview}
          onPress={onClose}
        >
          <Copy style={{ fontSize: 20 }}>{f.preview ? "×" : "✓"}</Copy>
        </Tap>
      </View>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 24,
          paddingBottom: 20,
          flexGrow: 1,
        }}
      >
        <View
          style={s.progress}
          accessibilityRole="progressbar"
          accessibilityLabel="Setup progress"
          accessibilityValue={{ min: 1, max: 4, now: f.step + 1 }}
        >
          {[0, 1, 2, 3].map((n) => (
            <View
              key={n}
              style={{
                height: 4,
                width: n === f.step ? 28 : 8,
                borderRadius: 4,
                backgroundColor: n <= f.step ? accent : "#2b2e33",
              }}
            />
          ))}
        </View>
        <Copy accessibilityRole="header" style={s.heading}>
          {heading}
        </Copy>
        {!!caption && <Copy style={s.caption}>{caption}</Copy>}
        <View style={[s.stage, { backgroundColor: "#1a1a1e" }]}>
          {f.step === 1 && !f.done ? (
            <View style={{ alignItems: "center", paddingTop: 24 }}>
              <View style={s.laptop}>
                <Copy style={{ fontSize: 12, color: muted }}>bridge.rip</Copy>
                <View
                  style={{
                    margin: 14,
                    width: 66,
                    height: 66,
                    borderRadius: 18,
                    backgroundColor: accent,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Copy style={{ fontSize: 32, color: "white" }}>↗</Copy>
                </View>
                <Copy style={{ fontSize: 11 }}>Connect Signal</Copy>
              </View>
              <View style={s.laptopBase} />
              <View style={[s.phone, { borderColor: accent }]}>
                <Copy style={{ fontSize: 22, color: accent }}>✓</Copy>
                <Copy style={{ fontSize: 9 }}>Bridge</Copy>
              </View>
            </View>
          ) : (
            <>
              <Animated.View
                style={{
                  alignItems: "center",
                  transform: [{ scale: motion }],
                  paddingTop: f.step === 0 ? 20 : 18,
                }}
              >
                <Image
                  accessibilityLabel="Your server icon"
                  source={{ uri: art }}
                  style={{
                    width: f.step === 2 ? 142 : 100,
                    height: f.step === 2 ? 142 : 100,
                    borderRadius: f.step === 2 ? 38 : 28,
                    transform: [{ rotate: f.step === 2 ? "0deg" : "0deg" }],
                  }}
                />
                {f.step !== 2 && (
                  <Copy
                    numberOfLines={1}
                    style={{
                      fontFamily: "GeistSemibold",
                      fontSize: 20,
                      marginTop: 16,
                      maxWidth: "90%",
                    }}
                  >
                    {f.name.trim() ||
                      (f.step === 0
                        ? example
                          ? "The studio"
                          : "Weekend people"
                        : "Your little corner")}
                  </Copy>
                )}
              </Animated.View>
              {(f.step === 0 || f.step === 3 || f.done) && (
                <View style={s.miniChannels}>
                  {(f.step === 0
                    ? example
                      ? ["Design friends", "Things we’re making"]
                      : ["Weekend plans", "The dinner club"]
                    : chats.map((g) => g.name)
                  )
                    .slice(0, 3)
                    .map((name, i) => (
                      <Arrival key={name} style={s.miniRow}>
                        <View
                          style={[
                            s.miniDot,
                            { backgroundColor: accent + "20" },
                          ]}
                        >
                          <Copy style={{ color: accent, fontSize: 12 }}>
                            {name[0]}
                          </Copy>
                        </View>
                        <Copy
                          numberOfLines={1}
                          style={{ fontSize: 13, flex: 1 }}
                        >
                          {name}
                        </Copy>
                        <Copy style={{ color: accent }}>↗</Copy>
                      </Arrival>
                    ))}
                  {f.step === 3 && !chats.length && (
                    <Copy
                      style={{
                        textAlign: "center",
                        fontSize: 13,
                        color: muted,
                        paddingVertical: 12,
                      }}
                    >
                      Your chats will gather here
                    </Copy>
                  )}
                  {chats.length > 3 && (
                    <Copy
                      style={{
                        fontSize: 11,
                        color: muted,
                        textAlign: "center",
                      }}
                    >
                      + {chats.length - 3} more conversations
                    </Copy>
                  )}
                </View>
              )}
            </>
          )}
        </View>
        {f.step === 0 && !f.done && (
          <View style={s.centerRow}>
            {["Weekend people", "The studio"].map((label, i) => (
              <Tap
                key={label}
                title={label}
                selected={example === i}
                onPress={() => {
                  setExample(i);
                  setColor(i ? 2 : 0);
                }}
                style={[s.pill, example === i && { backgroundColor: tint }]}
              >
                <Copy style={{ fontSize: 12 }}>{label}</Copy>
              </Tap>
            ))}
          </View>
        )}
        {f.step === 1 && !f.done && (
          <View style={{ gap: 16, marginTop: 20 }}>
            {[
              "Open bridge.rip on your laptop.",
              "Scan its code with Signal → Linked devices.",
              "Choose Continue on iPhone, then scan with Bridge.",
            ].map((line, i) => (
              <View
                key={line}
                style={{ flexDirection: "row", gap: 12, alignItems: "center" }}
              >
                <Copy
                  style={[s.number, { color: accent, backgroundColor: tint }]}
                >
                  {i + 1}
                </Copy>
                <Copy style={{ flex: 1, lineHeight: 21, fontSize: 14 }}>
                  {line}
                </Copy>
              </View>
            ))}
          </View>
        )}
        {f.step === 2 && !f.done && (
          <View style={{ gap: 17, marginTop: 20 }}>
            <Tap
              title={imageBusy ? "Preparing photo…" : "Upload your own icon"}
              disabled={imageBusy}
              onPress={() => void chooseIcon()}
              style={{
                alignSelf: "stretch",
                borderWidth: 1,
                borderColor: "#3a3e44",
                borderRadius: 14,
                alignItems: "center",
                minHeight: 48,
              }}
            >
              <Copy
                style={{
                  fontSize: 12,
                  color: ink,
                }}
              >
                Upload your own icon
              </Copy>
            </Tap>
            <TextInput
              accessibilityLabel="Server name"
              placeholder="Name your space"
              placeholderTextColor="#77777d"
              value={f.name}
              onChangeText={f.setName}
              maxLength={80}
              autoCapitalize="sentences"
              returnKeyType="next"
              onSubmitEditing={() => f.name.trim() && f.setStep(3)}
              style={s.nameInput}
            />
            <View style={s.controlRow}>
              <Copy style={s.controlLabel}>Color</Copy>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {palettes.map((p, i) => (
                  <Tap
                    key={p[0]}
                    title={p[0]}
                    selected={i === color && !custom}
                    onPress={() => {
                      setCustom(false);
                      setColor(i);
                    }}
                    style={[
                      s.swatch,
                      {
                        borderColor:
                          i === color && !custom ? accent : "transparent",
                      },
                    ]}
                  >
                    <View
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 14,
                        backgroundColor: p[1],
                      }}
                    />
                  </Tap>
                ))}
              </View>
            </View>
            <View style={s.controlRow}>
              <Copy style={s.controlLabel}>Symbol</Copy>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {symbols.map((label, i) => (
                  <Tap
                    key={label}
                    title={label}
                    selected={symbol === i && !custom}
                    onPress={() => {
                      setCustom(false);
                      setSymbol(i);
                    }}
                    style={[
                      s.symbol,
                      {
                        backgroundColor:
                          symbol === i && !custom ? tint : "#1a1a1e",
                      },
                    ]}
                  >
                    <Image
                      source={{ uri: serverArtwork[`${color}-${i}-0`] }}
                      style={{ width: 36, height: 36, borderRadius: 12 }}
                    />
                  </Tap>
                ))}
              </View>
            </View>
            <View style={s.controlRow}>
              <Copy style={s.controlLabel}>Finish</Copy>
              <View style={{ flexDirection: "row", gap: 6 }}>
                {["Smooth", "Sculpted"].map((label, i) => (
                  <Tap
                    key={label}
                    title={label}
                    selected={finish === i && !custom}
                    onPress={() => {
                      setCustom(false);
                      setFinish(i);
                    }}
                    style={[
                      s.pill,
                      {
                        backgroundColor:
                          finish === i && !custom ? tint : "#1a1a1e",
                      },
                    ]}
                  >
                    <Copy style={{ fontSize: 12 }}>{label}</Copy>
                  </Tap>
                ))}
              </View>
            </View>
          </View>
        )}
        {f.step === 3 && !f.done && (
          <View style={{ marginTop: 20, gap: 8 }}>
            <TextInput
              accessibilityLabel="Search Signal chats"
              placeholder="Find a conversation"
              placeholderTextColor={muted}
              value={f.query}
              onChangeText={f.setQuery}
              style={s.search}
            />
            {f.loading && !f.rows.length && (
              <Copy>Finding your Signal chats…</Copy>
            )}
            {f.visible.map((g, i) => {
              const selected = f.selected.includes(g.id);
              return (
                <Tap
                  key={g.id}
                  title={g.name}
                  selected={selected}
                  disabled={f.busy}
                  onPress={() => f.toggle(g.id)}
                  style={[
                    s.chat,
                    {
                      backgroundColor: selected ? "#242427" : "#1a1a1e",
                      borderColor: selected ? accent + "66" : "transparent",
                    },
                  ]}
                >
                  {g.avatar ? (
                    <PrivateImage
                      source={{
                        uri: server + g.avatar,
                        headers: { Authorization: "Bearer " + token },
                      }}
                      style={s.avatar}
                    />
                  ) : (
                    <View
                      style={[
                        s.avatar,
                        {
                          backgroundColor: "#303034",
                          alignItems: "center",
                          justifyContent: "center",
                        },
                      ]}
                    >
                      <Copy>{g.name[0]}</Copy>
                    </View>
                  )}
                  <Copy style={{ flex: 1, fontSize: 14 }}>{g.name}</Copy>
                  <View
                    style={[
                      s.check,
                      {
                        backgroundColor: selected ? accent : "transparent",
                        borderColor: selected ? accent : "#3a3e44",
                      },
                    ]}
                  >
                    <Copy style={{ color: "#101012", fontSize: 12 }}>
                      {selected ? "✓" : ""}
                    </Copy>
                  </View>
                </Tap>
              );
            })}
            {!f.loading && !f.visible.length && (
              <Copy style={{ color: muted }}>
                {f.rows.length
                  ? "No chats match your search."
                  : "No Signal groups yet. We’ll keep checking while you’re here."}
              </Copy>
            )}
            {!f.preview && (
              <Tap
                title="Refresh chats"
                disabled={f.loading}
                onPress={f.retry}
              />
            )}
          </View>
        )}
        {!!(f.error || imageError) && (
          <Copy
            accessibilityRole="alert"
            style={{ color: "#f87171", marginTop: 16 }}
          >
            {f.error || imageError}
          </Copy>
        )}
      </ScrollView>
      <View style={s.footer}>
        <Tap
          title={
            f.done
              ? f.preview
                ? "Finish preview"
                : "Open server"
              : f.step === 0
                ? "Connect Signal"
                : f.step === 1
                  ? "Simulate connection"
                  : f.step === 2
                    ? "Choose chats"
                    : `${f.preview ? "Preview server" : "Create server"} · ${f.selected.length} chats`
          }
          disabled={
            f.busy ||
            imageBusy ||
            (f.step === 2 && !f.name.trim()) ||
            (f.step === 3 && !f.done && !f.selected.length)
          }
          onPress={() => {
            if (f.done) onClose();
            else if (f.step < 3) f.setStep(f.step + 1);
            else void f.create();
          }}
          style={[s.primary, { backgroundColor: "#d5d1c7" }]}
        >
          <Copy
            style={{
              color: "#101012",
              fontFamily: "GeistSemibold",
              fontSize: 15,
            }}
          >
            {f.busy
              ? "Creating server…"
              : f.done
                ? f.preview
                  ? "Finish preview"
                  : "Open server"
                : f.step === 0
                  ? "Connect Signal"
                  : f.step === 1
                    ? "Simulate connection"
                    : f.step === 2
                      ? "Choose chats"
                      : `${f.preview ? "Preview server" : "Create server"} · ${f.selected.length} chats`}
          </Copy>
        </Tap>
      </View>
    </KeyboardAvoidingView>
  );
}
const s = StyleSheet.create({
  header: {
    paddingHorizontal: 24,
    paddingTop: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  progress: { flexDirection: "row", gap: 5, marginTop: 12, marginBottom: 24 },
  heading: {
    fontFamily: "GeistSemibold",
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.6,
  },
  caption: {
    color: muted,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 12,
    marginBottom: 22,
    maxWidth: 330,
  },
  stage: {
    minHeight: 190,
    borderRadius: 30,
    overflow: "hidden",
    paddingBottom: 20,
  },
  miniChannels: { marginHorizontal: 24, marginTop: 16, gap: 6 },
  miniRow: {
    backgroundColor: "#242427",
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 9,
  },
  miniDot: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  centerRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    marginTop: 12,
  },
  pill: { borderRadius: 22, paddingHorizontal: 16, alignItems: "center" },
  controlRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  controlLabel: { fontSize: 13, color: muted },
  swatch: {
    width: 44,
    height: 44,
    borderWidth: 1.5,
    borderRadius: 24,
    alignItems: "center",
  },
  symbol: { width: 52, height: 48, borderRadius: 16, alignItems: "center" },
  nameInput: {
    fontFamily: "GeistMedium",
    color: ink,
    fontSize: 24,
    textAlign: "center",
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderColor: "#3a3e44",
  },
  search: {
    backgroundColor: "#1a1a1e",
    borderRadius: 16,
    padding: 14,
    color: ink,
    fontFamily: "Geist",
    fontSize: 14,
  },
  chat: {
    flexDirection: "row",
    gap: 12,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
    minHeight: 64,
    alignItems: "center",
  },
  avatar: { width: 36, height: 36, borderRadius: 12 },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 24,
    backgroundColor: paper,
  },
  primary: { minHeight: 54, borderRadius: 28, alignItems: "center" },
  number: {
    width: 30,
    height: 30,
    borderRadius: 15,
    textAlign: "center",
    lineHeight: 30,
  },
  laptop: {
    width: 160,
    height: 134,
    borderWidth: 5,
    borderColor: "#424756",
    borderRadius: 12,
    backgroundColor: paper,
    alignItems: "center",
    paddingTop: 8,
  },
  laptopBase: {
    height: 8,
    width: 190,
    backgroundColor: "#697080",
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 14,
  },
  phone: {
    position: "absolute",
    right: 35,
    top: 88,
    width: 59,
    height: 104,
    borderWidth: 4,
    borderRadius: 13,
    backgroundColor: paper,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "9deg" }],
  },
});
