import { readFileSync } from "node:fs";
import type { Catalogue } from "../shared/types";
export const fixtures: Catalogue = {
  restaurants: ["Blue City Pizza", "The Biryani Pot"].map((name, i) => ({
    id: "r" + i,
    name,
    neighbourhood: "Sardarpura",
    source: "Demo catalogue",
  })),
  items: [
    [
      "Margherita",
      189,
      "Fresh basil, mozzarella and tomato on a hand-stretched base.",
    ],
    ["Veg Biryani", 169, "Fragrant basmati, garden vegetables and fresh mint."],
    [
      "Farmhouse",
      249,
      "Roasted peppers, mushrooms, onions and cherry tomatoes.",
    ],
    [
      "Chicken Biryani",
      219,
      "Slow-cooked spiced chicken with saffron basmati rice.",
    ],
    ["Garlic Bread", 99, "Golden garlic toast with melted cheese and herbs."],
    ["Raita", 39, "Chilled curd, grated cucumber and roasted cumin."],
  ].map(([name, price, description], i) => ({
    name: String(name),
    description: String(description),
    pricePaise: Number(price) * 100,
    veg: i !== 3,
    id: "i" + i,
    restaurantId: "r" + (i % 2),
    available: true,
    photo: "/dish" + i + ".webp",
  })),
};
export function catalogue(): Catalogue {
  if (process.env.CATALOGUE === "snapshot")
    try {
      const data = JSON.parse(readFileSync("catalogue.local.json", "utf8"));
      if (
        data.origin === "https://mcp.swiggy.com/food" &&
        data.fetched &&
        data.restaurants.length === 2 &&
        data.restaurants.every(
          (r: any, i: number) =>
            r.id === "r" + i &&
            r.swiggyRestaurantId &&
            r.name &&
            r.neighbourhood &&
            data.items.filter((x: any) => x.restaurantId === r.id).length >= 3,
        ) &&
        new Set(data.items.map((x: any) => x.id)).size === data.items.length &&
        data.items.every(
          (x: any) =>
            x.available &&
            x.name &&
            x.swiggyItemId &&
            Number.isSafeInteger(x.pricePaise) &&
            x.pricePaise > 0,
        )
      ) {
        return {
          restaurants: data.restaurants.map((r: any) => ({
            ...r,
            source: "Swiggy Food MCP catalogue · fetched " + data.fetched,
          })),
          items: data.items,
        };
      }
      throw Error();
    } catch {
      console.warn("No valid snapshot. Using Demo catalogue.");
    }
  return fixtures;
}
