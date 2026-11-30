import * as FileSystem from "expo-file-system/legacy";
import * as Crypto from "expo-crypto";
import * as Sharing from "expo-sharing";
import { nativeMedia } from "./vault";
export async function temporaryMedia(
  server: string,
  url: string,
  token: string,
  name: string,
) {
  const media = await nativeMedia(server, url, token);
  if (!FileSystem.cacheDirectory) throw Error("File storage unavailable");
  const known: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/gif": "gif",
    "image/webp": "webp",
    "video/mp4": "mp4",
    "video/quicktime": "mov",
    "video/webm": "webm",
  };
  const ext =
    known[media.mime] ||
    name
      .split(".")
      .pop()
      ?.replace(/[^a-z0-9]/gi, "") ||
    media.mime.split("/")[1]?.replace(/[^a-z0-9]/gi, "") ||
    "bin";
  const uri =
    FileSystem.cacheDirectory +
    "bridge-media-" +
    Crypto.randomUUID() +
    "." +
    ext;
  try {
    await FileSystem.writeAsStringAsync(uri, media.base64, {
      encoding: FileSystem.EncodingType.Base64,
    });
    return uri;
  } catch (e) {
    await removeMedia(uri);
    throw e;
  }
}
export async function removeMedia(uri: string) {
  if (uri)
    await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
}
export async function shareMedia(
  server: string,
  url: string,
  token: string,
  name: string,
  mime: string,
) {
  const media = await nativeMedia(server, url, token);
  const uri = await temporaryMedia(server, url, token, name);
  try {
    if (!(await Sharing.isAvailableAsync()))
      throw Error("Sharing is unavailable");
    await Sharing.shareAsync(uri, {
      mimeType: media.mime || mime,
      dialogTitle: "Share or save",
    });
  } finally {
    await removeMedia(uri);
  }
}
export {previewSlot} from "../shared/mediaJobs";
