import { PrivateImage, PrivatePlayer, PrivateDownload } from "./PrivateMedia";
import { easeOut, motionAllowed } from "./motion";
import { useState, useEffect, useRef } from "react";
import { Button } from "@cosign/ui/Button";
import { Icon } from "./Icons";
import { SharedFiles } from "./RichMessage";
import type { SharedFile, Message } from "./api";

// Group identity is distinct from Cosign's person/company Avatar contract.
export function GroupPicture({
  src,
  small = false,
}: {
  src?: string;
  small?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return (
    <span className={"group-icon " + (small ? "small" : "")}>
      {src && !failed ? (
        <PrivateImage
          src={src}
          alt="Group picture"
          loading="eager"
          onError={() => setFailed(true)}
        />
      ) : (
        <Icon name="group" />
      )}
    </span>
  );
}
export function MessageMedia({ message }: { message: Pick<Message, "photos" | "files"> }) {
  const files = message.files ?? [];
  const photos = [...(message.photos ?? [])];
  for (const file of files) {
    if (file.mime.startsWith("image/") && !photos.some(p => p.id === file.photoId || p.id === file.id))
      photos.push({ id: file.photoId ?? file.id, url: file.url + "?inline=1", width: 0, height: 0 });
  }
  const documents = files.filter(f => !f.photoId && !/^(image|video|audio)\//.test(f.mime));
  return <><Photos photos={photos} files={files} />{documents.length > 0 && <SharedFiles files={documents} />}</>;
}
export function Photos({ photos, files = [] }: { photos: NonNullable<Message["photos"]>; files?: SharedFile[] }) {
  const [open, setOpen] = useState<string | null>(null),
    [failed, setFailed] = useState<Set<string>>(new Set());
  const dialog = useRef<HTMLDialogElement>(null);
  const origin = useRef<HTMLImageElement | null>(null);
  const zoom = useRef<Animation | null>(null);
  const closing = useRef(false);
  function thumbnailTransform(image: HTMLImageElement) {
    const from = origin.current?.getBoundingClientRect(), to = image.getBoundingClientRect();
    if (!from || !from.width || !to.width) return null;
    return `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;
  }
  function enter(image: HTMLImageElement) {
    if (!dialog.current?.open || !motionAllowed() || closing.current) return;
    zoom.current?.cancel();
    const transform = thumbnailTransform(image);
    if (transform) zoom.current = image.animate([{ transform, opacity: .7 }, { transform: "none", opacity: 1 }], { duration: 250, easing: easeOut });
  }
  function closePhoto() {
    if (closing.current) return;
    const image = dialog.current?.querySelector<HTMLImageElement>("img");
    if (!image || !motionAllowed()) { setOpen(null); return; }
    const currentTransform = getComputedStyle(image).transform;
    zoom.current?.cancel();
    const transform = thumbnailTransform(image);
    if (!transform) { setOpen(null); return; }
    closing.current = true;
    const animation = image.animate([{ transform: currentTransform, opacity: 1 }, { transform, opacity: .3 }], { duration: 200, easing: easeOut, fill: "forwards" });
    zoom.current = animation;
    animation.onfinish = () => { setOpen(null); closing.current = false; animation.cancel(); };
  }
  useEffect(() => () => zoom.current?.cancel(), []);
  useEffect(() => {
    if (open) {
      dialog.current?.showModal();
      const image = dialog.current?.querySelector<HTMLImageElement>("img");
      if (image?.complete) enter(image);
    } else { zoom.current?.cancel(); closing.current = false; dialog.current?.close(); }
  }, [open]);
  useEffect(() => {
    if (open && !photos.some((p) => p.id === open)) setOpen(null);
  }, [photos, open]);
  const photo = photos.find((p) => p.id === open);
  if (!photos.length && !files.some(f => /^(video|audio)\//.test(f.mime))) return null;
  return (
    <>
      <div className="message-photos media-rail" role="region" aria-label="Shared media" tabIndex={0}
        onKeyDown={e => {
          if (e.target !== e.currentTarget || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
          e.preventDefault();
          e.currentTarget.scrollBy({ left: (e.key === "ArrowRight" ? 1 : -1) * ((e.currentTarget.firstElementChild?.getBoundingClientRect().width ?? 240) + 4), behavior: "instant" });
        }}>
        {photos.map((p) => (
          <div className="media-tile" key={p.id}>
          <Button
            variant="quietPlain"
            size="media"
            className="photo-button"
            aria-label="Open photo"
            onClick={(event) => { origin.current = event.currentTarget.querySelector("img"); setOpen(p.id); }}
            disabled={failed.has(p.id)}
          >
            {failed.has(p.id) ? (
              <span>Photo unavailable</span>
            ) : (
              <PrivateImage
                src={p.url}
                alt="Photo shared in chat"
                width={p.width || undefined}
                height={p.height || undefined}
                loading="lazy"
                onError={() => setFailed((v) => new Set([...v, p.id]))}
              />
            )}
          </Button>
          <PrivateDownload className="media-download" href={files.find(f => f.photoId === p.id || f.id === p.id)?.url ?? p.url} download={files.find(f => f.photoId === p.id || f.id === p.id)?.name ?? "photo"} aria-label="Download photo" title="Download photo"><Icon name="download" /></PrivateDownload>
          </div>
        ))}
        {files.filter(f => !f.photoId && /^(video|audio)\//.test(f.mime)).map(f => (
          <div className={"media-tile " + (f.mime.startsWith("audio/") ? "audio-tile" : "video-tile")} key={f.id}>
            {f.mime.startsWith("video/") ? <PrivatePlayer kind="video" url={f.url} /> : <PrivatePlayer kind="audio" url={f.url} />}
            <PrivateDownload className="media-download" href={f.url} download={f.name} aria-label={"Download " + f.name} title={"Download " + f.name}><Icon name="download" /></PrivateDownload>
          </div>
        ))}
      </div>
      <dialog
        ref={dialog}
        className="photo-dialog"
        onCancel={() => setOpen(null)}
        onClose={() => setOpen(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) closePhoto();
        }}
      >
        <Button
          variant="secondary"
          size="comfortableRounded"
          onClick={closePhoto}
        >
          Close photo
        </Button>
        {photo && <PrivateImage src={photo.url} alt="Full-size chat photo" onLoad={event => enter(event.currentTarget)} />}
      </dialog>
    </>
  );
}
