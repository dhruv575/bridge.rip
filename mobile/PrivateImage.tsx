import { useEffect, useState } from "react";
import {
  Image,
  View,
  ActivityIndicator,
  Pressable,
  StyleSheet,
  type ImageProps,
} from "react-native";
import { Body } from "../vendor/cosign-ui/src/native";
import { colors } from "../vendor/cosign-ui/src/native/tokens";
import { nativeMedia } from "./vault";
export function PrivateImage(props: ImageProps) {
  const source = props.source as {
    uri?: string;
    headers?: Record<string, string>;
  };
  const uri = source?.uri ?? "",
    auth = source?.headers?.Authorization ?? "";
  const [data, setData] = useState(""),
    [loading, setLoading] = useState(true),
    [failed, setFailed] = useState(false),
    [retry, setRetry] = useState(0);
  const encrypted = /\/api\/(photos|files|collection|catalog)\//.test(uri);
  useEffect(() => {
    let alive = true;
    setData("");
    setLoading(true);
    setFailed(false);
    if (encrypted) {
      const parsed = new URL(uri);
      void nativeMedia(
        parsed.origin,
        parsed.pathname,
        auth.replace(/^Bearer /, ""),
      )
        .then((file) => {
          if (alive) setData(`data:${file.mime};base64,${file.base64}`);
        })
        .catch(() => {
          if (alive) {
            setFailed(true);
            setLoading(false);
          }
        });
    }
    return () => {
      alive = false;
    };
  }, [uri, auth, encrypted, retry]);
  return (
    <View
      style={[
        { overflow: "hidden", backgroundColor: colors.surfaceSubtle },
        props.style,
      ]}
    >
      {!failed && (!encrypted || data) && (
        <Image
          {...props}
          style={StyleSheet.absoluteFill}
          source={encrypted ? { uri: data } : props.source}
          onLoad={(e) => {
            setLoading(false);
            props.onLoad?.(e);
          }}
          onError={(e) => {
            setFailed(true);
            setLoading(false);
            props.onError?.(e);
          }}
        />
      )}
      {loading && (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { alignItems: "center", justifyContent: "center" },
          ]}
        >
          <ActivityIndicator color={colors.muted} />
        </View>
      )}
      {failed && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retry image"
          onPress={() => setRetry((n) => n + 1)}
          style={[
            StyleSheet.absoluteFill,
            { alignItems: "center", justifyContent: "center", padding: 8 },
          ]}
        >
          <Body style={{ color: colors.muted, fontSize: 12 }}>
            Tap to retry
          </Body>
        </Pressable>
      )}
    </View>
  );
}
