import React, { useEffect, useState } from "react";
import { Linking, Switch, View } from "react-native";
import { Body, Button } from "../packages/ui/src/native";
import { colors } from "../packages/ui/src/native/tokens";
import {
  configureNotifications,
  notificationSettings,
  type NotificationSettings,
} from "./notifications";
export function NotificationPreferences({
  account,
  request,
}: {
  account: string;
  request: (path: string, body?: unknown, method?: string) => Promise<any>;
}) {
  const [settings, setSettings] = useState<NotificationSettings>({
    enabled: true,
    previews: true,
  });
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void notificationSettings(account)
      .then((value) => {
        if (active) setSettings(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [account]);
  async function save(next: NotificationSettings) {
    setBusy(true);
    setError("");
    try {
      await configureNotifications(account, request, next, true);
      setSettings(next);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <View
      style={{
        backgroundColor: colors.surfaceSubtle,
        padding: 20,
        borderRadius: 20,
        gap: 12,
      }}
    >
      <Body style={{ fontFamily: "GeistSemibold", fontSize: 18 }}>
        Notifications
      </Body>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Body>Message notifications</Body>
        <Switch
          accessibilityLabel="Message notifications"
          disabled={busy}
          value={settings.enabled}
          onValueChange={(enabled) => void save({ ...settings, enabled })}
        />
      </View>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Body>Show message previews</Body>
        <Switch
          accessibilityLabel="Show message previews"
          disabled={busy}
          value={settings.previews}
          onValueChange={(previews) => void save({ ...settings, previews })}
        />
      </View>
      <Body style={{ color: colors.muted, lineHeight: 21 }}>
        Previews are on by default. Sender names and message text pass through
        Expo and Apple’s notification services. Turn previews off to show only
        “New message”.
      </Body>
      <Body style={{ color: colors.muted, lineHeight: 21 }}>
        Hold a notification to reply. Sending unlocks and opens Bridge so your
        protected session can be used.
      </Body>
      {!!error && <Body accessibilityRole="alert">{error}</Body>}
      <Button
        quiet
        title="Open notification settings"
        onPress={() => void Linking.openSettings()}
      />
    </View>
  );
}
