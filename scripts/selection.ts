import type { Reader } from "./import";
import { save, type Picked, type Outlet, type Dish } from "./snapshot";

type Category = { items?: Dish[]; subcategories?: Category[] };
type Result = {
  restaurants?: Outlet[];
  restaurant?: Outlet;
  items?: Dish[];
  categories?: Category[];
  hasMore?: boolean;
  nextOffset?: number;
};
function dishes(category: Category): Dish[] {
  return [
    ...(category.items ?? []),
    ...(category.subcategories ?? []).flatMap(dishes),
  ];
}

async function search(reader: Reader, query: string) {
  const { data } = await reader.call("search_restaurants", { query });
  return (data as Result).restaurants ?? [];
}

async function menu(reader: Reader, id: string, query?: string, page?: number) {
  const { data, text } = query
    ? await reader.call("search_menu", { restaurantIdOfAddedItem: id, query })
    : await reader.call("get_restaurant_menu", {
        restaurantId: id,
        ...(page ? { page } : {}),
        ...(reader.schemas.get("get_restaurant_menu")?.properties?.pageSize
          ? { pageSize: 8 }
          : {}),
      });
  const results = data as Result;
  const r = results.restaurant;
  if (
    !query &&
    (!r ||
      r.id !== id ||
      r.isOpen !== true ||
      r.city?.trim().toLowerCase() !== "jodhpur")
  ) {
    console.log("Menu did not verify open status, outlet ID and city.");
    throw Error();
  }
  const items = query
    ? (results.items ?? []).filter((i) => i.restaurant_id === id)
    : (results.categories?.flatMap(dishes) ?? []);
  return { r, items, lines: text.split("\n"), more: results.hasMore };
}

type Choice = {
  query: string;
  id: string;
  items: string[];
  rupees: number;
  dishQueries?: string[];
  pages?: number[];
};
async function pick(reader: Reader, choice: Choice): Promise<Picked> {
  const outlet = (await search(reader, choice.query)).find(
    (r) => r.id === choice.id && r.availabilityStatus === "OPEN",
  );
  if (!outlet) throw Error();
  const all: Dish[] = [];
  if (choice.dishQueries?.length) {
    for (const query of choice.dishQueries)
      all.push(...(await menu(reader, choice.id, query)).items);
  } else {
    for (const page of choice.pages ?? [undefined]) {
      const { r, items } = await menu(reader, choice.id, undefined, page);
      if (
        r?.areaName?.trim().toLowerCase() !==
        outlet.areaName?.trim().toLowerCase()
      )
        throw Error();
      all.push(...items);
    }
  }
  const dishes = choice.items.map((id) => {
    const dish = all.find((d) => (d.menu_item_id ?? d.id) === id);
    if (!dish) throw Error();
    return dish;
  });
  return {
    outlet,
    dishes,
    discovery: {
      query: choice.query,
      dishQueries: choice.dishQueries,
      pages: choice.pages,
    },
    rupees: choice.rupees,
    source: choice.dishQueries?.length ? "search_menu" : "get_restaurant_menu",
  };
}
export async function run(reader: Reader, command: string) {
  const [action, id, ...words] = command.split(/\s+/);
  if (action === "search") {
    for (const r of await search(reader, [id, ...words].join(" ")))
      console.log(r.id, r.name, r.areaName, r.distanceKm, r.availabilityStatus);
  } else if (action === "menu" || action === "dishes") {
    const { r, items, lines, more } = await menu(
      reader,
      id,
      action === "dishes" ? words.join(" ") : undefined,
      action === "menu" && words.length ? Number(words[0]) : undefined,
    );
    if (r) console.log(r.id, r.name, r.areaName, r.city, r.isOpen);
    console.log(
      "ID, dish, raw price, stock, variants, addons, required minimums, veg, displayed price",
    );
    for (const i of items) {
      const line =
        lines.find(
          (l) => l.includes(i.name) && l.includes(i.menu_item_id ?? i.id ?? ""),
        ) ?? lines.find((l) => l.includes(i.name));
      console.log(
        i.id ?? i.menu_item_id,
        i.name,
        i.price,
        i.inStock,
        i.hasVariants,
        i.hasAddons,
        i.addons?.map((group) => group.minAddons).join("/") ?? "-",
        i.isVeg,
        line?.match(/(?:₹|INR\s*|Rs\.\s*)\s*[\d,]+(?:\.\d{1,2})?/i)?.[0] ?? "",
      );
    }
    console.log("More pages", more);
  } else if (action === "save") {
    const choices: Choice[] = JSON.parse(command.slice(5));
    if (choices.length < 2) throw Error();
    const list: Picked[] = [];
    for (const choice of choices) list.push(await pick(reader, choice));
    await save(list, reader.origin, reader.location);
    return true;
  } else
    console.log(
      "Use search <query>, menu <id> [page], dishes <id> <query>, save <choices> or exit",
    );
  return false;
}
