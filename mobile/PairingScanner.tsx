import { useRef, useState } from "react";
import { AppState, Linking, StyleSheet, View } from "react-native";
import { useEffect } from "react";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Body, Button } from "../vendor/cosign-ui/src/native";
import { colors } from "../vendor/cosign-ui/src/native/tokens";
import { parsePairingCode } from "../src/pairingCode";

export function PairingScanner({ onCode, onCancel }: { onCode: (code: string) => void; onCancel: () => void }) {
  const [permission, requestPermission, refreshPermission] = useCameraPermissions();
  const [active, setActive] = useState(AppState.currentState === "active");
  const [error, setError] = useState("");
  const scanned = useRef(false);
  useEffect(() => { const sub = AppState.addEventListener("change", state => { setActive(state === "active"); if(state === "active") void refreshPermission().catch(() => {}); }); return () => sub.remove(); }, [refreshPermission]);
  return <View style={{ gap: 16 }}>
    {permission?.granted ? <View style={styles.frame}>
      {active && <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        onMountError={() => setError("Camera unavailable. You can paste a code instead.")}
        onBarcodeScanned={({ data }) => {
          if (scanned.current) return;
          try { const result = parsePairingCode(data); scanned.current = true; onCode(result.value); }
          catch { setError("That is not a Bridge pairing code."); }
        }} />}
      <View pointerEvents="none" style={styles.guide} />
    </View> : <View style={styles.permission}>
      <Body>Allow camera access to scan your Bridge QR code.</Body>
      <Button title={permission?.canAskAgain === false ? "Open Settings" : "Allow camera"} onPress={() => {
        void (permission?.canAskAgain === false ? Linking.openSettings() : requestPermission()).catch(() => setError("Camera access unavailable. Paste your code instead."));
      }} />
    </View>}
    {!!error && <Body accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Body>}
    <Button secondary title="Use a code instead" onPress={onCancel} />
  </View>;
}
const styles = StyleSheet.create({
  frame: { width: "100%", aspectRatio: 1, borderRadius: 20, overflow: "hidden", backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  guide: { width: "72%", height: "72%", borderWidth: 2, borderColor: "#fff", borderRadius: 16 },
  permission: { gap: 20, paddingVertical: 24 },
});
