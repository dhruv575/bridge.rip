import type {ReactNode} from "react";
import {View} from "react-native";
import {CHAT_NAVIGATION_LANE} from "./chatGestureLayout";

/** Empty layout space, not a gesture overlay: only the parent drawer owns it. */
export function ChatNavigationLane({children}:{children:ReactNode}) {
  return <View style={{flex:1,flexDirection:"row"}}>
    <View testID="chat-navigation-lane" accessible={false} style={{width:CHAT_NAVIGATION_LANE,flexShrink:0}}/>
    <View testID="chat-transcript-surface" style={{flex:1,minWidth:0}}>{children}</View>
  </View>;
}
