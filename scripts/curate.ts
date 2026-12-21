import { readFile } from "node:fs/promises";
import { save, type Dish, type Outlet, type Picked } from "./snapshot";

type Row = Dish & { query: string; label?: string };
type Candidate = { outlet: Outlet; query: string; dishes: Row[] };
export function select(rows: Candidate[], selection: string[]): Picked[] {
  return selection.map((value) => {
    const [id, ...ids] = value.split(",");
    const candidate = rows.find((c) => c.outlet.id === id);
    if (!candidate || ids.length < 3)
      throw Error("Select a discovered outlet and at least three dishes.");
    const dishes = ids.map((item) => {
      const row = candidate.dishes.find(
        (d) => d.menu_item_id === item && d.restaurant_id === id,
      );
      if (!row) throw Error("Dish not found in that outlet.");
      return row;
    });
    const prices = dishes.map((d) => Number(d.label?.replace(/[^0-9.]/g, "")));
    const factor = [1, 100].find((m) =>
      dishes.every(
        (d, i) =>
          prices[i] > 0 &&
          Math.round(prices[i] * 100) === Math.round(Number(d.price) * m),
      ),
    );
    if (!factor)
      throw Error("Every selected item must match its displayed INR price.");
    return {
      outlet: candidate.outlet,
      dishes,
      source: "search_menu",
      rupees: prices[0],
      discovery: {
        query: candidate.query,
        dishQueries: [...new Set(dishes.map((d) => d.query))],
      },
    };
  });
}

export async function curate(selection: string[]) {
  const { origin, location, fetched, outlets } = JSON.parse(
    await readFile(".catalogue/discovery.json", "utf8"),
  );
  if (
    origin !== "https://mcp.swiggy.com/food" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(fetched)
  )
    throw Error("Missing catalogue provenance.");
  if (!selection.length) {
    for (const c of outlets as Candidate[]) {
      console.log(c.outlet.id, c.outlet.name, c.outlet.availabilityStatus);
      for (const d of c.dishes) {
        if (
          d.inStock === 1 &&
          d.hasVariants === false &&
          (d.hasAddons === false ||
            (d.addons?.length && d.addons.every((a) => a.minAddons === 0)))
        )
          console.log(
            d.menu_item_id,
            d.name,
            d.price,
            d.label,
            d.imageUrl ? "photo" : "",
          );
      }
    }
    return;
  }
  const picks: Picked[] = [];
  for (const spec of selection) {
    if (!spec.startsWith("keep:")) {
      picks.push(...select(outlets, [spec]));
      continue;
    }
    // Keep a previously verified menu as-is during an off-hours image refresh.
    // Never add new dishes to an outlet that is currently closed.
    const id = spec.slice(5);
    const previous = JSON.parse(await readFile("catalogue.local.json", "utf8"));
    const restaurant = previous.restaurants.find(
      (r: { swiggyRestaurantId: string }) => r.swiggyRestaurantId === id,
    );
    const check = previous.checks.find(
      (c: { restaurantId: string }) => c.restaurantId === id,
    );
    if (
      !restaurant ||
      previous.origin !== origin ||
      check?.availabilityStatus !== "OPEN"
    )
      throw Error("No verified prior menu for " + id);
    const old = previous.items.filter(
      (item: { restaurantId: string }) => item.restaurantId === restaurant.id,
    );
    const [pick] = select(outlets, [
      [
        id,
        ...old.map((item: { swiggyItemId: string }) => item.swiggyItemId),
      ].join(","),
    ]);
    if (
      !pick.dishes.every(
        (d, i) =>
          Math.round(
            Number(d.price) * (pick.rupees === pick.dishes[0].price ? 100 : 1),
          ) === old[i].pricePaise &&
          d.name.replace(/\s/g, "") === old[i].name.replace(/\s/g, ""),
      )
    )
      throw Error("Menu changed. Review when the restaurant is open.");
    pick.menuFetched = check.menuFetched ?? previous.fetched;
    pick.outlet = {
      id,
      name: restaurant.name,
      areaName: restaurant.neighbourhood,
      distanceKm: check.distanceKm,
      availabilityStatus: check.availabilityStatus,
    };
    picks.push(pick);
  }
  await save(picks, origin, location, fetched);
}
