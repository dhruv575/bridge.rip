import {useContext,useMemo,type ReactNode} from "react";
import {DrawerGestureContext} from "react-native-drawer-layout";
import {isAvatarTouch} from "./chatGestureLayout";
import { View, type StyleProp, type ViewStyle } from "react-native";
import {
  GestureDetector,
  Gesture,
} from "react-native-gesture-handler";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  ReduceMotion,
  useReducedMotion,
  measure,
  type AnimatedRef,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { selectionFeedback } from "./haptics";
import { Icon } from "./Ui";

export function SwipeMessage({
  children,
  onReply,
  onHold,
  style,
  avatarRef,
  reserveAvatarColumn=false,
}: {
  children: ReactNode;
  onReply: () => void;
  onHold: () => void;
  style?: StyleProp<ViewStyle>;
  avatarRef?:AnimatedRef<View>;
  reserveAvatarColumn?:boolean;
}) {
  const offset = useSharedValue(0),
    armed = useSharedValue(false),
    ticked = useSharedValue(false),
    eligible = useSharedValue(true);
  const reduced = useReducedMotion();
  const drawer=useContext(DrawerGestureContext);
  const gesture=useMemo(()=>{
    const gate=(e:Parameters<Parameters<ReturnType<typeof Gesture.Pan>["onTouchesDown"]>[0]>[0],manager:Parameters<Parameters<ReturnType<typeof Gesture.Pan>["onTouchesDown"]>[0]>[1])=>{
      "worklet";
      const touch=e.changedTouches[0];
      eligible.set(true);
      if(!reserveAvatarColumn||!touch||touch.x>=53)return;
      const avatar=avatarRef?measure(avatarRef):null;
      eligible.set(isAvatarTouch(touch.absoluteX,touch.absoluteY,avatar));
      if(!eligible.get())manager.fail();
    };
    const pan=Gesture.Pan().activeOffsetX(16).failOffsetY([-10,10]).failOffsetX(-8).maxPointers(1)
.onTouchesDown(gate).onTouchesMove((_e,manager)=>{ "worklet"; if(!eligible.get())manager.fail();})
      .onBegin(()=>{
        "worklet";
        armed.set(false);ticked.set(false);
      }).onUpdate(e=>{
        "worklet";
        if(!eligible.get())return;
        const x=Math.max(0,e.translationX);
        offset.set(Math.min(x,80));armed.set(x>=56);
        if(x>=56&&!ticked.get()){ticked.set(true);scheduleOnRN(selectionFeedback);}
      }).onEnd((_e,success)=>{
        "worklet";
        if(success&&eligible.get()&&armed.get())scheduleOnRN(onReply);
      }).onFinalize(()=>{
        "worklet";
        offset.set(withSpring(0,{duration:320,dampingRatio:1,reduceMotion:ReduceMotion.System}));armed.set(false);
      });
    const hold=Gesture.LongPress().minDuration(400).maxDistance(10).onTouchesDown(gate).onTouchesMove((_e,manager)=>{ "worklet"; if(!eligible.get())manager.fail();}).onStart(()=>{
      "worklet";
      if(!eligible.get())return;
      scheduleOnRN(selectionFeedback);scheduleOnRN(onHold);
    });
    // Drawer waits for the row to reject the blank avatar column; accepted
    // avatar/body gestures own their touch stream through completion.
    if(drawer){pan.blocksExternalGesture(drawer);hold.blocksExternalGesture(drawer);}
    return Gesture.Race(pan,hold);
  },[drawer,avatarRef,reserveAvatarColumn,onReply,onHold,armed,ticked,offset,eligible]);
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
