import {scheduleOnRN} from "react-native-worklets";
import Animated,{useSharedValue,useAnimatedStyle,withTiming,ReduceMotion,cancelAnimation} from "react-native-reanimated";
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type ComponentRef,
  type RefObject,
} from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
  Keyboard,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "./Ui";
import { GlassSurface } from "./GlassSurface";
import { Body } from "../vendor/cosign-ui/src/native";
import { colors } from "../vendor/cosign-ui/src/native/tokens";
export function GlassMenu({
  visible,
  onClose,
  onDismiss,
  label,
  anchor,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  onDismiss?: () => void;
  label: string;
  anchor?: RefObject<ComponentRef<typeof View> | null>;
  children: ReactNode;
}) {
  const { width, height } = useWindowDimensions(),
    insets = useSafeAreaInsets();
  const progress=useSharedValue(0);
  const [present,setPresent]=useState(false);
  const requested=useRef(visible);requested.current=visible;
  const finishClose=()=>{if(!requested.current){setPresent(false);setPoint(null);}};
  const [keyboard,setKeyboard]=useState(0);
  useEffect(()=>{const show=Keyboard.addListener("keyboardDidShow",e=>setKeyboard(e.endCoordinates.height));const hide=Keyboard.addListener("keyboardDidHide",()=>setKeyboard(0));return()=>{show.remove();hide.remove();};},[]);
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null),
    [menuHeight, setMenuHeight] = useState(280);
  useEffect(() => {
    cancelAnimation(progress);
    if (!visible) {
      progress.set(withTiming(0,{duration:140,reduceMotion:ReduceMotion.System},finished=>{if(finished)scheduleOnRN(finishClose);}));
      return;
    }
    let alive=true;
    Keyboard.dismiss();
    const measure=()=>{
      if(anchor?.current)anchor.current.measureInWindow((x,y,w,h)=>{if(alive){setPoint({x:x+w,y:y+h});setPresent(true);}});
      else setPresent(true);
    };
    measure();
    const hidden=Keyboard.addListener("keyboardDidHide",measure);
    progress.set(withTiming(1,{duration:240,reduceMotion:ReduceMotion.System}));
    return()=>{alive=false;hidden.remove();};
  }, [visible]);
  const panelWidth = Math.min(320, width - 32),
    maxHeight = Math.max(180, height - keyboard - insets.top - insets.bottom - 32);
  const top = point
    ? Math.max(
        insets.top + 12,
        Math.min(
          point.y + 6,
          height - keyboard - insets.bottom - Math.min(menuHeight, maxHeight) - 12,
        ),
      )
    : undefined;
  const left=point?Math.max(16,Math.min(point.x-panelWidth,width-panelWidth-16)):16;
  const pivotX=point?point.x-(left+panelWidth/2):0;
  const pivotY=point&&top!==undefined?point.y-(top+Math.min(menuHeight,maxHeight)/2):40;
  const motion=useAnimatedStyle(()=>({transform:[{translateX:pivotX*.12*(1-progress.get())},{translateY:pivotY*.12*(1-progress.get())},{scale:.88+.12*progress.get()}]}));
  return (
    <Modal
      transparent
      visible={present}
      animationType="none"
      onRequestClose={onClose}
      onDismiss={onDismiss}
      statusBarTranslucent
    >
      <View
        style={{ flex: 1 }}
        accessibilityViewIsModal
        onAccessibilityEscape={onClose}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Close ${label}`}
          onPress={onClose}
          style={{ position: "absolute", inset: 0, backgroundColor: "#0003" }}
        />
        <Animated.View
          onLayout={(e) => setMenuHeight(e.nativeEvent.layout.height)}
          style={[motion,{
            position: "absolute",
            width: panelWidth,
            left: point
              ? Math.max(
                  16,
                  Math.min(point.x - panelWidth, width - panelWidth - 16),
                )
              : 16,
            top,
            bottom: point ? undefined : Math.max(keyboard+12,insets.bottom+76),
            maxHeight,
          }]}
        >
          <GlassSurface style={{ borderRadius: 24, overflow: "hidden" }}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ padding: 8 }}
              style={{ maxHeight }}
            >
              {children}
            </ScrollView>
          </GlassSurface>
        </Animated.View>
      </View>
    </Modal>
  );
}
export function MenuItem({
  icon = "more",
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  icon?: React.ComponentProps<typeof Icon>["name"];
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 46,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderRadius: 16,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        backgroundColor: pressed ? colors.surface : "transparent",
        opacity: disabled ? 0.4 : 1,
      })}
    >
      <Icon name={icon} size={20} color={colors.mutedStrong}/>
      <Body style={{ fontSize: 16, flex: 1 }}>{label}</Body>
    </Pressable>
  );
}
