import { recordingClock } from "./recording-time";
import { expect, it, vi } from "vitest";
import { normalize, type Picked } from "../scripts/snapshot";
import { Run } from "../server/run";

function sample(): Picked[] {
  return ["a", "b"].map((id, n) => ({
    outlet: {
      id,
      name: "Example " + id,
      areaName: "Test area",
      availabilityStatus: "OPEN",
      distanceKm: 1,
    },
    dishes: [1, 2, 3].map((i) => ({
      id: id + i,
      name: "Test " + i,
      price: (150 + i) * (n ? 100 : 1),
      inStock: 1,
      hasVariants: false,
      hasAddons: false,
    })),
    rupees: 151,
    source: "get_restaurant_menu",
  }));
}
it("normalizes verified menu units, keeps outlet IDs and seeds both restaurants", () => {
  const pair = sample();
  Object.assign(pair[0].outlet, { privateField: "excluded" });
  const data = normalize(pair, "2026-12-19");
  expect(JSON.stringify(data)).not.toContain("excluded");
  expect(data.items.map((i) => i.pricePaise)).toEqual([
    15100, 15100, 15200, 15200, 15300, 15300,
  ]);
  const run = new Run(data, recordingClock);
  expect(run.orders.map((o) => o.items[0].swiggyItemId)).toEqual([
    "a1",
    "b1",
    "a1",
  ]);
});
it("rejects unsupported prices, closed or distant outlets, unavailable stock and required customizations", () => {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const invalid: ((p: Picked) => void)[] = [
      (p) => (p.rupees = 200),
      (p) => (p.outlet.availabilityStatus = "CLOSED"),
      (p) => (p.outlet.distanceKm = 5),
      (p) => (p.outlet.areaName = "Another area"),
      (p) => (p.dishes[0].inStock = 0),
      (p) => (p.dishes[1].hasVariants = true),
      (p) => (p.dishes[2].hasAddons = true),
      (p) => (p.dishes[2].restaurant_id = "other"),
    ];
    for (const mutate of invalid) {
      const pair = sample();
      mutate(pair[0]);
      expect(() => normalize(pair, "2026-12-19")).toThrow();
    }
  } finally {
    spy.mockRestore();
  }
});

it("replays saved choices against scoped dish search without requesting an address", async () => {
  const { run } = await import("../scripts/selection");
  const snapshots = await import("../scripts/snapshot");
  const pair = sample();
  const save = vi.spyOn(snapshots, "save").mockResolvedValue(undefined);
  const choices = pair.map(({ outlet, dishes, rupees }) => ({
    query: "test",
    id: outlet.id,
    items: dishes.map((d) => d.id),
    dishQueries: ["meal"],
    rupees,
  }));
  const call = vi.fn(async (name: string, args: Record<string, unknown>) => {
    if (name === "search_restaurants")
      return { data: { restaurants: pair.map((p) => p.outlet) }, text: "" };
    expect(name).toBe("search_menu");
    const target = pair.find(
      (p) => p.outlet.id === args.restaurantIdOfAddedItem,
    )!;
    const items = target.dishes.map(({ id, ...d }) => ({
      ...d,
      menu_item_id: id,
      restaurant_id: target.outlet.id,
    }));
    return {
      data: {
        items: [{ ...items[0], restaurant_id: "other", price: 5 }, ...items],
      },
      text: "",
    };
  });
  try {
    const reader = {
      call,
      schemas: new Map(),
      location: { latitude: 26.2758, longitude: 73.005 },
      origin: "https://mcp.swiggy.com/food",
    };
    const command = "save " + JSON.stringify(choices);
    expect(await run(reader, command)).toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
    const picked = save.mock.calls[0][0];
    expect(picked.map((p) => p.source)).toEqual(["search_menu", "search_menu"]);
    expect(normalize(picked, "2026-12-19").items[0].pricePaise).toBe(15100);
    pair[1].outlet.availabilityStatus = "CLOSED";
    await expect(run(reader, command)).rejects.toThrow();
    expect(save).toHaveBeenCalledTimes(1);
  } finally {
    save.mockRestore();
  }
});

it("supports more than two restaurants with uneven menus and preserves the original seeded route", () => {
  const more = sample()[0];
  more.outlet.id = "extra";
  more.dishes.push({ ...more.dishes[0], id: "extra-4" });
  const data = normalize([...sample(), more], "2026-12-19");
  expect(data.items).toHaveLength(10);
  expect(new Set(data.items.map((i) => i.id)).size).toBe(10);
  const run = new Run(data, recordingClock);
  expect(run.orders.map((o) => o.restaurantId)).toEqual(["r0", "r1", "r0"]);
  expect(run.slot("2027-01-08-18").restaurantIds).toEqual(["r0", "r1", "r2"]);
  run.edit("A", "cart", run.draft("A", "cart").version, {
    restaurantId: "r2",
    slotId: "2027-01-08-18",
    items: [{ id: "i2", quantity: 1 }],
  });
  const quote = run
    .preview("A", "cart")
    .quotes.find((q) => q.slotId === "2027-01-08-18")!;
  expect(quote.pooled.total).toBe(17100);
  expect(quote.guaranteed.total).toBe(35100);
});
it("accepts unsigned Swiggy image URLs and rejects credentials, redirects and unsupported content", async () => {
  const { imageSource, downloadPhoto } = await import("../scripts/photos");
  const url = "https://media-assets.swiggy.com/swiggy/image/upload/example.jpg";
  expect(imageSource(url)).toBe(url);
  for (const value of [
    "http://media-assets.swiggy.com/dish.jpg",
    "https://example.invalid/photo",
    "https://user@media-assets.swiggy.com/test",
    url + "?key=private",
  ])
    expect(imageSource(value)).toBeUndefined();
  const get = vi.fn(async () => new Response("<html></html>"));
  vi.stubGlobal("fetch", get);
  try {
    await expect(downloadPhoto(url)).rejects.toThrow();
    expect(get).toHaveBeenCalledWith(
      url,
      expect.objectContaining({ credentials: "omit", redirect: "error" }),
    );
  } finally {
    vi.unstubAllGlobals();
  }
});
it("matches each displayed INR price to the dish and restaurant before saving", async () => {
  const { select } = await import("../scripts/curate");
  const p = sample()[0];
  const dishes = p.dishes.map((d) => ({
    ...d,
    query: "rice",
    restaurant_id: "a",
    menu_item_id: d.id,
    label: "₹" + d.price,
  }));
  const rows = [{ outlet: p.outlet, query: "meal", dishes }];
  expect(select(rows, ["a,a1,a2,a3"])[0].rupees).toBe(151);
  dishes[1].label = "₹153";
  expect(() => select(rows, ["a,a1,a2,a3"])).toThrow();
  expect(() => select(rows, ["a,a1,b2,a3"])).toThrow();
});
