import {Text} from "react-native";
/** Emoji use the system emoji font, never Body's fixed text line height. */
export function ReactionEmoji({value,size=28}:{value:string;size?:number}) {
 return <Text testID="reaction-emoji" allowFontScaling={false} style={{fontSize:size,lineHeight:size+12,height:size+12,textAlign:"center",includeFontPadding:false,color:"white"}}>{value}</Text>;
}
