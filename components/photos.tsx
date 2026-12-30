"use client";
import { ImagePlus, RefreshCw, X } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, read } from "@/lib/api/client";
import {
  type PhotoKey,
  type PhotoRef,
  photoInput,
  photoSize,
  photoUpdate,
  recordId,
  type Setup,
} from "@/lib/gym/schemas";
import { Button } from "./ui/button";
import { ConfirmAction } from "./ui/confirm-action";

async function imageSource(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 15_000_000
  ) {
    throw new Error("Choose a JPEG, PNG or WebP under 15 MB");
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not open the photo");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.78, 0.6, 0.4, 0.25]) {
      const source = canvas.toDataURL("image/webp", quality);
      if (source.length <= photoSize) return source;
    }
    throw new Error("Try a smaller photo");
  } finally {
    bitmap.close();
  }
}

export function Photos({ target, data }: { target: PhotoRef; data: Setup }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revisions, setRevisions] = useState<Record<string, number>>({});
  const [replacement, setReplacement] = useState<{
    key: PhotoKey;
    file: File;
  } | null>(null);
  const images =
    data.photos?.filter(
      (p) => p.kind === target.kind && p.parentId === target.parentId,
    ) ?? [];
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save photo");
    } finally {
      setBusy(false);
    }
  }
  return (
    <fieldset>
      <legend>Photos · saved separately</legend>
      <div className="photos">
        <label className="photo-upload">
          <span className="inline-flex items-center gap-1">
            <ImagePlus className="size-4" aria-hidden="true" /> Add photo
          </span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file)
                void run(async () =>
                  read(
                    api.v1.gym.photos.$post({
                      json: photoInput.parse({
                        ...target,
                        source: await imageSource(file),
                      }),
                    }),
                    recordId,
                  ),
                );
              event.target.value = "";
            }}
          />
        </label>
        {images.map((key, index) => (
          <div
            key={key.id}
            className="flex flex-wrap items-center gap-2 rounded-lg border p-2"
          >
            <Image
              src={`/api/image/${key.kind}/${key.parentId}/${key.id}?v=${revisions[key.id] ?? 0}`}
              unoptimized
              width={40}
              height={40}
              className="size-9 rounded object-cover"
              alt={`Photo ${index + 1}`}
            />
            <label className="photo-upload">
              <span className="inline-flex items-center gap-1">
                <RefreshCw className="size-4" aria-hidden="true" /> Replace
                photo {index + 1}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={busy}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) setReplacement({ key, file });
                  event.target.value = "";
                }}
              />
            </label>
            <ConfirmAction
              label={`Remove photo ${index + 1}`}
              title={`Remove photo ${index + 1}?`}
              disabled={busy}
              action={async () => {
                await read(
                  api.v1.gym.photos[":kind"][":parentId"][":id"].$delete({
                    param: key,
                  }),
                  recordId,
                );
                if (replacement?.key.id === key.id) setReplacement(null);
                router.refresh();
              }}
            >
              This photo will be permanently deleted.
            </ConfirmAction>
          </div>
        ))}
        {replacement && (
          <div className="flex w-full flex-wrap items-center gap-2 rounded-lg border p-2">
            <span className="min-w-0 break-all text-sm">
              {replacement.file.name}
            </span>
            <ConfirmAction
              label="Save replacement"
              title="Replace the current photo?"
              icon={RefreshCw}
              disabled={busy}
              action={async () => {
                const { key, file } = replacement;
                const json = photoUpdate.parse({
                  ...key,
                  source: await imageSource(file),
                });
                await read(api.v1.gym.photos.$patch({ json }), recordId);
                setRevisions((current) => ({
                  ...current,
                  [key.id]: (current[key.id] ?? 0) + 1,
                }));
                setReplacement(null);
                router.refresh();
              }}
            >
              The existing photo will be replaced with {replacement.file.name}.
            </ConfirmAction>
            <Button
              type="button"
              variant="ghost"
              size="touch"
              onClick={() => setReplacement(null)}
            >
              <X aria-hidden="true" /> Cancel replacement
            </Button>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </fieldset>
  );
}
