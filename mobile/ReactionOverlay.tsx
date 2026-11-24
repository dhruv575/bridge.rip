import {selectionFeedback} from "./haptics";
import {scheduleOnRN} from "react-native-worklets";
import Svg,{Defs,Mask,Rect} from "react-native-svg";
import {ReactionEmoji} from "./ReactionEmoji";
import {reactionLayout,type ReactionRect} from "./reactionLayout";
import {useEffect,useState,useRef,type ReactNode,type RefObject,type ComponentRef} from "react";
import {Modal,Pressable,View,ScrollView,Keyboard,useWindowDimensions} from "react-native";
import {useSafeAreaInsets} from "react-native-safe-area-context";
import {GlassSurface} from "./GlassSurface";
import {Body} from "../vendor/cosign-ui/src/native";
import {ActionButton} from "./Ui";
import type {Message} from "../src/api";
import Animated,{useSharedValue,useAnimatedStyle,withSpring,withTiming,cancelAnimation,ReduceMotion} from "react-native-reanimated";
export function ReactionOverlay({visible,onClose,onDismiss,anchor,reactions,selected,onSelect,busy,onReact,error,children}:{visible:boolean;onClose:()=>void;onDismiss?:()=>void;anchor:RefObject<ComponentRef<typeof View>|null>;reactions:NonNullable<Message["reactions"]>;selected:string|null;onSelect:(v:string|null)=>void;busy:boolean;error?:string;onReact:(emoji:string,remove:boolean)=>void;children:ReactNode}) {
 const {width,height}=useWindowDimensions(),insets=useSafeAreaInsets();
 const [rect,setRect]=useState<ReactionRect|null>(null),[expanded,setExpanded]=useState(false),[tools,setTools]=useState(false);
 const [present,setPresent]=useState(false);
 const requested=useRef(visible);requested.current=visible;
 const progress=useSharedValue(0),people=useSharedValue(0);
 const motion=useAnimatedStyle(()=>({transform:[{scale:.94+.06*progress.get()},{translateY:6*(1-progress.get())}]}));
 const backdrop=useAnimatedStyle(()=>({opacity:progress.get()}));
 const peopleMotion=useAnimatedStyle(()=>({width:96+(width-128)*people.get(),left:(width/2-48)*(1-people.get())+16*people.get(),height:90+38*people.get()}));
 const finishClose=()=>{if(!requested.current){setPresent(false);setRect(null);setExpanded(false);setTools(false);onDismiss?.();}};
 useEffect(()=>{people.set(withTiming(expanded?1:0,{duration:220,reduceMotion:ReduceMotion.System}));},[expanded]);
 useEffect(()=>{
  cancelAnimation(progress);
  if(!visible){progress.set(withTiming(0,{duration:140,reduceMotion:ReduceMotion.System},finished=>{if(finished)scheduleOnRN(finishClose);}));return;}
  if(present)progress.set(withSpring(1,{duration:260,dampingRatio:.88,reduceMotion:ReduceMotion.System}));
  setPresent(true);
  let alive=true;
  const measure=()=>anchor.current?.measureInWindow((x,y,width,height)=>{if(alive&&width>0&&height>0)setRect({x,y,width,height});});
  measure();
  const hidden=Keyboard.addListener("keyboardDidHide",measure);
  Keyboard.dismiss();

  return()=>{alive=false;hidden.remove();};
 },[visible,width,height,anchor]);
 const reaction=reactions.find(r=>r.emoji===selected)??reactions[0];
 const layout=rect?reactionLayout(rect,width,height,insets.top,insets.bottom):null;
 const top=layout?.barTop??0;
 const focus=layout?.focus;
 const menuTop=top+60+8;
 const menuBelow=menuTop+210<=height-insets.bottom;

 return <Modal transparent visible={present&&!!layout} onShow={()=>progress.set(withSpring(1,{duration:260,dampingRatio:.88,reduceMotion:ReduceMotion.System}))} animationType="none" statusBarTranslucent onRequestClose={onClose}><View style={{flex:1}} accessibilityViewIsModal onAccessibilityEscape={onClose}>
  <Pressable accessibilityRole="button" accessibilityLabel="Close reactions" onPress={onClose} style={{position:"absolute",inset:0}}/>
  {focus&&<Animated.View pointerEvents="none" style={[{position:"absolute",inset:0},backdrop]}>
    <View testID="reaction-focus" style={{position:"absolute",left:focus.x,top:focus.y,width:focus.width,height:focus.height}}/>
    <Svg width={width} height={height}>
      <Defs><Mask id="message-focus"><Rect width={width} height={height} fill="white"/><Rect x={rect!.x} y={rect!.y} width={rect!.width} height={rect!.height} rx={20} fill="black"/></Mask></Defs>
      <Rect width={width} height={height} fill="#000" fillOpacity={0.53} mask="url(#message-focus)"/>
    </Svg>
  </Animated.View>}
  {!!reaction && <Animated.View testID="reaction-people" style={[motion,peopleMotion,{position:"absolute",top:layout?.peopleTop}]}>
   <GlassSurface style={{borderRadius:28,overflow:"hidden",height:"100%"}}>
    <Pressable accessibilityRole="button" accessibilityLabel="Show people who reacted" onPress={()=>{selectionFeedback();setExpanded(v=>!v);}} style={{padding:10,alignItems:"center",gap:4}}>
     <View style={{flexDirection:"row",alignItems:"center",gap:8}}><ReactionEmoji value={reaction.emoji} size={26}/>{expanded&&<Body style={{fontSize:15,lineHeight:20}}>{reaction.count}</Body>}</View>
     {!expanded&&<View style={{flexDirection:"row"}}>{reaction.people.slice(0,3).map((name,i)=><View key={i} style={{width:28,height:28,borderRadius:14,backgroundColor:"#56506a",marginLeft:i?-8:0,borderWidth:2,borderColor:"#29292d",alignItems:"center",justifyContent:"center"}}><Body style={{fontSize:10,lineHeight:14}}>{name.split(" ").map(n=>n[0]).slice(0,2).join("")}</Body></View>)}</View>}
    </Pressable>
    {expanded&&<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{paddingHorizontal:14,paddingBottom:14,gap:14}}>{reaction.people.map((name,i)=><View key={i} style={{width:54,alignItems:"center",gap:5}}><View style={{width:44,height:44,flexShrink:0,borderRadius:22,backgroundColor:"#56506a",alignItems:"center",justifyContent:"center"}}><Body style={{fontSize:15,lineHeight:20}}>{name.split(" ").map(n=>n[0]).slice(0,2).join("")}</Body></View><Body numberOfLines={1} style={{fontSize:11,lineHeight:15}}>{name.split(" ")[0]}</Body></View>)}</ScrollView>}
   </GlassSurface>
  </Animated.View>}
  <Animated.View style={[motion,{position:"absolute",top,left:12,right:12,gap:10}]}>
   <GlassSurface style={{borderRadius:30,height:60,overflow:"hidden"}}><ScrollView testID="reaction-strip" horizontal showsHorizontalScrollIndicator={false} style={{height:60,flexGrow:0}} contentContainerStyle={{height:60,paddingHorizontal:8,alignItems:"center",gap:4}}>
    {[...new Set(["\u2764\ufe0f","\u{1f44d}","\u{1f44e}","\u{1f602}","\u203c\ufe0f","\u2753","\u{1f606}",...reactions.map(r=>r.emoji)])].map(emoji=>{const mine=!!reactions.find(r=>r.emoji===emoji)?.mine;return <Pressable key={emoji} accessibilityRole="button" accessibilityLabel={`${mine?"Remove":"React with"} ${emoji}`} accessibilityState={{selected:mine,disabled:busy}} disabled={busy} onPress={()=>onReact(emoji,mine)} onLongPress={()=>{selectionFeedback();onSelect(emoji);setExpanded(true);}} style={({pressed})=>({width:44,height:44,flexShrink:0,borderRadius:22,backgroundColor:mine?"#1689f8":pressed?"#ffffff18":"transparent",transform:[{scale:pressed?.9:1}],alignItems:"center",justifyContent:"center"})}><ReactionEmoji value={emoji}/></Pressable>;})}
   <ActionButton label="More message actions" icon="more" onPress={()=>{selectionFeedback();setTools(v=>!v);}}/>
   </ScrollView></GlassSurface>
   {!!error && <GlassSurface style={{borderRadius:16,padding:12}}><Body accessibilityRole="alert" style={{color:"#f28b82",fontSize:13}}>{error}</Body></GlassSurface>}
   {tools && <GlassSurface style={{position:"absolute",right:0,top:menuBelow?68:undefined,bottom:menuBelow?undefined:68,borderRadius:22,overflow:"hidden",width:Math.min(280,width-24)}}><ScrollView style={{maxHeight:210}} contentContainerStyle={{padding:5}}>{children}</ScrollView></GlassSurface>}
  </Animated.View>
 </View></Modal>;
}
