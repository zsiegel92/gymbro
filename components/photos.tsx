"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { z } from "zod";
import { deletePhoto } from "@/lib/actions";
import { api, read } from "@/lib/api/client";
import {
  id,
  type PhotoRef,
  photoInput,
  photoSize,
  type Setup,
} from "@/lib/gym/schemas";
import { Button } from "./ui/button";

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
      <legend>Photos · changes save immediately</legend>
      <div className="photos">
        <label className="photo-upload">
          Add photo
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
                    z.object({ id }),
                  ),
                );
              event.target.value = "";
            }}
          />
        </label>
        {images.map((key, index) => (
          <Button
            type="button"
            key={key.id}
            variant="outline"
            size="touch"
            disabled={busy}
            onClick={() => {
              if (confirm(`Remove photo ${index + 1}?`))
                void run(() => deletePhoto(key));
            }}
          >
            <Image
              src={`/api/image/${key.kind}/${key.parentId}/${key.id}`}
              unoptimized
              width={40}
              height={40}
              className="size-9 rounded object-cover"
              alt=""
            />{" "}
            Remove #{index + 1}
          </Button>
        ))}
        {error && <p role="alert">{error}</p>}
      </div>
    </fieldset>
  );
}
