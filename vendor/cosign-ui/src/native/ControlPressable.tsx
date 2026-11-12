import { Pressable, type PressableProps } from "react-native";
export function ControlPressable({ motionEnabled: _motionEnabled, ...props }: PressableProps & { motionEnabled?: boolean }) {
  void _motionEnabled;
  return <Pressable {...props} />;
}
