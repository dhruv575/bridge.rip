import {captureMediaDismiss,commitMediaDismiss} from "../shared/mediaDismissPolicy";
import { useState, useRef, useEffect, type ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View, Animated, PanResponder, AccessibilityInfo } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Body } from "../packages/ui/src/native";
import { GlassSurface } from "./GlassSurface";
import { Icon } from "./Ui";
import { selectionFeedback } from "./haptics";
export type MediaContext = {
  sender?: string;
  timestamp?: number;
  caption?: string;
};
export function MediaControl({
  icon,
  label,
  onPress,
  disabled = false,
}: {
  icon: Parameters<typeof Icon>[0]["name"];
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <GlassSurface style={styles.circle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={disabled}
        onPress={() => {
          selectionFeedback();
          onPress();
        }}
        style={[styles.control, disabled && { opacity: 0.4 }]}
      >
        <Icon name={icon} size={28} />
      </Pressable>
    </GlassSurface>
  );
}
export function MediaViewer({
  visible,
  onClose,
  children,
  context = {},
  onShare,
  controls,
  playControl,
  position,
  dismissEnabled = true,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  context?: MediaContext;
  onShare?: () => void;
  controls?: ReactNode;
  playControl?: ReactNode;
  position?: string;
  dismissEnabled?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const [hidden, setHidden] = useState(false),
    [menu, setMenu] = useState(false);
  const drag = useRef(new Animated.Value(0)).current;
  const canceled=useRef(false),reduceMotion=useRef(true);
  useEffect(()=>{let alive=true;void AccessibilityInfo.isReduceMotionEnabled().then(value=>{if(alive)reduceMotion.current=value;}).catch(()=>{});const sub=AccessibilityInfo.addEventListener("reduceMotionChanged",value=>{reduceMotion.current=value;});return()=>{alive=false;sub.remove();};},[]);
  const current = useRef({dismissEnabled,onClose});current.current={dismissEnabled,onClose};
  const reset=()=>{if(reduceMotion.current)drag.setValue(0);else Animated.spring(drag,{toValue:0,useNativeDriver:true,stiffness:300,damping:30,mass:1}).start();};
  const pan=useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture:(event,g)=>current.current.dismissEnabled&&captureMediaDismiss(g.dx,g.dy,event.nativeEvent.touches.length),
    onPanResponderGrant:()=>{canceled.current=false;},
    onPanResponderMove:(event,g)=>{if(event.nativeEvent.touches.length!==1||!current.current.dismissEnabled)canceled.current=true;drag.setValue(canceled.current?0:Math.max(0,g.dy));},
    onPanResponderRelease:(_,g)=>{if(!canceled.current&&current.current.dismissEnabled&&commitMediaDismiss(g.dy,g.vy)){selectionFeedback();current.current.onClose();drag.setValue(0);}else reset();},
    onPanResponderTerminate:reset,
    onPanResponderTerminationRequest:()=>false,
  })).current;
  return (
    <Modal
      visible={visible}
      presentationStyle="fullScreen"
      animationType="fade"
      onRequestClose={onClose}
      onShow={() => {
        drag.setValue(0);
        setHidden(false);
        setMenu(false);
      }}
    >
      <View style={styles.screen} accessibilityViewIsModal>
        <Animated.View {...pan.panHandlers} style={[StyleSheet.absoluteFill,{transform:[{translateY:drag}]}]}><Pressable
          accessibilityLabel={
            hidden ? "Show media controls" : "Hide media controls"
          }
          onPress={() => {
            setHidden((v) => !v);
            setMenu(false);
          }}
          style={StyleSheet.absoluteFill}
        >
          {children}
        </Pressable></Animated.View>
        {!hidden && (
          <>
            <View
              pointerEvents="box-none"
              style={[styles.header, { top: insets.top + 8 }]}
            >
              <MediaControl icon="back" label="Close media" onPress={onClose} />
              <GlassSurface style={styles.identity}>
                <Body numberOfLines={1} style={styles.sender}>
                  {context.sender || "Media"}
                </Body>
                {!!context.timestamp && (
                  <Body numberOfLines={1} style={styles.date}>
                    {new Date(context.timestamp).toLocaleDateString([], {
                      month: "numeric",
                      day: "numeric",
                      year: "2-digit",
                    })}
                    ,{" "}
                    {new Date(context.timestamp).toLocaleTimeString([], {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </Body>
                )}
                {!!position && <Body numberOfLines={1} style={styles.date}>{position}</Body>}
              </GlassSurface>
              <MediaControl
                icon="more"
                label="Media options"
                onPress={() => setMenu((v) => !v)}
              />
            </View>
            {menu && (
              <GlassSurface style={[styles.menu, { top: insets.top + 78 }]}>
                <Pressable
                  accessibilityRole="button"
                  disabled={!onShare}
                  onPress={() => {
                    setMenu(false);
                    onShare?.();
                  }}
                  style={styles.menuRow}
                >
                  <Icon name="share" />
                  <Body>Share or save</Body>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={onClose}
                  style={styles.menuRow}
                >
                  <Icon name="close" />
                  <Body>Close media</Body>
                </Pressable>
              </GlassSurface>
            )}
            <View
              pointerEvents="box-none"
              style={[styles.footer, { bottom: Math.max(insets.bottom, 16) }]}
            >
              <GlassSurface style={styles.caption}>
                <View style={styles.captionRow}>
                  {!!context.caption ? <ScrollView style={{maxHeight:130,flex:1}}><Body style={{fontSize:18,lineHeight:26}}>{context.caption}</Body></ScrollView> : <View style={{flex:1}}/>}
                  <MediaControl icon="share" label="Share or save media" onPress={()=>onShare?.()} disabled={!onShare}/>
                </View>
                {controls}
              </GlassSurface>
              {!!playControl&&<View style={styles.actions}>{playControl}</View>}
            </View>
          </>
        )}
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#000" },
  header: {
    position: "absolute",
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
  },
  circle: { borderRadius: 30, overflow: "hidden" },
  control: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  identity: {
    borderRadius: 30,
    paddingHorizontal: 22,
    paddingVertical: 8,
    maxWidth: "65%",
    flexShrink: 1,
    minWidth: 0,
    alignItems: "center",
  },
  sender: { fontSize: 17, lineHeight: 23, fontFamily: "GeistSemibold" },
  date: { fontSize: 12, lineHeight: 18, color: "#ddd" },
  footer: { position: "absolute", left: 16, right: 16, gap: 12 },
  caption: { borderRadius: 26, padding: 20, gap: 18 },
  captionRow: {flexDirection:"row",alignItems:"center",gap:14},
  actions: { alignItems:"center" },
  menu: {
    position: "absolute",
    right: 16,
    width: 210,
    borderRadius: 22,
    padding: 8,
  },
  menuRow: { padding: 12, flexDirection: "row", gap: 12, alignItems: "center" },
});
