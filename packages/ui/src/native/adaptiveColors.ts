import { DynamicColorIOS, Platform, type ColorValue } from "react-native";

/** Dynamic iOS colors update even in StyleSheet constants without remounting screens. */
export function adaptiveColors<K extends string>(light: Record<K, string>, dark: Record<K, string>): Record<K, ColorValue> {
  return Object.fromEntries(Object.keys(light).map(key => {
    const name = key as K;
    return [name, Platform.OS === "ios"
      ? DynamicColorIOS({ light: light[name], dark: dark[name] })
      : Platform.OS === "web" ? `var(--native-${name}, ${light[name]})` : light[name]];
  })) as Record<K, ColorValue>;
}
