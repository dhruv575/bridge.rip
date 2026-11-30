import {useEffect,useRef,type ReactNode, type ComponentRef} from "react";
import {View} from "react-native";
import Animated,{useSharedValue,useAnimatedStyle,withTiming,Easing} from "react-native-reanimated";
import {useMotionPreference} from "./Motion";
export type ConversationOrigin={x:number;y:number;width:number;height:number};

/** Animate the actual identity into its measured header position; no screenshot clone. */
export function ConversationMotion({identity,origin,children}:{identity:string;origin:ConversationOrigin|null;children:ReactNode}) {
 const anchor=useRef<ComponentRef<typeof View>>(null),reduced=useMotionPreference();
 const x=useSharedValue(0),y=useSharedValue(0),scale=useSharedValue(1);
 useEffect(()=>{
   let alive=true;
   if(reduced||!origin){x.set(0);y.set(0);scale.set(1);return;}
   const frame=requestAnimationFrame(()=>anchor.current?.measureInWindow((left,top)=>{
     if(!alive)return;
     x.set(origin.x-left);y.set(origin.y-top);scale.set(.94);
     const config={duration:340,easing:Easing.bezier(.22,1,.36,1)};
     x.set(withTiming(0,config));y.set(withTiming(0,config));scale.set(withTiming(1,config));
   }));
   return()=>{alive=false;cancelAnimationFrame(frame);};
 },[identity,origin,reduced]);
 const motion=useAnimatedStyle(()=>({transform:[{translateX:x.get()},{translateY:y.get()},{scale:scale.get()}]}));
 return <View ref={anchor} collapsable={false} style={{flex:1}}><Animated.View style={[{flexDirection:"row",alignItems:"center",gap:10},motion]}>{children}</Animated.View></View>;
}
