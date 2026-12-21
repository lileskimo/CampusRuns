// Fetch only the HTTPS image URL supplied by the catalogue. Never forward
// credentials or follow redirects to another host.
export function imageSource(raw?: string) {
  if (!raw || typeof raw !== "string") return;
  try {
    const url = new URL(raw);
    if (
      url.protocol === "https:" &&
      !url.port &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      ["media-assets.swiggy.com", "res.cloudinary.com"].includes(
        url.hostname,
      ) &&
      (url.hostname !== "res.cloudinary.com" ||
        url.pathname.startsWith("/swiggy/"))
    )
      return url.href;
  } catch {}
}

import { createHash } from "node:crypto";
import { mkdir, writeFile, rename } from "node:fs/promises";
import { existsSync } from "node:fs";

export async function downloadPhoto(raw?: string) {
  const source = imageSource(raw);
  if (!source) return;
  const response = await fetch(source, {
    headers: { Accept: "image/webp,image/jpeg,image/png" },
    redirect: "error",
    credentials: "omit",
    signal: AbortSignal.timeout(15000),
  });
  const max = 6 * 1024 * 1024;
  if (
    !response.ok ||
    !response.body ||
    Number(response.headers.get("content-length")) > max
  )
    throw Error("Image unavailable");
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.length;
    if (size > max) throw Error("Image too large");
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  const extension = bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
    ? "jpg"
    : bytes
          .subarray(0, 8)
          .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      ? "png"
      : bytes.toString("ascii", 0, 4) === "RIFF" &&
          bytes.toString("ascii", 8, 12) === "WEBP"
        ? "webp"
        : undefined;
  if (!extension || size < 256) throw Error("Unrecognized image");
  const name =
    createHash("sha256").update(bytes).digest("hex") + "." + extension;
  const path = ".catalogue/photos/" + name;
  if (!existsSync(path)) {
    await mkdir(".catalogue/photos", { recursive: true, mode: 0o700 });
    await writeFile(path + ".tmp", bytes, { mode: 0o600 });
    await rename(path + ".tmp", path);
  }
  return "/catalogue-photos/" + name;
}
