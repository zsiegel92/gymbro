import { lookup } from "node:dns/promises";
import { get } from "node:https";
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";
import { ApiError } from "../api/error";

export function imageUrl(raw: string) {
  const url = new URL(raw);
  if (
    url.protocol !== "https:" ||
    url.port ||
    url.username ||
    url.password ||
    isIP(url.hostname) ||
    url.hostname.startsWith("[") ||
    !url.hostname.includes(".")
  )
    throw new ApiError(400, "Use a public HTTPS image URL");
  return url;
}

export async function downloadPhoto(raw: string) {
  const url = imageUrl(raw);
  const error = new ApiError(
    400,
    "Use a direct public JPEG, PNG or WebP link up to 8 MB, without redirects",
  );
  const { address } = await lookup(url.hostname, { family: 4 }).catch(() => {
    throw error;
  });
  if (ipaddr.parse(address).range() !== "unicast") throw error;
  // Pin the validated address for this connection. Keep the hostname for TLS.
  return new Promise<string>((resolve, reject) => {
    const request = get(
      url,
      {
        agent: false,
        family: 4,
        lookup: (_host, _options, done) => done(null, address, 4),
        signal: AbortSignal.timeout(10000),
      },
      (response) => {
        const mime = response.headers["content-type"]?.split(";")[0];
        if (
          response.statusCode !== 200 ||
          !mime ||
          !["image/jpeg", "image/png", "image/webp"].includes(mime)
        ) {
          response.destroy();
          reject(error);
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        response.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > 8000000) {
            response.destroy();
            reject(error);
            return;
          }
          chunks.push(chunk);
        });
        response.on("error", () => reject(error));
        response.on("end", () =>
          resolve(
            `data:${mime};base64,${Buffer.concat(chunks).toString("base64")}`,
          ),
        );
      },
    );
    request.on("error", () => reject(error));
  });
}
