import { randomUUID } from "node:crypto";
import type {
  Catalogue,
  Cart,
  Item,
  Mode,
  Order,
  Slot,
  State,
  Trip,
  Quote,
  Draft,
} from "../shared/types";
import { fixtures } from "./catalogue";
export class Problem extends Error {}
export function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Problem(message);
}
const students = ["A", "B"].map((id) => ({ id, displayName: "Student " + id }));
const at = (day: number, hour: string) =>
  new Date(
    "2027-01-" + String(day).padStart(2, "0") + "T" + hour + ":00+05:30",
  ).toISOString();
const point = "Hostel-area pickup · proposed, subject to institute approval.";
const before = (iso: string, minutes: number) =>
  new Date(Date.parse(iso) - 60000 * minutes).toISOString();
// Interpolate once per order, keeping the amounts in paise until the
// final half-up rounding to whole rupees.
function deliveryFee(
  subtotal: number,
  rule: Slot["deliveryPricing"],
  mode: Mode,
) {
  const { basePaise, capPaise } = rule[mode];
  if (subtotal <= rule.baseThroughPaise) return basePaise;
  if (subtotal >= rule.capAtPaise) return capPaise;
  const span = rule.capAtPaise - rule.baseThroughPaise;
  const extra = subtotal - rule.baseThroughPaise;
  const numerator = basePaise * span + (capPaise - basePaise) * extra;
  return Math.round(numerator / (span * 100)) * 100;
}

function schedule(
  ids: string[],
  pooledLead = 120,
  guaranteedLead = 90,
): Slot[] {
  // The overnight leg continues from 22:00 to 02:00, 06:00 and 10:00 IST.
  const hours = [2, 6, 10, 12, 14, 16, 18, 20, 22];
  return Array.from({ length: 15 }, (_, index) => 8 + index).flatMap((day) =>
    hours.map((hour): Slot => {
      const pickupAt = at(day, String(hour).padStart(2, "0") + ":00");
      return {
        id: day + "-" + hour,
        campusName: "IIT Jodhpur",
        pickupPoint: point,
        pickupAt,
        startAt: before(pickupAt, pooledLead + 30),
        pooledCutoffAt: before(pickupAt, pooledLead),
        pooledMinimumOrders: 4,
        pooledStatus: "Pooling",
        deliveryPricing: {
          baseThroughPaise: 10_000,
          capAtPaise: 200_000,
          pooled: { basePaise: 1_500, capPaise: 15_000 },
          guaranteed: { basePaise: 15_000, capPaise: 20_000 },
        },
        restaurantIds: [...ids],
        guaranteedCutoffAt: before(pickupAt, guaranteedLead),
        guaranteedCapacity: day === 8 && hour === 18 ? 1 : 2,
        guaranteedRestaurantIds: [...ids],
        carryingCapacity: 5,
      };
    }),
  );
}
export class Run {
  generation = randomUUID();
  revision = 0;
  now = at(8, "15:30");
  slots: Slot[];
  orders: Order[] = [];
  private saved = new Map<string, { cart: Cart; version: number }>();
  private requests = new Map<string, { signature: string; order: Order }>();
  private manifests = new Map<string, string[]>();
  overrides = new Map<
    string,
    Partial<Pick<Item, "pricePaise" | "available">>
  >();
  constructor(public data: Catalogue = fixtures) {
    this.slots = schedule(data.restaurants.map((r) => r.id));
    for (const slot of this.slots) {
      if (slot.pooledCutoffAt <= this.now) this.freeze(slot);
    }
    for (const r of data.restaurants) {
      const items = data.items.filter((i) => i.restaurantId === r.id);
      this.overrides.set("22-18/" + items[0].id, {
        pricePaise: items[0].pricePaise + 1000,
      });
      this.overrides.set("22-18/" + items[2].id, { available: false });
    }
    for (const [i, slot] of [
      this.slot("8-18"),
      this.slot("8-18"),
      this.slot("15-18"),
    ].entries()) {
      const student = "seed" + i,
        restaurantId = slot.restaurantIds[i % 2];
      const item = data.items.find((x) => x.restaurantId === restaurantId)!;
      const q = this.quote(student, slot, {
        restaurantId,
        items: [{ id: item.id, quantity: 1 }],
        slotId: slot.id,
      });
      this.add(student, q, "pooled", student);
    }
  }
  student(id: unknown): string {
    check(
      students.some((s) => s.id === id),
      "Choose a demo student.",
    );
    return id as string;
  }
  slot(id: string) {
    const s = this.slots.find((s) => s.id === id);
    check(s, "Unknown pickup slot.");
    return s;
  }
  menu(s: Slot) {
    return this.data.items
      .filter((x) => s.restaurantIds.includes(x.restaurantId))
      .map((x) => ({ ...x, ...this.overrides.get(s.id + "/" + x.id) }));
  }
  batch(s: Slot, mode?: Mode) {
    return this.orders.filter(
      (o) => o.slotId === s.id && (!mode || o.deliveryMode === mode),
    );
  }
  remaining(s: Slot) {
    return Math.max(
      0,
      s.guaranteedCapacity - this.batch(s, "guaranteed").length,
    );
  }
  reason(student: string, s: Slot, r: string, m: Mode) {
    if (
      this.batch(s).some(
        (o) => o.studentId === student && o.status !== "Cancelled",
      )
    )
      return "You already have an order for this pickup.";
    if (!s.restaurantIds.includes(r)) return "Restaurant unavailable.";
    if (m === "pooled")
      return this.now >= s.pooledCutoffAt ? "Pooled booking closed." : "";
    if (this.now >= s.guaranteedCutoffAt) return "Guaranteed booking closed.";
    if (!s.guaranteedRestaurantIds.includes(r))
      return "Restaurant unavailable for guaranteed delivery.";
    return this.remaining(s) ? "" : "Guaranteed capacity is full.";
  }
  // A recovery draft is reconstructed from immutable lines until the first edit.
  draft(student: string, id: string) {
    let original: Order | undefined;
    if (id !== "cart") {
      original = this.orders.find(
        (o) => o.id === id && o.studentId === student,
      );
      check(
        original?.status === "Cancelled" && !original.replacedBy,
        "This order cannot be replaced.",
      );
    }
    const initial: Cart = original
      ? {
          slotId: original.slotId,
          restaurantId: original.restaurantId,
          items: original.items.map(({ id, quantity }) => ({ id, quantity })),
        }
      : { slotId: "", restaurantId: "", items: [] };
    return this.saved.get(student + "/" + id) ?? { cart: initial, version: 0 };
  }
  edit(student: string, id: string, version: number, cart: Cart) {
    const old = this.draft(student, id);
    check(
      old.version === version,
      "Cart changed in another tab. Review it again.",
    );
    check(cart && Array.isArray(cart.items), "Invalid cart.");
    // An ordinary browsing cart has no pickup commitment. Validate against
    // the base menu until the user reviews a particular pickup.
    const slot =
      id === "cart" && cart.slotId === "" ? undefined : this.slot(cart.slotId);
    check(
      id === "cart" || old.cart.restaurantId === cart.restaurantId,
      "Keep the original restaurant for a replacement.",
    );
    const items = this.lines(cart, slot);
    const { restaurantId } = cart;
    this.saved.set(student + "/" + id, {
      version: version + 1,
      cart: {
        restaurantId,
        slotId: cart.slotId,
        items: items.map(({ id, quantity }) => ({ id, quantity })),
      },
    });
    this.revision++;
  }
  private lines(cart: Cart, s?: Slot) {
    const { restaurantId, items: lines } = cart;
    const menu = s ? this.menu(s) : this.data.items;
    check(
      menu.some((i) => i.restaurantId === restaurantId),
      "Unknown restaurant.",
    );
    check(
      Array.isArray(lines) &&
        lines.length <= menu.length &&
        new Set(lines.map((l) => l?.id)).size === lines.length,
      "Invalid or duplicate items.",
    );
    return lines.map((l) => {
      const item = menu.find(
        (x) => x.id === l?.id && x.restaurantId === restaurantId,
      );
      check(
        item &&
          Number.isInteger(l.quantity) &&
          l.quantity > 0 &&
          l.quantity <= 99,
        "Invalid item or quantity.",
      );
      return { ...item, quantity: l.quantity };
    });
  }
  quote(student: string, s: Slot, cart: Cart, draft = "cart"): Quote {
    const { restaurantId } = cart;
    const items = this.lines(cart, s);
    const subtotal = items.reduce(
      (sum, x) => sum + x.quantity * x.pricePaise,
      0,
    );
    function itemIssue() {
      return !items.length
        ? "Add a dish."
        : items.some((x) => !x.available)
          ? "Remove or replace unavailable items."
          : "";
    }
    const option = (mode: Mode) => {
      const fee = items.length
        ? deliveryFee(subtotal, s.deliveryPricing, mode)
        : 0;
      const reason = this.reason(student, s, restaurantId, mode) || itemIssue();
      const quoteId = JSON.stringify([
        this.generation,
        student,
        draft,
        s.id,
        restaurantId,
        mode,
        fee,
        items.map((x) => [x.id, x.quantity, x.pricePaise]),
      ]);
      return { fee, total: subtotal + fee, reason, quoteId };
    };
    return {
      slotId: s.id,
      restaurantId,
      items,
      subtotal,
      pooled: option("pooled"),
      guaranteed: option("guaranteed"),
    };
  }
  preview(student: string, id: string): Draft {
    const d = this.draft(student, id);
    return {
      ...d,
      quotes: d.cart.restaurantId
        ? this.slots.map((s) => this.quote(student, s, d.cart, id))
        : [],
    };
  }
  submit(
    student: string,
    b: {
      slotId: string;
      mode: Mode;
      draft: string;
      key: string;
      quoteId: string;
    },
  ) {
    const { slotId, mode, draft, key, quoteId } = b;
    check(
      typeof key === "string" &&
        key.length > 0 &&
        key.length <= 128 &&
        typeof quoteId === "string" &&
        typeof draft === "string" &&
        (mode === "pooled" || mode === "guaranteed"),
      "Invalid checkout request.",
    );
    const signature = JSON.stringify([student, slotId, mode, draft, quoteId]);
    const prior = this.requests.get(key);
    if (prior) {
      check(prior.signature === signature, "Request key already used.");
      return prior.order;
    }
    const d = this.draft(student, draft);
    const q = this.quote(student, this.slot(slotId), d.cart, draft);
    check(!q[mode].reason, q[mode].reason);
    check(
      q[mode].quoteId === quoteId,
      "Quote changed. Review the new prices and confirm again.",
    );
    // No awaits between the availability check and reservation. Each guaranteed order IS its reservation.
    const order = this.add(student, q, mode, key);
    if (draft !== "cart") {
      order.replacementForOrderId = draft;
      this.orders.find((o) => o.id === draft)!.replacedBy = order.id;
    }
    this.saved.set(student + "/" + draft, {
      version: d.version + 1,
      cart: { slotId: "", items: [], restaurantId: "" },
    });
    this.requests.set(key, { signature, order });
    this.revision++;
    return order;
  }
  // A presenter can submit individual synthetic bags to explore an unseeded run.
  demoOrder(slotId: string, expectedCount: number) {
    const s = this.slot(slotId);
    const count = this.batch(s, "pooled").length;
    check(count === expectedCount, "Pool changed. Review the new count.");
    check(count < s.pooledMinimumOrders, "This pool is already confirmed.");
    const restaurantId = s.restaurantIds[count % s.restaurantIds.length];
    const dish = this.menu(s).find(
      (x) => x.restaurantId === restaurantId && x.available,
    );
    check(dish, "No demo dish available.");
    const studentId = "demo-" + s.id + "-" + count;
    const q = this.quote(studentId, s, {
      slotId,
      restaurantId,
      items: [{ id: dish.id, quantity: 1 }],
    });
    check(!q.pooled.reason, q.pooled.reason);
    this.add(studentId, q, "pooled", studentId);
    this.revision++;
  }
  private add(studentId: string, q: Quote, deliveryMode: Mode, key: string) {
    const s = this.slot(q.slotId);
    const { slotId, restaurantId, items, subtotal } = q;
    const { fee, total } = q[deliveryMode];
    const o: Order = {
      id: "CR" + (1001 + this.orders.length),
      studentId,
      slotId,
      restaurantId,
      items,
      subtotal,
      deliveryMode,
      fee,
      total,
      key,
      createdAt: this.now,
      status:
        deliveryMode === "guaranteed"
          ? "Confirmed"
          : "Waiting for slot confirmation",
    };
    this.orders.push(o);
    const pool = this.batch(s, "pooled");
    if (deliveryMode === "pooled" && pool.length >= s.pooledMinimumOrders) {
      s.pooledStatus = "Confirmed";
      for (const p of pool) p.status = "Confirmed";
    }
    return o;
  }
  private freeze(s: Slot) {
    const pool = this.batch(s, "pooled");
    if (s.pooledStatus !== "Confirmed") {
      s.pooledStatus = "Cancelled";
      for (const o of pool) o.status = "Cancelled";
      this.manifests.set(s.id, []);
      return;
    }
    const spare = Math.max(0, s.carryingCapacity - pool.length);
    const extra = this.batch(s, "guaranteed")
      .filter((o) => pool.some((p) => p.restaurantId === o.restaurantId))
      .slice(0, spare);
    this.manifests.set(
      s.id,
      [...pool, ...extra].map((o) => o.id),
    );
  }
  advance(target: string) {
    check(
      this.slots.some((s) =>
        [
          s.startAt,
          s.pooledCutoffAt,
          s.guaranteedCutoffAt,
          s.pickupAt,
        ].includes(target),
      ) && target > this.now,
      "Choose a later demo event.",
    );
    for (const s of this.slots) {
      if (this.now < s.pooledCutoffAt && target >= s.pooledCutoffAt)
        this.freeze(s);
      if (this.now < s.pickupAt && target >= s.pickupAt) {
        if (s.pooledStatus === "Confirmed") s.pooledStatus = "Ready for pickup";
        for (const o of this.batch(s))
          if (o.status === "Confirmed") o.status = "Ready for pickup";
      }
    }
    this.now = target;
    this.revision++;
  }
  trips(s: Slot) {
    const orders = this.batch(s);
    const pooled =
      this.manifests.get(s.id) ??
      this.batch(s, "pooled")
        .filter((o) => o.status === "Confirmed")
        .map((o) => o.id);
    const trip = (type: Trip["type"], orderIds: string[]): Trip => ({
      id: type === "Pooled" ? "P-" + s.id : "G-" + orderIds[0],
      type,
      slotId: s.id,
      orderIds,
      stops: s.restaurantIds
        .map((restaurantId) => ({
          restaurantId,
          orderIds: orders
            .filter(
              (o) => o.restaurantId === restaurantId && orderIds.includes(o.id),
            )
            .map((o) => o.id),
        }))
        .filter((stop) => stop.orderIds.length),
      handoff: s.pickupPoint,
      status: this.now >= s.pickupAt ? "Ready for pickup" : "Planned",
    });
    return [
      ...(pooled.length ? [trip("Pooled", pooled)] : []),
      ...this.batch(s, "guaranteed")
        .filter((o) => !pooled.includes(o.id))
        .map((o) => trip("Dedicated", [o.id])),
    ];
  }
  summary(student: string, s: Slot) {
    const booking = Object.fromEntries(
      s.restaurantIds.map((r) => [
        r,
        {
          pooled: this.reason(student, s, r, "pooled"),
          guaranteed: this.reason(student, s, r, "guaranteed"),
        },
      ]),
    );
    return {
      ...s,
      booking,
      count: this.batch(s, "pooled").length,
      remaining: this.remaining(s),
      menu: this.menu(s),
      trips: this.trips(s),
      bags: this.batch(s).map(({ id, studentId, status, deliveryMode }) => ({
        id,
        studentId,
        status,
        deliveryMode,
      })),
    };
  }
  state(studentId: string): State {
    const orders = this.orders
      .filter((o) => o.studentId === studentId)
      .reverse();
    const drafts = [
      "cart",
      ...orders
        .filter((o) => o.status === "Cancelled" && !o.replacedBy)
        .map((o) => o.id),
    ];
    return {
      generation: this.generation,
      revision: this.revision,
      now: this.now,
      studentId,
      students,
      restaurants: this.data.restaurants,
      catalogue: this.data.items,
      slots: this.slots.map((s) => this.summary(studentId, s)),
      orders,
      drafts: Object.fromEntries(
        drafts.map((id) => [id, this.preview(studentId, id)]),
      ),
    };
  }
}
