import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { normalizePhoto } from "./images";
import { imageUrl } from "./import-image";
import { photo } from "./schemas";

test("photos are decoded and resized before storage", async () => {
  const bytes = await readFile("public/muscles/chest.png");
  const data = bytes.toString("base64");
  const output = await normalizePhoto(`data:image/png;base64,${data}`);
  assert.match(photo.shape.source.parse(output), /^data:image\/webp;/);
  await assert.rejects(normalizePhoto(`data:image/jpeg;base64,${data}`));
  await assert.rejects(normalizePhoto("data:image/png;base64,YWJj"));
});
test("imports require HTTPS hostnames without credentials or alternate ports", () => {
  for (const value of [
    "http://example.com",
    "https://user@example.org",
    "https://127.0.0.1",
    "https://localhost",
    "https://[::1]",
    "https://example.org:4000",
  ])
    assert.throws(() => imageUrl(value));
  assert.equal(
    imageUrl("https://example.org/photo.jpg").hostname,
    "example.org",
  );
});
