import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { useEvent } from "expo";
import { createVideoPlayer, useVideoPlayer, VideoView } from "expo-video";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { Body, Button } from "../vendor/cosign-ui/src/native";
import { EmptyState, Icon } from "./Ui";
import { GlassMenu } from "./GlassMenu";
import { GlassSurface } from "./GlassSurface";
import { MediaViewer, MediaControl, type MediaContext } from "./MediaViewer";
import {
  temporaryMedia,
  removeMedia,
  shareMedia,
  previewSlot,
} from "./mediaFiles";
import type { SharedFile } from "../src/api";
const clock = (n: number) =>
  `${Math.floor(Math.max(0, n) / 60)}:${String(Math.floor(Math.max(0, n) % 60)).padStart(2, "0")}`;
export function VideoViewer({
  uri,
  context,
  onClose,
  onShare,
  loadError,
  onRetry,
}: {
  uri: string;
  context: MediaContext;
  onClose: () => void;
  onShare: () => void;
  loadError: string;
  onRetry: () => void;
}) {
  const player = useVideoPlayer(uri || null, (p) => {
    p.timeUpdateEventInterval = 0.25;
  });
  const { isPlaying } = useEvent(player, "playingChange", {
    isPlaying: player.playing,
  });
  const { currentTime } = useEvent(player, "timeUpdate", {
    currentTime: 0,
    bufferedPosition: 0,
    currentLiveTimestamp: null,
    currentOffsetFromLive: null,
  });
  const { status, error } = useEvent(player, "statusChange", {
    status: player.status,
  });
  const [trackWidth, setTrackWidth] = useState(1);
  const duration = player.duration || 0;
  const seek = (x: number) => {
    if (duration)
      player.currentTime = Math.max(
        0,
        Math.min(duration, (x / trackWidth) * duration),
      );
  };
  return (
    <MediaViewer
      visible
      onClose={onClose}
      context={context}
      onShare={uri ? onShare : undefined}
      playControl={
        <MediaControl
          icon={isPlaying ? "pause" : "play"}
          label={isPlaying ? "Pause video" : "Play video"}
          onPress={() => (isPlaying ? player.pause() : player.play())}
          disabled={!uri || status !== "readyToPlay"}
        />
      }
      controls={
        <View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Body style={{ fontSize: 12 }}>{clock(currentTime)}</Body>
            <View
              accessibilityRole="adjustable"
              accessibilityLabel="Video position"
              accessibilityValue={{
                min: 0,
                max: duration,
                now: currentTime,
                text: clock(currentTime),
              }}
              accessibilityActions={[
                { name: "increment" },
                { name: "decrement" },
              ]}
              onAccessibilityAction={(e) => {
                player.currentTime = Math.max(
                  0,
                  Math.min(
                    duration,
                    currentTime +
                      (e.nativeEvent.actionName === "increment" ? 10 : -10),
                  ),
                );
              }}
              onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
              onStartShouldSetResponder={() => true}
              onMoveShouldSetResponder={() => true}
              onResponderGrant={(e) => seek(e.nativeEvent.locationX)}
              onResponderMove={(e) => seek(e.nativeEvent.locationX)}
              style={{ flex: 1, height: 32, justifyContent: "center" }}
            >
              <View
                style={{
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: "#ffffff40",
                }}
              >
                <View
                  style={{
                    height: 4,
                    borderRadius: 2,
                    width: `${duration ? Math.min(100, (currentTime / duration) * 100) : 0}%`,
                    backgroundColor: "#fff",
                  }}
                />
              </View>
              <View
                style={{
                  position: "absolute",
                  left: `${duration ? Math.min(98, (currentTime / duration) * 100) : 0}%`,
                  width: 12,
                  height: 12,
                  borderRadius: 6,
                  backgroundColor: "#fff",
                  marginLeft: -6,
                }}
              />
            </View>
            <Body style={{ fontSize: 12 }}>
              -{clock(duration - currentTime)}
            </Body>
          </View>
        </View>
      }
    >
      <VideoView
        player={player}
        nativeControls={false}
        contentFit="contain"
        style={[StyleSheet.absoluteFill,{width:"100%",height:"100%"}]}
      />
      {(!uri || status === "loading") && !loadError && (
        <ActivityIndicator style={StyleSheet.absoluteFill} />
      )}{" "}
      {!!loadError && (
        <View style={styles.center}>
          <EmptyState
            title="Couldn't load video"
            detail={loadError}
            onRetry={onRetry}
          />
        </View>
      )}{" "}
      {status === "error" && (
        <View style={styles.center}>
          <Body>{error?.message || "Video unavailable"}</Body>
          <Button title="Close" onPress={onClose} />
        </View>
      )}
    </MediaViewer>
  );
}
function Audio({ uri }: { uri: string }) {
  const player = useAudioPlayer(uri),
    status = useAudioPlayerStatus(player);
  return (
    <View style={{ gap: 16 }}>
      <Body>
        {clock(status.currentTime)} / {clock(status.duration)}
      </Body>
      <Button
        secondary
        title={status.playing ? "Pause" : "Play"}
        onPress={() => (status.playing ? player.pause() : player.play())}
      />
      <Button quiet title="Back 15 seconds" onPress={()=>void player.seekTo(Math.max(0,status.currentTime-15))}/>
    </View>
  );
}
export function MediaPlayer({
  file,
  server,
  token,
  context = {},
}: {
  file: SharedFile;
  server: string;
  token: string;
  context?: MediaContext;
}) {
  const [opened, setOpened] = useState(false),
    [uri, setUri] = useState(""),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0),
    [poster, setPoster] = useState(""),
    [previewing, setPreviewing] = useState(false),
    [previewEpoch, setPreviewEpoch] = useState(0);
  const video = file.mime.startsWith("video/");
  useEffect(() => {
    let alive = true;
    setPoster("");
    if (!video || Platform.OS === "web" || !Number.isFinite(file.size) || file.size <= 0 || file.size > 25 * 1024 * 1024) return;
    setPreviewing(true);
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") {
        alive = false;
        setPoster("");
        setPreviewing(false);
      } else setPreviewEpoch((n) => n + 1);
    });
    const timer = setTimeout(
      () =>
        void previewSlot(async () => {
          if (!alive) return;
          let local = "",
            saved = "";
          let player: ReturnType<typeof createVideoPlayer> | undefined;
          let rendered: {release:()=>void}|undefined;
          try {
            local = await temporaryMedia(server, file.url, token, file.name);
            if (!alive) return;
            player = createVideoPlayer(local);
            const [thumb] = await Promise.race([
              player.generateThumbnailsAsync(0, {
                maxWidth: 480,
                maxHeight: 640,
              }),
              new Promise<never>((_, reject) =>
                setTimeout(() => reject(Error("Preview timed out")), 15000),
              ),
            ]);
            if (!alive) return;
            const image =
              await ImageManipulator.manipulate(thumb).renderAsync();
            rendered=image;
            const result = await image.saveAsync({
              format: SaveFormat.JPEG,
              compress: 0.7,
              base64: true,
            });
            saved = result.uri;
            if (alive) {
              setPoster("data:image/jpeg;base64," + result.base64);
            }
          } catch {
            /* Original remains available if thumbnail extraction fails. */
          } finally {
            rendered?.release();
            player?.release();
            await removeMedia(local);
            await removeMedia(saved);
            if (alive) setPreviewing(false);
          }
        }),
      450,
    );
    return () => {
      alive = false;
      clearTimeout(timer);
      sub.remove();
    };
  }, [file.id, file.url, server, token, previewEpoch]);
  useEffect(() => {
    if (!opened) return;
    let alive = true,
      local = "";
    setUri("");
    setError("");
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") setOpened(false);
    });
    void temporaryMedia(server, file.url, token, file.name)
      .then(async (value) => {
        local = value;
        if (alive) setUri(value);
        else await removeMedia(value);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
      sub.remove();
      void removeMedia(local);
    };
  }, [opened, retry, file.id, file.url, server, token]);
  const share = () =>
    void shareMedia(server, file.url, token, file.name, file.mime).catch((e) =>
      Alert.alert("Could not share", e.message),
    );
  const close = () => setOpened(false);
  return (
    <>
      {video ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open video"
          onPress={() => setOpened(true)}
          style={[styles.poster, { aspectRatio: 3 / 4 }]}
        >
          {!!poster && (
            <Image
              source={{ uri: poster }}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
            />
          )}
          <View style={styles.center}>
            <GlassSurface style={{ borderRadius: 32, padding: 16 }}>
              {previewing && !poster ? (
                <ActivityIndicator />
              ) : (
                <Icon name="play" size={30} />
              )}
            </GlassSurface>
          </View>
          <View style={styles.videoLabel}>
            <Icon name="play" size={12} />
            <Body style={{ fontSize: 11 }}>Video</Body>
          </View>
        </Pressable>
      ) : (
        <Button secondary title={"Play audio: "+file.name} onPress={() => setOpened(true)} />
      )}
      {opened && video ? (
        <VideoViewer
          uri={uri}
          context={context}
          onClose={close}
          onShare={share}
          loadError={error}
          onRetry={() => setRetry((n) => n + 1)}
        />
      ) : (
        <GlassMenu visible={opened} onClose={close} label="Audio playback">
          {error ? (
            <EmptyState
              title="Couldn't load media"
              detail={error}
              onRetry={() => setRetry((n) => n + 1)}
            />
          ) : uri ? (
            <Audio uri={uri} />
          ) : (
            <ActivityIndicator />
          )}
        </GlassMenu>
      )}
    </>
  );
}
const styles = StyleSheet.create({
  poster: {
    width: "100%",
    minWidth: 180,
    maxHeight: 420,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#181a20",
    marginVertical: 4,
  },
  center: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  videoLabel: {
    position: "absolute",
    bottom: 10,
    left: 10,
    flexDirection: "row",
    gap: 4,
    backgroundColor: "#0009",
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
});
