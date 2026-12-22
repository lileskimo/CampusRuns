import {
  compatible,
  defaults,
  economics,
  planTrips,
  pricing,
} from "./operations";
import { confidence, profiles } from "./confidence";
import { randomUUID } from "node:crypto";
import type {
  Catalogue,
  Cart,
  Item,
  Mode,
  Order,
  Slot,
  State,
  Summary,
  Scenario,
  Quote,
  Draft,
} from "../shared/types";
import { campusDate } from "../shared/calendar";
import { demoBaskets } from "./demo-baskets";
import { fixtures } from "./catalogue";
export class Problem extends Error {}
export function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Problem(message);
}
const students = ["A", "B"].map((id) => ({ id, displayName: "Student " + id }));
const plusDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
const at = (date: string, hour: string) =>
  new Date(date + "T" + hour + ":00+05:30").toISOString();
const point = "Hostel-area pickup · proposed, subject to institute approval.";
const before = (iso: string, minutes: number) =>
  new Date(Date.parse(iso) - 60000 * minutes).toISOString();
function schedule(
  ids: string[],
  today: string,
  config: typeof defaults,
): Slot[] {
  const deliveryPricing = pricing(config.distanceKm);
  const pooledLead = 120,
    guaranteedLead = 90;
  // The overnight leg continues from 22:00 to 02:00, 06:00 and 10:00 IST.
  const hours = [2, 6, 10, 12, 14, 16, 18, 20, 22];
  return Array.from({ length: 15 }, (_, index) =>
    plusDays(today, index),
  ).flatMap((day) =>
    hours.map((hour): Slot => {
      const pickupAt = at(day, String(hour).padStart(2, "0") + ":00");
      return {
        id: day + "-" + hour,
        campusName: config.campusName,
        cluster: config.cluster,
        pickupPoint: point,
        pickupAt,
        startAt: before(pickupAt, pooledLead + 30),
        pooledCutoffAt: before(pickupAt, pooledLead),
        pooledMinimumPaise: deliveryPricing.threshold,
        pooledStatus: "Pooling",
        deliveryPricing: { ...deliveryPricing },
        scenario: "launch",
        exceptionPaise: config.exceptionPaise,
        kitchens: Object.fromEntries(
          ids.map((id, index) => [
            id,
            {
              corridor: config.cluster,
              positionKm: index * 0.3,
              prepMinutes: 20,
              qualityMinutes: 75,
            },
          ]),
        ),
        restaurantIds: [...ids],
        guaranteedCutoffAt: before(pickupAt, guaranteedLead),
        guaranteedCapacity: 2,
        guaranteedRestaurantIds: [...ids],
        carryingCapacity: config.bagsPerRider,
      };
    }),
  );
}
export class Run {
  generation = randomUUID();
  revision = 0;
  now: string;
  simulated = false;
  walkthrough: { first: string; second: string; replacement: string };
  slots: Slot[];
  orders: Order[] = [];
  private saved = new Map<string, { cart: Cart; version: number }>();
  private requests = new Map<string, { signature: string; order: Order }>();
  readonly config: typeof defaults;
  overrides = new Map<
    string,
    Partial<Pick<Item, "pricePaise" | "available">>
  >();
  constructor(
    public data: Catalogue = fixtures,
    private clock: () => number = Date.now,
    fridayWalkthrough = false,
    config: Partial<typeof defaults> = {},
  ) {
    this.config = { ...defaults, ...config };
    this.now = new Date(clock()).toISOString();
    let today = campusDate(this.now);
    const weekday = new Date(today).getUTCDay();
    const nextFriday = plusDays(today, (5 - weekday + 7) % 7 || 7);
    if (fridayWalkthrough) {
      today = "2026-12-25";
      this.now = at(today, "15:30");
      this.simulated = true;
    }
    this.slots = schedule(
      data.restaurants.map((r) => r.id),
      today,
      this.config,
    );
    for (const slot of this.slots) {
      if (slot.pooledCutoffAt <= this.now) this.freeze(slot);
    }
    const first = this.slots.find((slot) => slot.pooledCutoffAt > this.now)!;
    if (!fridayWalkthrough) first.guaranteedCapacity = 1;
    const secondDay = fridayWalkthrough ? plusDays(today, 7) : nextFriday;
    const second = this.slot(secondDay + "-18");
    const replacement = this.slot(plusDays(secondDay, 7) + "-18");
    if (fridayWalkthrough) {
      first.scenario = "busy";
      second.scenario = "quiet";
    }
    this.walkthrough = {
      first: first.id,
      second: second.id,
      replacement: replacement.id,
    };
    for (const r of data.restaurants) {
      const items = data.items.filter((i) => i.restaurantId === r.id);
      this.overrides.set(replacement.id + "/" + items[0].id, {
        pricePaise: items[0].pricePaise + 1000,
      });
      this.overrides.set(replacement.id + "/" + items[2].id, {
        available: false,
      });
    }
    const baskets = demoBaskets(
      first.restaurantIds
        .slice(0, 2)
        .map((id) => data.items.filter((item) => item.restaurantId === id)),
      first.pooledMinimumPaise,
    );
    for (const [i, slot] of [first, first, second].entries()) {
      const student = "seed" + i,
        restaurantId = slot.restaurantIds[i % 2];
      const q = this.quote(student, slot, {
        restaurantId,
        items: baskets[i % 2],
        slotId: slot.id,
      });
      if (!q.pooled.reason) this.add(student, q, "pooled", student);
    }
  }
  setScenario(slotId: string, scenario: Scenario) {
    check(
      typeof scenario === "string" && Object.hasOwn(profiles, scenario),
      "Unknown scenario.",
    );
    this.slot(slotId).scenario = scenario;
    this.revision++;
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
  // Keep the submitted total visible after cutoff, even for a failed run.
  // No delivery fees, unsubmitted carts or guaranteed bags enter the pool.
  private poolStats(pool: Order[]) {
    return {
      pooledSubtotalPaise: pool.reduce((sum, order) => sum + order.subtotal, 0),
      studentCount: new Set(pool.map((order) => order.studentId)).size,
    };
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
    if (!compatible(s, [r], m === "pooled" ? 120 : 90))
      return "No suitable rider or kitchen window.";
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
    // Keep missing restaurants reviewable in older drafts. The booking
    // check rejects them without breaking quotes for other pickups.
    const menu = s?.restaurantIds.includes(restaurantId)
      ? this.menu(s)
      : this.data.items;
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
    const original =
      draft === "cart" ? undefined : this.orders.find((o) => o.id === draft);
    const option = (mode: Mode) => {
      const fee = items.length ? s.deliveryPricing[mode] : 0;
      const recoveryIssue =
        original && mode === "guaranteed" && s.id !== original.slotId
          ? "Switch to guaranteed only for the original pickup."
          : original &&
              mode === "pooled" &&
              s.pickupAt <= this.slot(original.slotId).pickupAt
            ? "Choose a later pooled pickup."
            : "";
      const reason =
        recoveryIssue ||
        this.reason(student, s, restaurantId, mode) ||
        itemIssue();
      const quoteId = JSON.stringify([
        this.generation,
        student,
        draft,
        s.id,
        restaurantId,
        mode,
        s.deliveryPricing.distanceKm,
        s.pooledMinimumPaise,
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
  demoOrder(slotId: string, expectedSubtotal: number) {
    const s = this.slot(slotId);
    const { pooledSubtotalPaise, studentCount } = this.poolStats(
      this.batch(s, "pooled"),
    );
    check(
      pooledSubtotalPaise === expectedSubtotal,
      "Pool changed. Review the new amount.",
    );
    const gap = s.pooledMinimumPaise - pooledSubtotalPaise;
    check(gap > 0, "This pool is already confirmed.");
    const restaurantId = s.restaurantIds[studentCount % s.restaurantIds.length];
    const dish = this.menu(s).find(
      (x) => x.restaurantId === restaurantId && x.available,
    );
    check(dish, "No demo dish available.");
    // Keep the presenter walkthrough short using group orders of about ₹600.
    const quantity = Math.min(
      99,
      Math.ceil(Math.min(gap, 60_000) / dish.pricePaise),
    );
    const studentId = "demo-" + s.id + "-" + studentCount;
    const q = this.quote(studentId, s, {
      slotId,
      restaurantId,
      items: [{ id: dish.id, quantity }],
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
      chargedPaise: deliveryMode === "guaranteed" ? total : 0,
      status:
        deliveryMode === "guaranteed"
          ? "Confirmed"
          : "Waiting for slot confirmation",
    };
    this.orders.push(o);
    if (deliveryMode === "guaranteed") return o;
    const pool = this.batch(s, "pooled");
    if (this.poolStats(pool).pooledSubtotalPaise >= s.pooledMinimumPaise) {
      s.pooledStatus = "Confirmed";
      for (const p of pool) {
        p.status = "Confirmed";
        p.chargedPaise = p.total;
      }
    }
    return o;
  }
  private freeze(s: Slot) {
    const pool = this.batch(s, "pooled");
    if (s.pooledStatus !== "Confirmed") {
      s.pooledStatus = "Cancelled";
      for (const o of pool) o.status = "Cancelled";
    }
  }
  advance(target: string) {
    check(
      this.slots.some((s) =>
        [
          s.startAt,
          s.pooledCutoffAt,
          before(s.guaranteedCutoffAt, 15),
          s.guaranteedCutoffAt,
          s.pickupAt,
        ].includes(target),
      ) && target > this.now,
      "Choose a later demo event.",
    );
    this.simulated = true;
    this.moveTo(target);
  }
  // Called before every API read or mutation, including conditional polls.
  // Slot cutoffs and pickup times all fall on exact minute boundaries.
  syncTime() {
    if (this.simulated) return;
    const target = new Date(this.clock()).toISOString();
    if (target <= this.now) return;
    if (this.now.slice(0, 16) === target.slice(0, 16)) {
      this.now = target;
      return;
    }
    const previousDay = campusDate(this.now);
    this.moveTo(target);
    const today = campusDate(target);
    if (today === previousDay) return;

    // Roll forward without replacing bookings, carts, or receipt slots.
    const existing = new Map(this.slots.map((s) => [s.id, s]));
    const keep = new Set([
      ...this.orders.map((o) => o.slotId),
      ...Array.from(this.saved.values(), (d) => d.cart.slotId),
      ...Object.values(this.walkthrough),
    ]);
    const past = this.slots.filter(
      (s) => campusDate(s.pickupAt) < today && keep.has(s.id),
    );
    const upcoming = schedule(
      this.data.restaurants.map((r) => r.id),
      today,
      this.config,
    ).map((slot) => {
      const prior = existing.get(slot.id);
      if (prior) return prior;
      if (slot.pooledCutoffAt <= target) this.freeze(slot);
      return slot;
    });
    this.slots = [...past, ...upcoming];
  }
  private moveTo(target: string) {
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
    return planTrips(s, this.batch(s), this.now);
  }
  summary(student: string, s: Slot): Summary {
    const booking = Object.fromEntries(
      this.data.restaurants.map(({ id: r }) => [
        r,
        {
          pooled: this.reason(student, s, r, "pooled"),
          guaranteed: this.reason(student, s, r, "guaranteed"),
        },
      ]),
    );
    const pool = this.batch(s, "pooled");
    const stats = this.poolStats(pool);
    const trips = this.trips(s);
    return {
      ...s,
      booking,
      ...stats,
      confidence: confidence(
        s,
        this.now,
        pool,
        stats.pooledSubtotalPaise,
        s.scenario,
      ),
      economics: economics(this.batch(s), trips, {
        ...this.config,
        exceptionPaise: s.exceptionPaise,
      }),
      remaining: this.remaining(s),
      menu: this.menu(s),
      trips,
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
      simulated: this.simulated,
      walkthrough: this.walkthrough,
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
