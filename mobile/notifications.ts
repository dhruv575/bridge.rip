import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import Constants from "expo-constants";

type Request = (path: string, body?: unknown, method?: string) => Promise<any>;
export type NotificationSettings = { enabled: boolean; previews: boolean };
let visible: { account: string; group: string } | undefined;
if (Platform.OS !== "web")
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const data = notification.request.content.data;
      const viewing =
        !!visible &&
        AppState.currentState === "active" &&
        visible?.account === data?.account &&
        visible?.group === data?.group;
      return {
        shouldShowBanner: !viewing,
        shouldShowList: !viewing,
        shouldPlaySound: !viewing,
        shouldSetBadge: false,
      };
    },
  });
const key = (account: string) => "bridge-notifications-" + account;
export async function notificationSettings(
  account: string,
): Promise<NotificationSettings> {
  const raw = await SecureStore.getItemAsync(key(account));
  try {
    const value = JSON.parse(raw ?? "null");
    return {
      enabled: value?.enabled !== false,
      previews: value?.previews !== false,
    };
  } catch {
    return { enabled: true, previews: true };
  }
}
async function pushToken() {
  const projectId =
    Constants.easConfig?.projectId ??
    Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId)
    throw Error(
      "This build is missing its notification project configuration.",
    );
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return (
      await Promise.race([
        Notifications.getExpoPushTokenAsync({ projectId }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () =>
              reject(
                Error(
                  "Notification setup is taking longer than expected. Try again when connected.",
                ),
              ),
            20000,
          );
        }),
      ])
    ).data;
  } finally {
    clearTimeout(timer);
  }
}
let configuration: Promise<void> = Promise.resolve();
export function configureNotifications(
  account: string,
  request: Request,
  settings: NotificationSettings,
  prompt = false,
  automatic = false,
) {
  // Serialize registration and preference changes. A slow automatic token refresh
  // must not overwrite a newer explicit choice to hide previews.
  const next = configuration.catch(() => {}).then(async () => {
    const latest = automatic ? await notificationSettings(account) : settings;
    if (automatic && !latest.enabled) return;
    await applyNotificationSettings(account, request, latest, prompt);
  });
  configuration = next;
  return next;
}
async function applyNotificationSettings(
  account: string,
  request: Request,
  settings: NotificationSettings,
  prompt = false,
) {
  if (Platform.OS === "web") return;
  let permissions = await Notifications.getPermissionsAsync();
  if (settings.enabled && !permissions.granted && prompt)
    permissions = await Notifications.requestPermissionsAsync();
  if (settings.enabled && !permissions.granted)
    throw Error("Enable notifications for Bridge in iPhone Settings.");
  const token = await pushToken();
  await request(
    "/notifications/device",
    settings.enabled ? { token, previews: settings.previews } : { token },
    settings.enabled ? "POST" : "DELETE",
  );
  await SecureStore.setItemAsync(key(account), JSON.stringify(settings));
}
async function categories() {
  if (Platform.OS === "android")
    await Notifications.setNotificationChannelAsync("messages", {
      name: "Messages",
      importance: Notifications.AndroidImportance.HIGH,
    });
  await Notifications.setNotificationCategoryAsync("bridge-message", [
    {
      identifier: "reply",
      buttonTitle: "Reply",
      textInput: { submitButtonTitle: "Send", placeholder: "Message" },
      options: { opensAppToForeground: true, isAuthenticationRequired: true },
    },
    {
      identifier: "read",
      buttonTitle: "Mark as read",
      options: { opensAppToForeground: true, isAuthenticationRequired: true },
    },
  ]);
}
export function useNotifications(options: {
  account?: string;
  credential: string;
  group?: string;
  ready: boolean;
  unread: number;
  request: Request;
  onResponse: (response: Notifications.NotificationResponse) => Promise<void>;
  onError: (error: string) => void;
}) {
  const current = useRef(options);
  current.current = options;
  const pending = useRef<Notifications.NotificationResponse | null>(null);
  const busy = useRef(false);
  const dispatch = async () => {
    if (busy.current || !pending.current || !current.current.ready) return;
    const response = pending.current,
      account = current.current.account;
    if (response.notification.request.content.data?.account !== account) {
      pending.current = null;
      return;
    }
    busy.current = true;
    try {
      await current.current.onResponse(response);
      if (pending.current === response) pending.current = null;
      await Notifications.clearLastNotificationResponseAsync();
      await Notifications.dismissNotificationAsync(
        response.notification.request.identifier,
      );
    } catch (e) {
      // Keep the OS response available for a later foreground retry. Any send
      // already persisted uses its original idempotency key and outbox state.
      if (current.current.account === account) current.current.onError((e as Error).message);
    } finally {
      busy.current = false;
      if (pending.current && pending.current !== response) void dispatch();
    }
  };
  useEffect(() => {
    if (Platform.OS === "web") return;
    const listener = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        pending.current = response;
        void dispatch();
      },
    );
    void Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (response) {
          pending.current = response;
          void dispatch();
        }
      })
      .catch(() => {});
    void categories().catch((e) =>
      current.current.onError((e as Error).message),
    );
    return () => listener.remove();
  }, []);
  useEffect(() => {
    void dispatch();
  }, [options.ready, options.account]);
  useEffect(() => {
    visible =
      options.account && options.group
        ? { account: options.account, group: options.group }
        : undefined;
    return () => {
      visible = undefined;
    };
  }, [options.account, options.group]);
  useEffect(() => {
    if (Platform.OS === "web" || !options.account || !options.ready) return;
    let cancelled = false;
    const register = async () => {
      const settings = await notificationSettings(options.account!);
      if (cancelled || !settings.enabled) return;
      // Ask once through iOS; subsequent visits do not repeatedly prompt after denial.
      let permission = await Notifications.getPermissionsAsync();
      if (!permission.granted && !permission.canAskAgain) return;
      if (!permission.granted)
        permission = await Notifications.requestPermissionsAsync();
      if (cancelled || !permission.granted) return;
      await configureNotifications(
        options.account!,
        options.request,
        settings,
        false,
        true,
      );
    };
    void register().catch((e) => {
      if (!cancelled) current.current.onError((e as Error).message);
    });
    const tokenListener = Notifications.addPushTokenListener(() => {
      void register().catch(() => {});
    });
    const foreground = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void register().catch(() => {});
        void dispatch();
      }
    });
    return () => {
      cancelled = true;
      tokenListener.remove();
      foreground.remove();
    };
  }, [options.account, options.credential, options.ready]);
  useEffect(() => {
    if (Platform.OS !== "web")
      void Notifications.setBadgeCountAsync(options.unread).catch(() => {});
  }, [options.unread]);
}
