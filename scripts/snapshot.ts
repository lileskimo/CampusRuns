import { writeFile, rename, readFile } from "node:fs/promises";
import { localPhoto } from "../server/catalogue";
import { downloadPhoto, imageSource } from "./photos";
import type { Item, Restaurant } from "../shared/types";

export type Outlet = {
  id: string;
  name: string;
  areaName?: string;
  distanceKm?: number;
  availabilityStatus?: string;
  city?: string;
  isOpen?: boolean;
};
export type Dish = {
  imageUrl?: string;
  id?: string;
  menu_item_id?: string;
  restaurant_id?: string;
  name: string;
  price?: number;
  inStock?: number;
  isVeg?: boolean;
  hasVariants?: boolean;
  hasAddons?: boolean;
  addons?: { minAddons?: number }[];
  variations?: unknown[];
  variantsV2?: unknown[];
};
export type Picked = {
  outlet: Outlet;
  menuFetched?: string;
  dishes: Dish[];
  rupees: number;
  source: "get_restaurant_menu" | "search_menu";
  discovery?: { query: string; dishQueries?: string[]; pages?: number[] };
};

function requireValue(condition: unknown, message: string): asserts condition {
  if (!condition) {
    console.error(message);
    throw Error();
  }
}

// Verify an independent displayed INR price before normalizing the outlet.
export function normalize(pair: Picked[], fetched: string) {
  const restaurants: Restaurant[] = [];
  const menus: Item[][] = [];
  requireValue(
    pair.length >= 2 &&
      new Set(pair.map((p) => p.outlet.id)).size === pair.length,
    "Choose at least two distinct outlets.",
  );
  for (const [index, { outlet, dishes, rupees }] of pair.entries()) {
    const area = outlet.areaName?.trim();
    requireValue(
      outlet.id &&
        outlet.name &&
        outlet.availabilityStatus === "OPEN" &&
        area &&
        area.toLowerCase() === pair[0].outlet.areaName?.trim().toLowerCase() &&
        typeof outlet.distanceKm === "number" &&
        outlet.distanceKm >= 0 &&
        outlet.distanceKm <= 2,
      "Choose nearby open outlets from one neighbourhood.",
    );
    const restaurantId = "r" + index;
    restaurants.push({
      id: restaurantId,
      // Sponsored search results append a placement marker to the outlet name.
      name: outlet.name.replace(/\s+\(Ad\)$/, ""),
      neighbourhood: area,
      swiggyRestaurantId: outlet.id,
      source:
        "Swiggy Food MCP catalogue · fetched " +
        (pair[index].menuFetched ?? fetched),
    });
    requireValue(
      dishes.length >= 3,
      "Choose at least three dishes per restaurant.",
    );
    const expected = Math.round(rupees * 100);
    const multiplier = [1, 100].find(
      (m) => Math.round(Number(dishes[0].price) * m) === expected,
    );
    requireValue(
      multiplier && expected > 0 && Number.isSafeInteger(expected),
      "The displayed INR price does not match the menu.",
    );
    const ids = new Set<string>();
    menus.push(
      dishes.map((d, i) => {
        const swiggyItemId = d.menu_item_id ?? d.id;
        const pricePaise = Math.round(Number(d.price) * multiplier);
        requireValue(
          swiggyItemId &&
            !ids.has(swiggyItemId) &&
            d.name &&
            d.inStock === 1 &&
            (!d.restaurant_id || d.restaurant_id === outlet.id) &&
            !d.variations?.length &&
            !d.variantsV2?.length &&
            d.hasVariants === false &&
            (d.hasAddons === false ||
              (d.addons?.length && d.addons.every((a) => a.minAddons === 0))) &&
            typeof d.price === "number" &&
            Number.isSafeInteger(pricePaise) &&
            pricePaise > 0,
          "Select distinct, in-stock dishes without required customizations.",
        );
        ids.add(swiggyItemId);
        return {
          id: "i" + (i * pair.length + index),
          swiggyItemId,
          restaurantId,
          name: d.name
            .trim()
            .replace(/\s*\(\s*/g, " (")
            .replace(/\s+/g, " "),
          pricePaise,
          available: true,
          veg: d.isVeg,
        };
      }),
    );
  }
  const items = menus
    .flat()
    .sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
  return { restaurants, items };
}
export async function save(
  pair: Picked[],
  origin: string,
  location: { latitude: number; longitude: number },
  fetched = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Kolkata",
  }),
) {
  const catalogue = normalize(pair, fetched);
  const photos: Record<string, string> = {};
  const cache = new Map<string, string>();
  try {
    const previous = JSON.parse(await readFile("catalogue.local.json", "utf8"));
    for (const item of previous.items as Item[]) {
      const photo = localPhoto(item.photo);
      const url = imageSource(previous.photos?.[item.id]);
      if (photo && url) cache.set(url, photo);
    }
  } catch {
    // First import, or no usable photo cache.
  }
  const queue = catalogue.items.slice();
  // Local IDs interleave the menus, even if the menus have different lengths.
  async function worker() {
    for (let item = queue.shift(); item; item = queue.shift()) {
      const restaurant = pair[Number(item.restaurantId.slice(1))];
      const dish = restaurant.dishes.find(
        (d) => (d.menu_item_id ?? d.id) === item!.swiggyItemId,
      );
      const url = imageSource(dish?.imageUrl);
      if (!url) continue;
      try {
        item.photo = cache.get(url) ?? (await downloadPhoto(url));
        if (item.photo) photos[item.id] = url;
      } catch {
        console.warn("Photo unavailable for", item.id);
      }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  console.log(Object.keys(photos).length, "verified dish photos cached");
  const snapshot = {
    photos,
    origin,
    fetched,
    location,
    tools: ["search_restaurants", ...new Set(pair.map((p) => p.source))],
    choices: pair.map(({ outlet, rupees, dishes, discovery }) => ({
      id: outlet.id,
      query: discovery?.query,
      dishQueries: discovery?.dishQueries,
      pages: discovery?.pages,
      items: dishes.map((d) => d.menu_item_id ?? d.id),
      rupees,
    })),
    checks: pair.map(({ outlet, rupees, menuFetched }) => ({
      menuFetched: menuFetched ?? fetched,
      restaurantId: outlet.id,
      distanceKm: outlet.distanceKm,
      availabilityStatus: outlet.availabilityStatus,
      firstItemRupees: rupees,
    })),
    ...catalogue,
  };
  await writeFile(
    "catalogue.local.json.tmp",
    JSON.stringify(snapshot, null, 2),
    { mode: 0o600 },
  );
  await rename("catalogue.local.json.tmp", "catalogue.local.json");
  console.log(
    "Saved verified local snapshot.",
    catalogue.restaurants.map((r) => r.name),
    catalogue.items.length,
    "dishes",
  );
}
