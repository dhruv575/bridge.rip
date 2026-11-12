// Generated from assets/design/tokens.css by scripts/generate-native-tokens.mjs.
import { adaptiveColors } from "./adaptiveColors";
export const lightColors = {
  "background": "#ffffff",
  "foreground": "#171717",
  "muted": "#737373",
  "mutedStrong": "#525252",
  "line": "#e5e5e5",
  "lineStrong": "#d4d4d4",
  "profileBoxBackground": "#f8f9fa",
  "surface": "#f5f5f5",
  "surfaceSubtle": "#fafafa",
  "accent": "#2563eb",
  "accentSubtle": "#eff6ff",
  "success": "#047857",
  "danger": "#b91c1c"
} as const;
export const darkColors = {
  "background": "#16181b",
  "foreground": "#f2f2f0",
  "muted": "#a3a3a3",
  "mutedStrong": "#d4d4d4",
  "line": "#2b2e33",
  "lineStrong": "#3a3e44",
  "profileBoxBackground": "#0f1216",
  "surface": "#202328",
  "surfaceSubtle": "#1b1e22",
  "accent": "#60a5fa",
  "accentSubtle": "#172554",
  "success": "#34d399",
  "danger": "#f87171"
} as const;
export const colors = adaptiveColors(lightColors, darkColors);
