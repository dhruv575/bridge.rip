import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

/** Browser preview of the native material; never substituted for iOS GlassView. */
export function GlassSurface({children, style}: {children:ReactNode; style?:StyleProp<ViewStyle>}) {
  const [opaque,setOpaque]=useState(false);
  useEffect(()=>{
    const query=window.matchMedia("(prefers-reduced-transparency: reduce), (prefers-contrast: more)");
    const update=()=>setOpaque(query.matches);
    update(); query.addEventListener("change",update);
    return ()=>query.removeEventListener("change",update);
  },[]);
  const material={
    backgroundColor:opaque?"#24252c":"rgba(36,37,44,.74)",
    backgroundImage:opaque?"none":"linear-gradient(135deg, #ffffff13, #ffffff03 42%, #b9cbff08)",
    backdropFilter:opaque?"none":"blur(22px) saturate(165%)",
    WebkitBackdropFilter:opaque?"none":"blur(22px) saturate(165%)",
    borderWidth:1,borderColor:opaque?"#797b85":"#ffffff24",
    boxShadow:opaque?"none":"inset 0 1px 0 #ffffff30, inset 1px 0 0 #ffffff0d, inset 0 -1px 0 #b9cbff15, 0 8px 28px #00000024",
  } as ViewStyle;
  return <View style={[style,material]}>{children}</View>;
}
