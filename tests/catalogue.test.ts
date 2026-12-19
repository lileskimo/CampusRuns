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
  const run = new Run(data);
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
