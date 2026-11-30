import {useEffect,useState} from "react";
import {View,StyleSheet,useWindowDimensions} from "react-native";
import Animated,{useSharedValue,useAnimatedStyle,withTiming,Easing,cancelAnimation} from "react-native-reanimated";
import {scheduleOnRN} from "react-native-worklets";
import Svg,{Path,Defs,ClipPath,Rect} from "react-native-svg";
import {brandPath} from "../src/brand";
import {BrandMark} from "./BrandMark";
import {colors} from "../vendor/cosign-ui/src/native/tokens";
import {useMotionPreference} from "./Motion";
export function BridgeSplash(){
 return <View accessibilityLabel="Opening Bridge" style={{flex:1,backgroundColor:colors.background,alignItems:"center",justifyContent:"center"}}><BrandMark size={88}/></View>;
}
/** The real destination stays mounted beneath two sliding launch panels. */
export function BridgeReveal({ready}:{ready:boolean}) {
 const {width}=useWindowDimensions(),reduced=useMotionPreference();
 const [present,setPresent]=useState(true),[elapsed,setElapsed]=useState(false);
 const progress=useSharedValue(0);
 useEffect(()=>{const timer=setTimeout(()=>setElapsed(true),1600);return()=>clearTimeout(timer);},[]);
 useEffect(()=>{
   if(!ready&&!elapsed)return;
   progress.set(withTiming(1,{duration:reduced?180:800,easing:Easing.bezier(.65,0,.35,1)},finished=>{if(finished)scheduleOnRN(setPresent,false);}));
   return()=>cancelAnimation(progress);
 },[ready,elapsed,reduced]);
 const left=useAnimatedStyle(()=>({transform:[{translateX:reduced?0:-progress.get()*(width/2+48)}]}));
 const right=useAnimatedStyle(()=>({transform:[{translateX:reduced?0:progress.get()*(width/2+48)}]}));
 const fade=useAnimatedStyle(()=>({opacity:reduced?1-progress.get():1}));
 if(!present)return null;
 return <Animated.View testID="bridge-reveal" pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill,{zIndex:100,overflow:"hidden"},fade]}>
  {([0,1] as const).map(side=><Animated.View key={side} style={[{position:"absolute",top:0,bottom:0,width:width/2+1,left:side?width/2:0,backgroundColor:colors.background,justifyContent:"center"},side?right:left]}>
    <View style={{position:"absolute",top:"50%",marginTop:-44,width:88,height:88,left:side?-44:width/2-44}}>
      <Svg width={88} height={88} viewBox="0 0 100 100"><Defs><ClipPath id={`half-${side}`}><Rect x={side?50:0} y={0} width={50} height={100}/></ClipPath></Defs><Path d={brandPath} fill={colors.foreground} clipPath={`url(#half-${side})`}/></Svg>
    </View>
  </Animated.View>)}
 </Animated.View>;
}
