import type { ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { Body, Button } from "../vendor/cosign-ui/src/native";
import { colors } from "../vendor/cosign-ui/src/native/tokens";
import { selectionFeedback } from "./haptics";

const paths = {
  expand: "M14 3h7v7M21 3l-7 7M10 21H3v-7M3 21l7-7",
  collapse: "M21 3l-7 7m0-7v7h7M3 21l7-7m-7 0h7v7",
  mention: "M16 8v6a2 2 0 0 0 4 0v-2a8 8 0 1 0-3 6M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  sendPlane: "m4 4 17 8-17 8 3-8-3-8Zm3 8h14",
  share: "M12 15V2m-4 4 4-4 4 4M6 9H3v13h18V9h-3",
  pause: "M8 5v14M16 5v14",
  copy: "M9 9h12v12H9ZM5 15H3V3h12v2",
  bookmark: "M6 3h12v18l-6-4-6 4Z",
  people: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8M17 4a4 4 0 0 1 0 8M22 21v-2a4 4 0 0 0-3-4",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2",
  trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7",
  smile: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M8 14s4 5 8 0M8 9h.01M16 9h.01",

  back: "m14 5-7 7 7 7",
  close: "m6 6 12 12M6 18 18 6",
  send: "M12 19V5m-6 6 6-6 6 6",
  plus: "M12 5v14M5 12h14",
  reply: "m9 5-6 6 6 6M3 11h10a7 7 0 0 1 7 7",
  search: "M21 21l-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
  chat: "M21 11a9 9 0 0 1-9 9H3l2-5a9 9 0 1 1 16-4Z",
  hash: "m9 3-2 18M17 3l-2 18M4 8h17M3 16h17",
  photo: "M3 3h18v18H3ZM3 16l5-5 4 4 4-6 5 7M8 7h.01",
  file: "M6 2h8l4 4v16H6ZM14 2v5h5",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  down: "m6 9 6 6 6-6",
  check: "m5 12 4 4L19 6",
  settings:
    "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2",
  play: "m8 5 11 7-11 7V5Z",
  volume: "m11 5-6 4H2v6h3l6 4V5ZM15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14",
};
export function Icon({
  name,
  size = 22,
  color = colors.foreground,
}: {
  name: keyof typeof paths;
  size?: number;
  color?: string;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessible={false}
    >
      <Path d={paths[name]} />
    </Svg>
  );
}
export function ActionButton({
  label,
  icon,
  onPress,
  disabled = false,
}: {
  label: string;
  icon: keyof typeof paths;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={() => {
        selectionFeedback();
        onPress();
      }}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 22,
        backgroundColor: pressed ? colors.surface : "transparent",
        opacity: disabled ? 0.4 : 1,
      })}
    >
      <Icon name={icon} />
    </Pressable>
  );
}
export function LoadingRows({
  count = 5,
  chat = false,
}: {
  count?: number;
  chat?: boolean;
}) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={chat ? "Loading messages" : "Loading conversations"}
      style={{ gap: 22, padding: 20 }}
    >
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          style={{
            flexDirection: "row",
            gap: 12,
            alignSelf: chat && i % 3 === 1 ? "flex-end" : "stretch",
          }}
        >
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: chat ? 12 : 18,
              backgroundColor: colors.surface,
            }}
          />
          <View style={{ flex: 1, gap: 9, paddingTop: 4 }}>
            <View
              style={{
                width: i % 2 ? "48%" : "65%",
                height: 12,
                borderRadius: 6,
                backgroundColor: colors.surface,
              }}
            />
            <View
              style={{
                width: i % 2 ? "76%" : "90%",
                height: 10,
                borderRadius: 5,
                backgroundColor: colors.surfaceSubtle,
              }}
            />
          </View>
        </View>
      ))}
    </View>
  );
}
export function EmptyState({
  title,
  detail,
  onRetry,
}: {
  title: string;
  detail?: string;
  onRetry?: () => void;
}) {
  return (
    <View style={{ padding: 32, gap: 12, alignItems: "center" }}>
      <Body
        style={{ fontFamily: "GeistMedium", fontSize: 17, textAlign: "center" }}
      >
        {title}
      </Body>
      {detail && (
        <Body
          style={{ color: colors.muted, textAlign: "center", lineHeight: 21 }}
        >
          {detail}
        </Body>
      )}
      {onRetry && <Button secondary title="Try again" onPress={onRetry} />}
    </View>
  );
}
export function AppSheet({
  visible,
  onClose,
  title,
  children,
  scroll = true,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  scroll?: boolean;
}) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
      allowSwipeDismissal
    >
      <SafeAreaView
        style={{ flex: 1, backgroundColor: "#1b1e22" }}
        edges={["left", "right", "bottom"]}
        onAccessibilityEscape={onClose}
      >
        <View
          style={{
            alignSelf: "center",
            width: 36,
            height: 5,
            borderRadius: 3,
            backgroundColor: colors.lineStrong,
            marginTop: 10,
          }}
        />
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 20,
            minHeight: 64,
            borderBottomWidth: 1,
            borderColor: colors.line,
          }}
        >
          <Body
            accessibilityRole="header"
            style={{ flex: 1, fontSize: 20, fontFamily: "GeistSemibold" }}
          >
            {title}
          </Body>
          <ActionButton label="Close" icon="close" onPress={onClose} />
        </View>
        {scroll ? (
          <ScrollView
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
          >
            {children}
          </ScrollView>
        ) : (
          children
        )}
      </SafeAreaView>
    </Modal>
  );
}
