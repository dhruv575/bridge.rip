import {useEffect,useRef} from "react";
import {AccessibilityInfo,Animated,Easing,Text,View} from "react-native";
import {BrandMark} from "./BrandMark";
import {colors} from "../vendor/cosign-ui/src/native/tokens";
export function BridgeSplash(){
 const reveal=useRef(new Animated.Value(0)).current;
 useEffect(()=>{let alive=true;void AccessibilityInfo.isReduceMotionEnabled().then(reduced=>{if(!alive)return;if(reduced)reveal.setValue(1);else Animated.timing(reveal,{toValue:1,duration:650,easing:Easing.out(Easing.cubic),useNativeDriver:true}).start();});return()=>{alive=false;reveal.stopAnimation();};},[reveal]);
 return <View accessibilityLabel="Opening Bridge" style={{flex:1,backgroundColor:colors.background,alignItems:"center",justifyContent:"center"}}>
  <Animated.View style={{alignItems:"center",gap:22,opacity:reveal,transform:[{translateY:reveal.interpolate({inputRange:[0,1],outputRange:[12,0]})},{scale:reveal.interpolate({inputRange:[0,1],outputRange:[.88,1]})}]}}><BrandMark size={76}/><Text style={{color:colors.foreground,fontSize:25,fontWeight:"500",letterSpacing:-.6}}>Bridge</Text></Animated.View>
 </View>;
}
