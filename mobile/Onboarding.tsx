import {PrivateImage} from "./PrivateImage";
import * as ImagePicker from "expo-image-picker";
import {ImageManipulator, SaveFormat} from "expo-image-manipulator";
import {useEffect, useRef, useState} from "react";
import {Animated, AccessibilityInfo, Image, Pressable, KeyboardAvoidingView, Platform, ScrollView, View} from "react-native";
import * as Crypto from "expo-crypto";
import {Body, Button, TextField} from "../vendor/cosign-ui/src/native";
import {colors} from "../vendor/cosign-ui/src/native/tokens";
import {useFirstServer, type FirstServerSource} from "../src/useFirstServer";
import {Icon} from "./Ui";
import {saveServerWithDeadline} from "./serverSave";
import type {useServers} from "../src/useServers";

export function Onboarding({model,onClose,token="",server="",keyboardManaged=false}:{model?:ReturnType<typeof useServers>;onClose:()=>void;token?:string;server?:string;keyboardManaged?:boolean}){
  const source:FirstServerSource|undefined=model?{load:()=>saveServerWithDeadline(()=>model.availableChannels()),save:value=>saveServerWithDeadline(()=>model.save(value)),requestId:()=>Crypto.randomUUID()}:undefined;
  const f=useFirstServer(source),scale=useRef(new Animated.Value(1)).current,assembly=useRef(new Animated.Value(0)).current;
  useEffect(()=>{if(!f.done)return;let live=true;void AccessibilityInfo.isReduceMotionEnabled().then(reduced=>{if(!live)return;if(reduced){assembly.setValue(1);return;}scale.setValue(.92);Animated.parallel([Animated.spring(scale,{toValue:1,useNativeDriver:true,damping:18,stiffness:180}),Animated.timing(assembly,{toValue:1,duration:280,useNativeDriver:true})]).start();}).catch(()=>assembly.setValue(1));return()=>{live=false;scale.stopAnimation();assembly.stopAnimation();};},[f.done]);
  const [imageError,setImageError]=useState(""),[imageBusy,setImageBusy]=useState(false);
  const close=useRef(onClose);close.current=onClose;
  useEffect(()=>{if(!f.done||f.preview)return;const timer=setTimeout(()=>close.current(),350);return()=>clearTimeout(timer);},[f.done,f.preview]);
  async function chooseIcon(){
    if(imageBusy)return;setImageBusy(true);setImageError("");
    try{const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],allowsEditing:true,aspect:[1,1],quality:1});if(result.canceled)return;
      const context=ImageManipulator.manipulate(result.assets[0].uri);context.resize({width:128});const rendered=await context.renderAsync();const photo=await rendered.saveAsync({format:SaveFormat.PNG,base64:true});f.setIcon("data:image/png;base64,"+photo.base64);
    }catch(e){setImageError((e as Error).message);}finally{setImageBusy(false);}
  }
  const heading=f.done?f.name:f.step===0?"Your Signal conversations, together.":f.step===1?"Connect with your laptop":f.step===2?"Create your first server":`What belongs in ${f.name.trim()}?`;
  return <KeyboardAvoidingView enabled={!keyboardManaged} style={{flex:1,backgroundColor:colors.background}} behavior={Platform.OS==="ios"?"padding":undefined}>
    <View style={{paddingHorizontal:20,paddingTop:12,flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
      <Button quiet small title="Back" disabled={f.busy||f.step===(f.preview?0:2)||f.done} onPress={()=>f.setStep(f.step-1)}/>
      <Body style={{color:colors.muted,fontSize:12}}>{f.preview?"Preview · nothing is saved":"Signal connected"}</Body>
      {f.preview?<Button quiet small title="Close" onPress={onClose}/>:<Icon name="check" color={colors.accent}/>}
    </View>
    <View accessibilityRole="progressbar" accessibilityValue={{min:1,max:4,now:f.step+1}} accessibilityLabel="Setup progress" style={{flexDirection:"row",gap:5,paddingHorizontal:24,paddingTop:18}}>{[0,1,2,3].map(n=><View key={n} style={{height:3,flex:1,borderRadius:3,backgroundColor:n<=f.step?colors.accent:colors.line}}/>)}</View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:24,gap:22,flexGrow:1}}>
      <Animated.View style={{alignSelf:"center",alignItems:"center",justifyContent:"center",width:88,height:88,borderRadius:28,backgroundColor:colors.surfaceSubtle,borderWidth:1,borderColor:colors.line,marginVertical:14,transform:[{scale}]}}>
        {f.selected.slice(0,4).map((id,i)=>{const g=f.rows.find(g=>g.id===id),x=i%2?70:-70,y=i<2?-24:30;return <Animated.View key={id} accessible={false} style={{position:"absolute",left:28,top:28,width:32,height:32,borderRadius:12,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.line,alignItems:"center",justifyContent:"center",opacity:assembly.interpolate({inputRange:[0,1],outputRange:[1,0]}),transform:[{translateX:assembly.interpolate({inputRange:[0,1],outputRange:[x,0]})},{translateY:assembly.interpolate({inputRange:[0,1],outputRange:[y,0]})}]}}><Body style={{fontSize:12}}>{g?.name[0]||"·"}</Body></Animated.View>;})}
        <Pressable accessibilityRole="button" accessibilityLabel="Choose server icon" disabled={f.step!==2||imageBusy} onPress={()=>void chooseIcon()} style={{width:88,height:88,borderRadius:28,overflow:"hidden",alignItems:"center",justifyContent:"center"}}>{f.icon?<Image source={{uri:f.icon}} style={{width:88,height:88}}/>:<Body style={{fontSize:30,fontFamily:"GeistSemibold"}}>{f.name.trim().slice(0,2).toUpperCase()||"B"}</Body>}</Pressable>
      </Animated.View>
      {f.step===2&&<Button quiet small title={imageBusy?"Preparing icon…":"Choose an icon (optional)"} disabled={imageBusy} onPress={()=>void chooseIcon()}/>}
      {!!imageError&&<Body accessibilityRole="alert">{imageError}</Body>}
      <Body accessibilityRole="header" style={{fontSize:30,lineHeight:36,fontFamily:"GeistSemibold"}}>{heading}</Body>
      <Body style={{color:colors.mutedStrong,lineHeight:23}}>{f.done?(f.preview?"This is your preview. Nothing was created.":"Your conversations have a home."):f.step===0?"Organize your chats into spaces that feel like yours.":f.step===1?"Open bridge.rip on your laptop. Scan its QR code with Signal, then choose Continue on iPhone and scan the next code with Bridge.":f.step===2?"A server organizes your existing Signal chats. Start with a name.":"Choose the Signal chats you want here. You can change this later."}</Body>
      {f.step===2&&!f.done&&<TextField label="Server name" placeholder="Friends, work, weekend plans…" value={f.name} onChangeText={f.setName} maxLength={80} autoCapitalize="sentences" onSubmitEditing={()=>f.name.trim()&&f.setStep(3)}/>}
      {f.step===3&&!f.done&&<>
        <TextField label="Search Signal chats" labelHidden placeholder="Search chats" value={f.query} onChangeText={f.setQuery} appearance="search"/>
        {f.loading&&!f.rows.length&&<Body accessibilityRole="status">Finding your Signal chats…</Body>}
        {f.visible.map(g=><Button key={g.id} row title={g.name} selected={f.selected.includes(g.id)} disabled={f.busy} onPress={()=>f.toggle(g.id)}><View style={{width:36,height:36,borderRadius:12,backgroundColor:colors.surfaceSubtle,alignItems:"center",justifyContent:"center"}}>{g.avatar?<PrivateImage source={{uri:server+g.avatar,headers:{Authorization:"Bearer "+token}}} style={{width:36,height:36,borderRadius:12}}/>:<Body>{g.name[0]}</Body>}</View><Body style={{flex:1}}>{g.name}</Body><Icon name={f.selected.includes(g.id)?"check":"plus"} color={f.selected.includes(g.id)?colors.accent:colors.muted}/></Button>)}
        {!f.loading&&!f.visible.length&&<Body style={{color:colors.muted}}>{f.rows.length?"No chats match your search.":"No Signal groups yet. We’ll keep checking while you’re here."}</Body>}
        {!f.preview&&<Button quiet small title="Refresh chats" disabled={f.loading} onPress={f.retry}/>}
      </>}
      {f.done&&f.rows.filter(g=>f.selected.includes(g.id)).map(g=><View key={g.id} style={{paddingVertical:14,borderBottomWidth:1,borderColor:colors.line,flexDirection:"row",gap:12}}><Icon name="chat"/><Body>{g.name}</Body></View>)}
      {!!f.error&&<Body accessibilityRole="alert" style={{color:colors.danger}}>{f.error}</Body>}
    </ScrollView>
    <View style={{padding:20,paddingTop:12,borderTopWidth:1,borderColor:colors.line}}>
      <Button title={f.done?(f.preview?"Finish preview":"Open server"):f.step===0?"Connect Signal":f.step===1?"Simulate connection":f.step===2?"Choose chats":`${f.preview?"Preview server":"Create server"} · ${f.selected.length} chats`} busy={f.busy} disabled={imageBusy|| (f.step===2?!f.name.trim():f.step===3&&!f.done?!f.selected.length:false)} onPress={()=>{if(f.done)onClose();else if(f.step<3)f.setStep(f.step+1);else void f.create();}}/>
    </View>
  </KeyboardAvoidingView>;
}
