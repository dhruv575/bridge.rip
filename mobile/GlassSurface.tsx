import { useEffect, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Platform,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import {
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from "expo-glass-effect";
import { colors } from "../vendor/cosign-ui/src/native/tokens";

// Same material/availability strategy as Agent Comms. Never animate opacity on glass ancestors.
export function GlassSurface({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const [opaque, setOpaque] = useState(true);
  useEffect(() => {
    if (Platform.OS !== "ios") return;
    let alive = true;
    void AccessibilityInfo.isReduceTransparencyEnabled()
      .then((v) => {
        if (alive) setOpaque(v);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener(
      "reduceTransparencyChanged",
      setOpaque,
    );
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return Platform.OS === "ios" &&
    !opaque &&
    isGlassEffectAPIAvailable() &&
    isLiquidGlassAvailable() ? (
    <GlassView colorScheme="dark" glassEffectStyle="regular" style={style}>
      {children}
    </GlassView>
  ) : (
    <View
      style={[
        style,
        {
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.line,
        },
      ]}
    >
      {children}
    </View>
  );
}
