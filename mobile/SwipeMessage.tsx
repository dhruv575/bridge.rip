import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import {
  GestureDetector,
  usePanGesture,
  useLongPressGesture,
  useCompetingGestures,
} from "react-native-gesture-handler";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  ReduceMotion,
  useReducedMotion,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { selectionFeedback } from "./haptics";
import { Icon } from "./Ui";

export function SwipeMessage({
  children,
  onReply,
  onHold,
  style,
}: {
  children: ReactNode;
  onReply: () => void;
  onHold: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const offset = useSharedValue(0),
    armed = useSharedValue(false),
    ticked = useSharedValue(false);
  const reduced = useReducedMotion();
  const pan = usePanGesture({
    hitSlop: { left: -24 },
    activeOffsetX: 16,
    failOffsetY: [-10, 10],
    failOffsetX: -8,
    maxPointers: 1,
    onBegin: () => {
      "worklet";
      armed.set(false);
      ticked.set(false);
    },
    onUpdate: (e) => {
      "worklet";
      const x = Math.max(0, e.translationX);
      offset.set(Math.min(x, 80));
      armed.set(x >= 56);
      if (x >= 56 && !ticked.get()) {
        ticked.set(true);
        scheduleOnRN(selectionFeedback);
      }
    },
    onDeactivate: (e) => {
      "worklet";
      if (!e.canceled && armed.get()) scheduleOnRN(onReply);
    },
    onFinalize: () => {
      "worklet";
      offset.set(
        withSpring(0, {
          duration: 320,
          dampingRatio: 1,
          reduceMotion: ReduceMotion.System,
        }),
      );
      armed.set(false);
    },
  });
  const hold = useLongPressGesture({
    minDuration: 400,
    maxDistance: 10,
    onActivate: () => {
      "worklet";
      scheduleOnRN(selectionFeedback);
      scheduleOnRN(onHold);
    },
  });
  const gesture = useCompetingGestures(pan, hold);
  const movement = useAnimatedStyle(() => ({
    transform: [{ translateX: reduced ? 0 : offset.get() }],
  }));
  const hint = useAnimatedStyle(() => ({
    opacity: Math.min(1, offset.get() / 50),
  }));
  return (
    <View>
      <Animated.View
        pointerEvents="none"
        style={[{ position: "absolute", left: 4, top: 16 }, hint]}
      >
        <Icon name="reply" />
      </Animated.View>
      <GestureDetector gesture={gesture}>
        <Animated.View
          style={[style, movement]}
          accessibilityActions={[
            { name: "reply", label: "Reply" },
            { name: "actions", label: "React or more actions" },
          ]}
          onAccessibilityAction={(e) => {
            if (e.nativeEvent.actionName === "reply") onReply();
            else onHold();
          }}
        >
          {children}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
