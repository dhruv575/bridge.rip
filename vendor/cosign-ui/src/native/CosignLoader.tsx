import { useReducedMotion } from "./useReducedMotion";
import { useEffect, useState } from "react";
import { Animated, AppState, Easing, View, type ColorValue, type StyleProp, type ViewStyle } from "react-native";
import { CosignMark } from "./CosignMark";
import { colors } from "./tokens";

/** An outward pulse through the original logo's center and concentric rings. */
export function CosignLoader({ size = 32, color = colors.foreground, style, accessibilityLabel = "Loading" }: {
  size?: number | "small" | "large"; color?: ColorValue; style?: StyleProp<ViewStyle>; accessibilityLabel?: string;
}) {
  const pixels = size === "small" ? 18 : size === "large" ? 36 : size;
  const [rings] = useState(() => [new Animated.Value(1), new Animated.Value(1), new Animated.Value(1)]);
  const reduceMotion = useReducedMotion();
  const [active, setActive] = useState(AppState.currentState === "active");
  useEffect(() => {
    const app = AppState.addEventListener("change", state => setActive(state === "active"));
    return () => app.remove();
  }, []);
  useEffect(() => {
    if (reduceMotion || !active) { rings.forEach(ring => ring.setValue(1)); return; }
    const animations = rings.map((ring, index) => {
      ring.setValue(0);
      return Animated.loop(Animated.sequence([
        // Animated.delay creates an interaction handle. A looping loader must
        // never block VirtualizedList's runAfterInteractions render batches.
        Animated.timing(ring, { toValue: 0, duration: index * 140, useNativeDriver: true, isInteraction: false }),
        Animated.timing(ring, { toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: true, isInteraction: false }),
        Animated.timing(ring, { toValue: 0, duration: 620, easing: Easing.inOut(Easing.cubic), useNativeDriver: true, isInteraction: false }),
        Animated.timing(ring, { toValue: 0, duration: 500 - index * 140, useNativeDriver: true, isInteraction: false }),
      ]));
    });
    animations.forEach(animation => animation.start());
    return () => animations.forEach(animation => animation.stop());
  }, [rings, reduceMotion, active]);
  return <View accessibilityRole="progressbar" accessibilityLabel={accessibilityLabel} accessibilityState={{ busy: true }} style={[{ alignItems: "center", justifyContent: "center" }, style]}>
    <View style={{ width: pixels, height: pixels }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {rings.map((ring, index) => <Animated.View key={index} style={{ position: "absolute", inset: 0,
        opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }),
        transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }],
      }}><CosignMark size={pixels} color={color} layer={index as 0 | 1 | 2} /></Animated.View>)}
    </View>
  </View>;
}
