import {shouldNavigateBack} from "./chatBackPolicy";
import type {ReactNode} from "react";
import {View,Keyboard} from "react-native";
import {GestureDetector,usePanGesture} from "react-native-gesture-handler";
import {scheduleOnRN} from "react-native-worklets";
import {selectionFeedback} from "./haptics";

/** Leftward navigation is separate from rightward swipe-to-reply. */
export function ChatBackGesture({children,enabled,onBack}:{children:ReactNode;enabled:boolean;onBack:()=>void}) {
  const back=()=>{Keyboard.dismiss();selectionFeedback();onBack();};
  const gesture=usePanGesture({
    enabled,maxPointers:1,activeOffsetX:-24,failOffsetX:12,failOffsetY:[-12,12],
    onDeactivate:e=>{
      "worklet";
      if(shouldNavigateBack(e.canceled,e.translationX,e.velocityX))scheduleOnRN(back);
    },
  });
  return <GestureDetector gesture={gesture}><View style={{flex:1}} collapsable={false}>{children}</View></GestureDetector>;
}
