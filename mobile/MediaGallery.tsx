import { MediaViewer, type MediaContext } from "./MediaViewer";
import { shareMedia } from "./mediaFiles";
import { useEffect, useState } from "react";
import {
  FlatList,
  AppState,
  Alert,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";
import { Body } from "../packages/ui/src/native";
import { PrivateImage } from "./PrivateImage";
import type { Message } from "../shared/types";
export function MediaGallery({
  photos,
  server,
  token,
  context = {},
}: {
  photos: NonNullable<Message["photos"]>;
  server: string;
  token: string;
  context?: MediaContext;
}) {
  const [opened, setOpened] = useState<number | null>(null),
    [index, setIndex] = useState(0);
  const [zoomed,setZoomed]=useState(false);
  const { width, height } = useWindowDimensions();
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") setOpened(null);
    });
    return () => sub.remove();
  }, []);
  const source = (url: string) => ({
    uri: server + url,
    headers: { Authorization: "Bearer " + token },
  });
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 4,
        marginVertical: 8,
        maxWidth: 320,
      }}
    >
      {photos.slice(0, 4).map((p, i) => (
        <Pressable
          key={p.id}
          accessibilityRole="button"
          accessibilityLabel={`Open photo ${i + 1} of ${photos.length}`}
          onPress={() => {
            setZoomed(false);
            setIndex(i);
            setOpened(i);
          }}
          style={{
            width:
              photos.length === 1
                ? Math.min(width - 90, 320)
                : Math.min((width - 98) / 2, 156),
            borderRadius: 14,
            overflow: "hidden",
          }}
        >
          {p.url?<PrivateImage
            source={source(p.thumbnailUrl ?? p.url)}
            style={{
              width: "100%",
              aspectRatio:
                photos.length === 1
                  ? Math.max(0.7, Math.min(1.6, p.width / p.height || 1))
                  : 1,
            }}
            resizeMode="cover"
          />:<View style={{height:140,alignItems:"center",justifyContent:"center"}}><Body>Open photo</Body></View>}
          {i === 3 && photos.length > 4 && (
            <View
              style={{
                position: "absolute",
                inset: 0,
                backgroundColor: "#0008",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Body style={{ fontSize: 25 }}>+{photos.length - 4}</Body>
            </View>
          )}
        </Pressable>
      ))}
      {opened !== null && (
        <MediaViewer
          visible
          onClose={() => setOpened(null)}
          context={context}
          dismissEnabled={!zoomed}
          position={
            photos.length > 1 ? `${index + 1} of ${photos.length}` : undefined
          }
          onShare={() => {
            const p = photos[index];
            void shareMedia(
              server,
              p.originalUrl ?? p.url,
              token,
              p.id + (p.originalMime==="image/png"?".png":p.originalMime==="image/gif"?".gif":p.originalMime==="image/jpeg"?".jpg":".webp"),
              p.originalMime ?? "image/webp",
            ).catch((e) => Alert.alert("Could not share", e.message));
          }}
        >
          <FlatList
            horizontal
            pagingEnabled
            data={photos}
            initialScrollIndex={opened}
            initialNumToRender={1}
            maxToRenderPerBatch={1}
            windowSize={3}
            keyExtractor={(p) => p.id}
            getItemLayout={(_, i) => ({
              length: width,
              offset: width * i,
              index: i,
            })}
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) =>
              setIndex(
                Math.max(
                  0,
                  Math.min(
                    photos.length - 1,
                    Math.round(e.nativeEvent.contentOffset.x / width),
                  ),
                ),
              )
            }
            renderItem={({ item }) => (
              <ScrollView
                style={{ width, height }}
                contentContainerStyle={{
                  width,
                  height,
                  justifyContent: "center",
                }}
                onScroll={e=>setZoomed((e.nativeEvent.zoomScale||1)>1.01)}
                scrollEventThrottle={16}
                alwaysBounceVertical={false}
                bounces={false}
                maximumZoomScale={4}
                minimumZoomScale={1}
                centerContent
                bouncesZoom
              >
                <PrivateImage
                  accessibilityLabel="Full-size photo. Pinch to zoom."
                  source={source(item.id===photos[index]?.id?(item.originalUrl ?? item.url):item.url)}
                  style={{ width, height, backgroundColor: "#000" }}
                  resizeMode="contain"
                />
              </ScrollView>
            )}
          />
        </MediaViewer>
      )}
    </View>
  );
}
