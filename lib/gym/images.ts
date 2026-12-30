import sharp from "sharp";
import { ApiError } from "../api/error";
import { photoSize } from "./schemas";
export async function normalizePhoto(source: string) {
  const [header, payload] = source.split(",");
  if (!payload) throw new ApiError(400, "Missing image");
  try {
    const image = sharp(Buffer.from(payload, "base64"), {
      limitInputPixels: 25000000,
    });
    const { format } = await image.metadata();
    if (header !== `data:image/${format};base64`) throw new Error();
    for (const quality of [86, 70, 50, 32]) {
      const bytes = await image
        .clone()
        .rotate()
        .resize({
          width: 1200,
          height: 1200,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality })
        .toBuffer();
      const result = `data:image/webp;base64,${bytes.toString("base64")}`;
      if (result.length <= photoSize) return result;
    }
  } catch {
    throw new ApiError(
      400,
      "Use a valid JPEG, PNG or WebP up to 25 megapixels",
    );
  }
  throw new ApiError(400, "Try a smaller photo");
}
