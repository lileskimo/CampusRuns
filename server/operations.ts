import type { Order, Slot, Trip } from "../shared/types";

// One Run serves a campus and one eligible cluster. Distances are one-way
// road kilometres. Keep money in paise, including fractional-km quotes.
export function pricing(distanceKm: number) {
  if (!Number.isFinite(distanceKm) || distanceKm < 0)
    throw Error("Invalid road distance");
  const guaranteed = Math.round(5000 + Math.max(0, distanceKm - 10) * 1000);
  return {
    distanceKm,
    guaranteed,
    pooled: Math.max(1000, Math.round(guaranteed / 10)),
    threshold: guaranteed * 10,
  };
}

export const defaults = {
  campusName: "IIT Jodhpur",
  cluster: "Sardarpura",
  distanceKm: 25,
  bagsPerRider: 10,
  // Illustrative round trip, once per rider. Configure for other routes.
  payoutPaise: 20_000,
  foodRate: 0.2,
  exceptionPaise: 0,
};

export function compatible(s: Slot, ids: string[], lead: number) {
  const stops = [...new Set(ids)].map((id) => s.kitchens[id]);
  const positions = stops.map((k) => k.positionKm);
  const span = Math.max(...positions) - Math.min(...positions);
  // Kitchens prepare in parallel, timed to the first collection. Allow
  // three minutes per stop and a conservative detour between kitchens.
  const transit =
    Math.ceil(s.deliveryPricing.distanceKm * 1.5 + span * 4) + 3 * stops.length;
  return (
    ids.length <= s.carryingCapacity &&
    span <= 3 &&
    stops.every(
      (k) =>
        k.corridor === stops[0].corridor &&
        transit <= k.qualityMinutes &&
        k.prepMinutes + transit <= lead,
    )
  );
}

export function planTrips(s: Slot, orders: Order[], now: string): Trip[] {
  const assigned = now >= s.pooledCutoffAt;
  const groups: Order[][] = [];
  // Stable first fit. Assign pooled bags first, then append guarantees in
  // booking order. A later booking cannot displace a committed bag.
  for (const mode of ["pooled", "guaranteed"] as const) {
    for (const o of orders) {
      if (
        o.slotId !== s.id ||
        o.deliveryMode !== mode ||
        (o.status !== "Confirmed" && o.status !== "Ready for pickup")
      )
        continue;
      const group = groups.find(
        (g) =>
          (assigned || g[0].deliveryMode === mode) &&
          compatible(
            s,
            [...g.map((x) => x.restaurantId), o.restaurantId],
            mode === "guaranteed" ? 90 : 120,
          ),
      );
      if (group) group.push(o);
      else groups.push([o]);
    }
  }
  return groups.map((g) => {
    const pooled = g.filter((o) => o.deliveryMode === "pooled").length;
    const ids = [...new Set(g.map((o) => o.restaurantId))].sort(
      (a, b) => s.kitchens[a].positionKm - s.kitchens[b].positionKm,
    );
    return {
      id: s.id + "/" + g[0].id,
      type:
        pooled === g.length
          ? "Pooled"
          : pooled
            ? "Mixed"
            : g.length > 1
              ? "Guaranteed"
              : "Dedicated",
      slotId: s.id,
      orderIds: g.map((o) => o.id),
      stops: ids.map((restaurantId) => ({
        restaurantId,
        orderIds: g
          .filter((o) => o.restaurantId === restaurantId)
          .map((o) => o.id),
      })),
      handoff: s.pickupPoint,
      status:
        now >= s.pickupAt
          ? "Ready for pickup"
          : assigned
            ? "Assigned"
            : "Planned",
    };
  });
}

export function economics(
  orders: Order[],
  trips: Trip[],
  config: Pick<typeof defaults, "foodRate" | "payoutPaise" | "exceptionPaise">,
) {
  const ids = new Set(trips.flatMap((t) => t.orderIds));
  let food = 0,
    fees = 0;
  for (const o of orders)
    if (ids.has(o.id)) {
      food += o.subtotal;
      fees += o.fee;
    }
  const netFood = Math.round(food * config.foodRate);
  const payouts = config.payoutPaise * trips.length;
  const { foodRate, payoutPaise, exceptionPaise } = config;
  return {
    food,
    fees,
    netFood,
    payouts,
    foodRate,
    payoutPaise,
    exceptionPaise,
    contribution: netFood + fees - payouts - exceptionPaise,
  };
}
