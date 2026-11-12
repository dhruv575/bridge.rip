import { useState, useEffect, useRef } from "react";
import { Button } from "@cosign/ui/Button";
import { Icon } from "./Icons";
import type { Message } from "./api";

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
        <img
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
export function Photos({ photos }: { photos: NonNullable<Message["photos"]> }) {
  const [open, setOpen] = useState<string | null>(null),
    [failed, setFailed] = useState<Set<string>>(new Set());
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);
  useEffect(() => {
    if (open && !photos.some((p) => p.id === open)) setOpen(null);
  }, [photos, open]);
  const photo = photos.find((p) => p.id === open);
  return (
    <>
      <div className="message-photos">
        {photos.map((p) => (
          <Button
            key={p.id}
            variant="quietPlain"
            size="media"
            className="photo-button"
            aria-label="Open photo"
            onClick={() => setOpen(p.id)}
            disabled={failed.has(p.id)}
          >
            {failed.has(p.id) ? (
              <span>Photo unavailable</span>
            ) : (
              <img
                src={p.url}
                alt="Photo shared in chat"
                width={p.width}
                height={p.height}
                loading="lazy"
                onError={() => setFailed((v) => new Set([...v, p.id]))}
              />
            )}
          </Button>
        ))}
      </div>
      <dialog
        ref={dialog}
        className="photo-dialog"
        onCancel={() => setOpen(null)}
        onClose={() => setOpen(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setOpen(null);
        }}
      >
        <Button
          variant="secondary"
          size="comfortableRounded"
          onClick={() => setOpen(null)}
        >
          Close photo
        </Button>
        {photo && <img src={photo.url} alt="Full-size chat photo" />}
      </dialog>
    </>
  );
}
