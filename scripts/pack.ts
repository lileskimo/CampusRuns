import { build } from "esbuild";
import {
  mkdir,
  mkdtemp,
  writeFile,
  copyFile,
  cp,
  readFile,
} from "node:fs/promises";
import { basename } from "node:path";
import { createHash } from "node:crypto";
import { catalogue, fixtures } from "../server/catalogue";

const data = catalogue("snapshot");
if (data === fixtures)
  throw Error("A valid private catalogue is required for the Render package.");
if (data.items.some((item) => !item.photo))
  throw Error("Every selected dish needs a cached photo before packaging.");
// Copy only display fields, omitting discovery metadata, queries and upstream IDs.
const offline = {
  restaurants: data.restaurants.map(({ id, name, neighbourhood, source }) => ({
    id,
    name,
    neighbourhood,
    source,
    imported: true,
  })),
  items: data.items.map(
    ({ id, name, restaurantId, pricePaise, available, veg, photo }) => ({
      id,
      name,
      restaurantId,
      pricePaise,
      available,
      veg,
      photo,
    }),
  ),
};
await mkdir(".render-private", { recursive: true, mode: 0o700 });
const out = await mkdtemp(".render-private/offline-");
await mkdir(out + "/menu-images/photos", { recursive: true });
await mkdir(out + "/dist");
for (const file of ["index.html", "jodhpur.webp", "mark.svg", "assets"])
  await cp("dist/" + file, out + "/dist/" + file, { recursive: true });
await copyFile(
  ".catalogue/swiggy-square.jpg",
  out + "/menu-images/swiggy-square.jpg",
);
const photos = new Set(
  offline.items.flatMap((i) => (i.photo ? [basename(i.photo)] : [])),
);
for (const name of photos) {
  const bytes = await readFile(".catalogue/photos/" + name);
  if (createHash("sha256").update(bytes).digest("hex") !== name.split(".")[0])
    throw Error("Corrupt cached image.");
  await writeFile(out + "/menu-images/photos/" + name, bytes);
}
await writeFile(out + "/offline.json", JSON.stringify(offline));
const bundle = await build({
  entryPoints: ["server/offline.ts"],
  bundle: true,
  platform: "node",
  target: "node22",
  format: "cjs",
  outfile: out + "/server.cjs",
  metafile: true,
  legalComments: "eof",
});
if (
  Object.keys(bundle.metafile.inputs).some(
    (p) => p.includes("modelcontextprotocol") || p.startsWith("scripts/"),
  )
)
  throw Error("Unexpected import in production server");
await writeFile(
  out + "/package.json",
  JSON.stringify(
    {
      name: "campus-runs-offline",
      private: true,
      engines: { node: "22.x" },
      scripts: { start: "node server.cjs", build: "node --check server.cjs" },
    },
    null,
    2,
  ),
);
console.log(
  out,
  offline.restaurants.length,
  "restaurants,",
  offline.items.length,
  "items,",
  photos.size,
  "unique photos",
);
