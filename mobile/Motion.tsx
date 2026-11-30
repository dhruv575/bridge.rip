import {useEffect, useRef, useState, type ReactNode} from "react";
import {AccessibilityInfo, type StyleProp, type ViewStyle} from "react-native";
import Animated, {useAnimatedStyle, useSharedValue, withTiming, Easing, cancelAnimation} from "react-native-reanimated";
export function useMotionPreference() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {if(alive)setReduced(value);}).catch(()=>{});
    const listener = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => {alive=false;listener.remove();};
  }, []);
  return reduced;
}
/** Reposition a mounted surface on explicit navigation, never a refresh. */
export function MotionStage({identity, direction=1, distance=24, children, style}: {
  identity: string | number; direction?: number; distance?: number; children: ReactNode; style?: StyleProp<ViewStyle>;
}) {
  const reduced=useMotionPreference(), x=useSharedValue(0), previous=useRef(identity);
  useEffect(()=>{
    if(previous.current===identity)return;
    previous.current=identity;
    cancelAnimation(x);x.set(reduced?0:direction*distance);
    x.set(withTiming(0,{duration:reduced?0:240,easing:Easing.out(Easing.cubic)}));
  },[identity,reduced,direction,distance]);
  useEffect(()=>{if(reduced){cancelAnimation(x);x.set(0);}},[reduced]);
  const motion=useAnimatedStyle(()=>({transform:[{translateX:x.get()}]}));
  return <Animated.View style={[style,motion]}>{children}</Animated.View>;
}
