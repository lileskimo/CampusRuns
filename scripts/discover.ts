// Keep only public catalogue fields. In particular, never persist a tool
// response, authorization header, session identifier, or a signed URL.
import { mkdir, rename, writeFile } from "node:fs/promises";
import type { Reader } from "./import";
import type { Dish, Outlet } from "./snapshot";
import { imageSource } from "./photos";

type Discovery = {
  restaurants?: Outlet[];
  dishes?: { id?: string; restaurantId?: string; imageUrl?: string }[];
  items?: Dish[];
};
type Candidate = {
  outlet: Outlet;
  query: string;
  dishes: (Dish & { query: string; label?: string })[];
};

export function displayedPrice(text: string, item: Dish) {
  const id = item.menu_item_id ?? item.id;
  const lines = text.split("\n").filter((line) => line.includes(item.name));
  const exact = id && lines.find((line) => line.includes(id));
  const match = (exact || (lines.length === 1 && lines[0]) || "").match(
    /(?:₹|INR\s*|Rs\.\s*)\s*[\d,]+(?:\.\d{1,2})?/i,
  );
  return match?.[0];
}
export function discovery(reader: Reader) {
  const outlets = new Map<string, Candidate>();
  const images = new Map<string, string>();
  const fetched = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Kolkata",
  });
  async function store() {
    await mkdir(".catalogue", { recursive: true, mode: 0o700 });
    const file = ".catalogue/discovery.json";
    await writeFile(
      file + ".tmp",
      JSON.stringify(
        {
          origin: reader.origin,
          location: reader.location,
          fetched,
          outlets: [...outlets.values()],
        },
        null,
        2,
      ),
      { mode: 0o600 },
    );
    await rename(file + ".tmp", file);
  }
  async function search(query: string) {
    const { data } = await reader.call("search_restaurants", { query });
    const result = data as Discovery;
    for (const dish of result.dishes ?? []) {
      const image = imageSource(dish.imageUrl);
      if (dish.id && dish.restaurantId && image)
        images.set(dish.restaurantId + "/" + dish.id, image);
    }
    const near = (result.restaurants ?? []).filter(
      (r) =>
        r.id &&
        r.areaName?.trim().toLowerCase() === "sardarpura" &&
        typeof r.distanceKm === "number" &&
        r.distanceKm <= 2,
    );
    for (const { id, name, areaName, distanceKm, availabilityStatus } of near) {
      if (!outlets.has(id))
        outlets.set(id, {
          outlet: { id, name, areaName, distanceKm, availabilityStatus },
          query,
          dishes: [],
        });
    }
    await store();
    console.log(
      query,
      near.map((r) => [r.id, r.name, r.availabilityStatus]),
    );
    return near;
  }
  async function dishes(id: string, query: string) {
    const outlet = outlets.get(id);
    if (!outlet) return;
    const { data, text } = await reader.call("search_menu", {
      restaurantIdOfAddedItem: id,
      query,
    });
    const rows = (data as Discovery).items ?? [];
    let photos = 0;
    for (const item of rows) {
      if (item.restaurant_id !== id || !item.menu_item_id) continue;
      const {
        menu_item_id,
        name,
        price,
        inStock,
        isVeg,
        hasAddons,
        hasVariants,
      } = item;
      const imageUrl =
        imageSource(item.imageUrl) ?? images.get(id + "/" + menu_item_id);
      if (imageUrl) photos++;
      const old = outlet.dishes.find((d) => d.menu_item_id === menu_item_id);
      if (old) {
        old.imageUrl ??= imageUrl;
        continue;
      }
      outlet.dishes.push({
        menu_item_id,
        restaurant_id: id,
        name,
        price,
        inStock,
        isVeg,
        imageUrl,
        hasAddons,
        hasVariants:
          hasVariants || !!item.variations?.length || !!item.variantsV2?.length,
        addons: item.addons?.map((g) => ({ minAddons: g.minAddons })),
        label: displayedPrice(text, item),
        query,
      });
    }
    await store();
    console.log(id, query, rows.length, "results,", photos, "dish photos");
  }
  async function expand() {
    for (const query of [
      "pizza",
      "veg biryani",
      "burger",
      "rolls",
      "desserts",
      "sandwich",
      "ice cream",
    ]) {
      const near = await search(query);
      if (query === "pizza" || query === "veg biryani") {
        const id = query === "pizza" ? "382136" : "94193";
        if (!outlets.has(id))
          await search(
            query === "pizza" ? "La Pino'z Pizza" : "Shree Kissan Bhojnalay",
          );
        for (const term of query === "pizza"
          ? ["pizza", "garlic bread"]
          : ["biryani", "rice", "paneer"])
          await dishes(id, term);
      } else {
        const next = near.find(
          (r) =>
            r.availabilityStatus === "OPEN" &&
            !outlets.get(r.id)?.dishes.length,
        );
        if (next) await dishes(next.id, query);
      }
    }
  }
  return { search, dishes, expand };
}
