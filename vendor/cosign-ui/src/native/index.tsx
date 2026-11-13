import { ControlPressable } from "./ControlPressable";
import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  Animated,
  Easing,
  Image,
  InputAccessoryView,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextProps,
  type TextInputProps,
  type TextInputInstance,
} from "react-native";
import { colors } from "./tokens";
import { CosignLoader } from "./CosignLoader";
import Svg, { Circle, Path, Rect, Defs, LinearGradient, Stop } from "react-native-svg";
const SheetInsetContext = createContext<number | null>(null);

export function Body({ style, ...props }: TextProps) {
  return <Text {...props} style={[styles.text, style]} />;
}

export function IconButton({
  label,
  onPress,
  children,
  disabled = false,
  busy = false,
  selected,
  expanded,
  style,
}: {
  label: string;
  onPress: () => void;
  children: ReactNode;
  disabled?: boolean;
  busy?: boolean;
  selected?: boolean;
  expanded?: boolean;
  style?: import("react-native").StyleProp<import("react-native").ViewStyle>;
}) {
  return (
    <ControlPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || busy, busy, selected, expanded }}
      aria-expanded={expanded}
      disabled={disabled || busy}
      onPress={onPress}
      pressRetentionOffset={16}
      style={({ pressed }) => [{
        minWidth: 44,
        minHeight: 44,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed || disabled || busy ? 0.55 : 1,
      }, style]}
    >
      {children}
    </ControlPressable>
  );
}

export function DropdownChevron({ open = false }: { open?: boolean }) {
  return <Svg width={12} height={12} viewBox="0 0 16 16" fill="none"
    stroke={colors.muted} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"
    accessible={Platform.OS === "web" ? undefined : false} style={{ flexShrink: 0, transform: [{ rotate: open ? "180deg" : "0deg" }] }}>
    <Path d="m4 6 4 4 4-4" />
  </Svg>;
}

export function Button({
  title,
  onPress,
  disabled,
  busy,
  secondary,
  small = false,
  testID,
  danger = false,
  expanded,
  dropdown = false,
  hint,
  row = false,
  quiet = false,
  rounded = false,
  pill = false,
  suggestion = false,
  evidence = false,
  align = "center",
  selected,
  icon,
  back = false,
  children,
  style,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  secondary?: boolean;
  small?: boolean;
  testID?: string;
  danger?: boolean;
  expanded?: boolean;
  dropdown?: boolean;
  hint?: string;
  row?: boolean;
  quiet?: boolean;
  rounded?: boolean;
  pill?: boolean;
  suggestion?: boolean;
  evidence?: boolean;
  align?: "center" | "start";
  selected?: boolean;
  icon?: ReactNode;
  back?: boolean;
  children?: ReactNode;
  style?: import("react-native").StyleProp<import("react-native").ViewStyle>;
}) {
  return (
    <ControlPressable
      motionEnabled={!quiet && !row}
      pressRetentionOffset={16}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={hint}
      aria-expanded={expanded}
      aria-pressed={selected}
      accessibilityState={{ disabled: disabled || busy, busy, expanded, selected }}
      hitSlop={small || suggestion ? 8 : undefined}
      testID={testID}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        small && { minHeight: 28, paddingVertical: 3, paddingHorizontal: 8, borderRadius: 6 },
        align === "start" && { justifyContent: "flex-start" },
        secondary && styles.secondary,
        rounded && { borderRadius: 10 },
        pill && { borderRadius: 999, paddingLeft: small ? 4 : 16, paddingRight: small ? 12 : 16 },
        suggestion && { minHeight: 32, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, borderColor: colors.line, backgroundColor: colors.surfaceSubtle },
        quiet && { borderWidth: 0, backgroundColor: "transparent", justifyContent: "flex-start", paddingHorizontal: 0 },
        evidence && { minHeight: 32, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, borderWidth: 0, backgroundColor: colors.surface, gap: 8 },
        row && { justifyContent: "flex-start", backgroundColor: colors.background, borderWidth: 0, borderBottomWidth: 1, borderColor: colors.line },
        danger && {
          backgroundColor: colors.danger,
          borderColor: colors.danger,
        },
        pressed && { opacity: 0.75 },
        (disabled || busy) && styles.dim,
        style,
      ]}
    >
      {!busy && (back ? <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={colors.foreground} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><Path d="M19 12H5m6-6-6 6 6 6" /></Svg> : icon)}
      {busy && (
        <CosignLoader size="small"
          color={secondary && !danger ? colors.foreground : colors.background}
        />
      )}
      {children ?? <Body
        style={{
          color: (secondary || row || quiet) && !danger ? colors.foreground : colors.background,
          fontSize: suggestion ? 13 : small ? 11 : 14,
          lineHeight: suggestion ? 18 : small ? 16 : 20,
          fontFamily: "GeistMedium",
          flexShrink: 1,
        }}
      >
        {title}
      </Body>}
      {dropdown && <DropdownChevron open={expanded} />}
    </ControlPressable>
  );
}

export function TextField({
  label,
  labelHidden = false,
  appearance = "boxed",
  onClear,
  editorRef,
  dismissible = false,
  ...props
}: TextInputProps & {
  label: string;
  labelHidden?: boolean;
  onClear?: () => void;
  editorRef?: React.RefObject<TextInputInstance | null>;
  dismissible?: boolean;
  appearance?: "boxed" | "underline" | "composer" | "postComposer" | "search" | "message" | "messageUnderline" | "headerSearch" | "note" | "reply" | "inlineIdentity";
}) {
  const inputRef = useRef<TextInputInstance>(null);
  const [focused, setFocused] = useState(false);
  const accessoryId = useId();
  const needsDone = Platform.OS === "ios" && !props.inputAccessoryViewID && (dismissible || ["number-pad", "decimal-pad", "phone-pad", "numeric"].includes(props.keyboardType ?? ""));
  const showClear = !!onClear && !!props.value?.length && props.editable !== false;
  const sheet = useContext(SheetInsetContext) !== null;
  return (
    <View style={styles.field}>
      {dismissible && Platform.OS !== "ios" && focused && <Button quiet title="Done" onPress={() => { inputRef.current?.blur(); Keyboard.dismiss(); }} style={{ alignSelf: "flex-end" }} />}
      {!labelHidden && <Body style={sheet ? { fontSize: 13, color: colors.mutedStrong } : undefined}>{label}</Body>}
      <View style={[{ position: "relative" }, appearance === "note" && { borderRadius: 12, borderWidth: 1, borderColor: focused ? colors.mutedStrong : colors.lineStrong, backgroundColor: colors.background, overflow: "hidden" }]}>
      <TextInput
        ref={node => { inputRef.current = node; if (editorRef) editorRef.current = node; }}
        inputAccessoryViewID={needsDone ? accessoryId : props.inputAccessoryViewID}
        returnKeyType={props.multiline ? "default" : appearance === "search" || appearance === "headerSearch" ? "search" : "done"}
        autoCapitalize={appearance === "search" || appearance === "headerSearch" ? "none" : undefined}
        autoCorrect={appearance === "search" || appearance === "headerSearch" ? false : undefined}
        {...props}
        accessibilityLabel={label}
        onFocus={event => { setFocused(true); props.onFocus?.(event); }}
        onBlur={event => { setFocused(false); props.onBlur?.(event); }}
        placeholderTextColor={colors.muted}
        style={[
          styles.text,
          styles.input,
          appearance === "underline" && {
            borderTopWidth: 0,
            borderLeftWidth: 0,
            borderRightWidth: 0,
            borderRadius: 0,
            paddingHorizontal: 0,
            fontSize: 14,
          },
          appearance === "search" && { minHeight: 44, borderRadius: 12, paddingVertical: 8, paddingLeft: 38, backgroundColor: colors.surfaceSubtle, borderColor: focused ? colors.mutedStrong : colors.line },
          appearance === "headerSearch" && { minHeight: 44, borderWidth: 0, borderRadius: 0, backgroundColor: "transparent", paddingVertical: 0, paddingLeft: 24, paddingRight: 0, fontSize: 16, outlineWidth: 0, outlineStyle: "solid" },
          appearance === "message" && { minHeight: 44, maxHeight: 160, borderWidth: 0, backgroundColor: "transparent", paddingHorizontal: 0, paddingVertical: 10, fontSize: 14, lineHeight: 22, textAlignVertical: "top" },
          appearance === "messageUnderline" && { minHeight: 37, maxHeight: 144, borderWidth: 0, borderBottomWidth: 1, borderColor: colors.line, borderRadius: 0, backgroundColor: "transparent", paddingHorizontal: 0, paddingVertical: 8, fontSize: 16, lineHeight: 20, textAlignVertical: "top", outlineWidth: 0, outlineStyle: "solid" },
          appearance === "reply" && { minHeight: 36, maxHeight: 192, borderWidth: 0, borderBottomWidth: 1, borderColor: focused ? colors.foreground : colors.line, borderRadius: 0, backgroundColor: "transparent", paddingHorizontal: 0, paddingVertical: 8, fontSize: 16, lineHeight: 22, textAlignVertical: "top", outlineWidth: 0, outlineStyle: "solid" },
          appearance === "inlineIdentity" && { minHeight: 44, borderWidth: 0, borderBottomWidth: 1, borderColor: focused ? colors.foreground : colors.line, borderRadius: 0, backgroundColor: "transparent", paddingHorizontal: 0, paddingVertical: 0, fontSize: 14, lineHeight: 20, outlineWidth: 0, outlineStyle: "solid" },
          appearance === "postComposer" && { borderWidth: 0, borderRadius: 0, backgroundColor: "transparent", padding: 0, minHeight: 180, fontSize: 17, lineHeight: 25, textAlignVertical: "top", outlineWidth: 0, outlineStyle: "solid" },
          appearance === "composer" && { borderWidth: 0, backgroundColor: "transparent", paddingHorizontal: 0, minHeight: 88, fontSize: 16, lineHeight: 24, textAlignVertical: "top" },
          sheet && appearance === "boxed" && { minHeight: 52, borderRadius: 12, borderColor: colors.line, backgroundColor: colors.surfaceSubtle, paddingHorizontal: 14, fontSize: 15, lineHeight: 22 },
          appearance === "note" && { minHeight: 132, maxHeight: 220, borderWidth: 0, borderRadius: 0, backgroundColor: "transparent", padding: 14, fontSize: 16, lineHeight: 24, textAlignVertical: "top", outlineWidth: 0, outlineStyle: "solid" },
          props.style,
          showClear && { paddingRight: 48 },
        ]}
      />
      {appearance === "search" && <View pointerEvents="none" accessible={false} style={{ position: "absolute", left: 12, top: 0, bottom: 0, justifyContent: "center" }}>
        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={1.7} strokeLinecap="round"><Circle cx={10.5} cy={10.5} r={6.5} /><Path d="m16 16 4.5 4.5" /></Svg>
      </View>}
      {needsDone && <InputAccessoryView nativeID={accessoryId}><View style={{ backgroundColor: colors.background, borderTopWidth: 1, borderColor: colors.line, paddingHorizontal: 16, alignItems: "flex-end" }}><Button quiet title="Done" onPress={Keyboard.dismiss} /></View></InputAccessoryView>}
      {showClear && <View style={{ position: "absolute", right: 0, top: 0, bottom: 0, justifyContent: "center" }}>
        <IconButton label={`Clear ${label.toLowerCase()}`} onPress={() => { onClear?.(); inputRef.current?.focus(); }}>
          <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={colors.mutedStrong} strokeWidth={1.5} strokeLinecap="round"><Path d="m6 6 12 12M18 6 6 18" /></Svg>
        </IconButton>
      </View>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  text: {
    fontFamily: "Geist",
    fontSize: 16,
    lineHeight: 24,
    color: colors.foreground,
  },
  heading: { fontSize: 21.6, lineHeight: 28 },
  button: {
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: colors.foreground,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  secondary: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  dim: { opacity: 0.55 },
  field: { gap: 8 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 4,
    padding: 12,
  },
  avatar: {
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  grow: { flex: 1, gap: 2 },
  muted: { color: colors.mutedStrong, fontSize: 14, lineHeight: 20 },
  row: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
  },
});
