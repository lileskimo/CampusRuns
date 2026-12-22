import { pricing } from "../server/operations";
import { recordingClock } from "./recording-time";
import { describe, it, expect } from "vitest";
import { Run } from "../server/run";
import type { Mode } from "../shared/types";
import { api } from "../server/api";
import request from "supertest";

function cart(run: Run, student: string, slotId: string, item: string) {
  run.edit(student, "cart", run.draft(student, "cart").version, {
    slotId,
    restaurantId: run.data.items.find((i) => i.id === item)!.restaurantId,
    items: [{ id: item, quantity: 1 }],
  });
}
function body(
  run: Run,
  student: string,
  slotId: string,
  mode: Mode = "pooled",
  draft = "cart",
) {
  const q = run
    .preview(student, draft)
    .quotes.find((x) => x.slotId === slotId)!;
  return {
    slotId,
    mode,
    draft,
    key: crypto.randomUUID(),
    quoteId: q[mode].quoteId,
  };
}
function book(
  run: Run,
  student: string,
  slotId: string,
  item: string,
  mode: Mode = "pooled",
) {
  cart(run, student, slotId, item);
  return run.submit(student, body(run, student, slotId, mode));
}
function failed() {
  const r = new Run(undefined, recordingClock),
    s = r.slot("2027-01-15-18");
  r.advance(s.startAt);
  const p = book(r, "A", "2027-01-15-18", "i0"),
    g = book(r, "B", "2027-01-15-18", "i1", "guaranteed");
  r.advance(s.pooledCutoffAt);
  return { r, s, p, g };
}
describe("Campus Runs", () => {
  it.each([
    [0, 10, 50],
    [10, 10, 50],
    [15, 10, 100],
    [20, 15, 150],
    [25, 20, 200],
    [30, 25, 250],
    [35, 30, 300],
    [40, 35, 350],
    [25.5, 20.5, 205],
  ])("uses the one-way route at %i km", (distanceKm, pooled, guaranteed) => {
    const r = new Run(undefined, recordingClock, false, { distanceKm });
    const s = r.slot("2027-01-09-18");
    expect(s.pooledMinimumPaise).toBe(guaranteed * 1000);
    for (const pricePaise of [3900, 8900, 18000, 25000, 100000, 750000]) {
      r.overrides.set(s.id + "/i0", { pricePaise });
      const q = r.quote("A", s, {
        slotId: s.id,
        restaurantId: "r0",
        items: [{ id: "i0", quantity: 1 }],
      });
      expect(q.pooled).toMatchObject({
        fee: pooled * 100,
        total: pricePaise + pooled * 100,
        reason: "",
      });
      expect(q.guaranteed).toMatchObject({
        fee: guaranteed * 100,
        total: pricePaise + guaranteed * 100,
        reason: "",
      });
    }
  });
  it.each(["pooled", "guaranteed"] as const)(
    "rechecks the %s route and locks the booked fee",
    (mode) => {
      const r = new Run(undefined, recordingClock);
      const s = r.slot("2027-01-08-18");
      r.overrides.set("2027-01-08-18/i0", { pricePaise: 10400 });
      r.edit("A", "cart", r.draft("A", "cart").version, {
        slotId: s.id,
        restaurantId: "r0",
        items: [{ id: "i0", quantity: 2 }],
      });
      const req = body(r, "A", s.id, mode);
      s.deliveryPricing = pricing(35);
      expect(() => r.submit("A", req)).toThrow(/Quote changed/);
      s.deliveryPricing = pricing(25);
      const fee = mode === "pooled" ? 2000 : 20000;
      const receipt = r.submit("A", req);
      expect(receipt).toMatchObject({
        subtotal: 20800,
        fee,
        total: 20800 + fee,
      });
      s.deliveryPricing = pricing(35);
      expect(r.submit("A", req)).toMatchObject({ fee, total: 20800 + fee });
    },
  );
  it("counts submitted orders once, updates receipts, freezes a single two-stop route, and handles a jump", () => {
    const r = new Run(undefined, recordingClock),
      s = r.slot("2027-01-08-18");
    cart(r, "A", "2027-01-08-18", "i0");
    const b = body(r, "A", "2027-01-08-18");
    expect(r.summary("A", s)).toMatchObject({
      studentCount: 2,
      pooledSubtotalPaise: 164_200,
    });
    const a = r.submit("A", b);
    expect(r.submit("A", b)).toBe(a);
    expect(r.summary("A", s)).toMatchObject({
      studentCount: 3,
      pooledSubtotalPaise: 183_100,
    });
    expect(a.status).toBe("Waiting for slot confirmation");
    const other = book(r, "B", "2027-01-08-18", "i1");
    expect(a.id).not.toBe(other.id);
    expect(a.status).toBe("Confirmed");
    expect(r.summary("A", s)).toMatchObject({
      studentCount: 4,
      pooledSubtotalPaise: 200_000,
    });
    expect(r.state("A").orders).toEqual([a]);
    expect(r.state("B").orders).toEqual([other]);
    expect(() => book(r, "A", "2027-01-08-18", "i0", "guaranteed")).toThrow(
      /already/,
    );
    r.advance(s.pooledCutoffAt);
    expect(r.trips(s)).toHaveLength(1);
    expect(r.trips(s)[0].stops.map((x) => x.orderIds.length)).toEqual([2, 2]);
    r.advance(r.slot("2027-01-22-18").pickupAt);
    expect([a, other].every((o) => o.status === "Ready for pickup")).toBe(true);
    expect(r.slot("2027-01-15-18").pooledStatus).toBe("Cancelled");
    expect(() => r.advance(s.pickupAt)).toThrow();
  });
  it("keeps the guarantee after failure and previews both options without charging", () => {
    const { r, s, p, g } = failed();
    expect([g.fee, g.status, r.summary("B", s).studentCount, p.status]).toEqual(
      [20000, "Confirmed", 2, "Cancelled"],
    );
    expect(r.trips(s)[0].orderIds).toEqual([g.id]);
    expect(r.remaining(s)).toBe(1);
    const q = r.preview("A", p.id).quotes;
    expect(q.find((x) => x.slotId === "2027-01-15-18")!.guaranteed.total).toBe(
      38900,
    );
    expect(q.find((x) => x.slotId === "2027-01-22-18")!.pooled.total).toBe(
      21900,
    );
    expect(r.remaining(s)).toBe(1);
    expect(() => r.preview("B", p.id)).toThrow();
    const b = body(r, "A", "2027-01-22-18", "pooled", p.id);
    const alt = body(r, "A", "2027-01-15-18", "guaranteed", p.id);
    const rep = r.submit("A", b);
    expect(rep.replacementForOrderId).toBe(p.id);
    expect(r.summary("A", s)).toMatchObject({
      studentCount: 2,
      pooledSubtotalPaise: 100_500,
    });
    expect(r.summary("A", r.slot(rep.slotId))).toMatchObject({
      studentCount: 1,
      pooledSubtotalPaise: 19_900,
    });
    expect(p).toMatchObject({ fee: 2000, total: 20900, chargedPaise: 0 });
    expect(rep).toMatchObject({ fee: 2000, total: 21900 });
    expect(r.submit("A", b)).toBe(rep);
    expect(() => r.submit("A", alt)).toThrow();
    expect([p.replacedBy, p.status, p.items[0].pricePaise]).toEqual([
      rep.id,
      "Cancelled",
      18900,
    ]);
    r.advance(s.pickupAt);
    expect(g.status).toBe("Ready for pickup");
    expect(r.trips(s)).toHaveLength(1);
  });
  it("allows a guaranteed replacement at 4 pm, and books exactly once", () => {
    const { r, s, p } = failed();
    const req = body(r, "A", s.id, "guaranteed", p.id);
    const o = r.submit("A", req);
    expect(r.submit("A", req)).toBe(o);
    expect(r.remaining(s)).toBe(0);
    expect(r.trips(s)).toHaveLength(1);
    expect(r.trips(s)[0].type).toBe("Guaranteed");
    expect(o.chargedPaise).toBe(38900);
    expect(o.status).toBe("Confirmed");
  });
  it("closes exactly at both cutoffs and keeps the cart", () => {
    const r = new Run(undefined, recordingClock),
      s = r.slot("2027-01-08-18");
    cart(r, "A", "2027-01-08-18", "i2");
    const p = body(r, "A", "2027-01-08-18"),
      g = body(r, "A", "2027-01-08-18", "guaranteed");
    r.advance(s.pooledCutoffAt);
    expect(() => r.submit("A", p)).toThrow(/closed/);
    expect(
      r
        .preview("A", "cart")
        .quotes.find((x: { slotId: string }) => x.slotId === "2027-01-08-18")!
        .guaranteed.reason,
    ).toBe("");
    r.advance(s.guaranteedCutoffAt);
    expect(() => r.submit("A", g)).toThrow(/closed/);
    expect(
      r.preview("A", "cart").quotes.find((x) => x.slotId === "2027-01-15-18")!
        .guaranteed.reason,
    ).toBe("");
    const f = failed();
    f.r.advance(f.s.guaranteedCutoffAt);
    expect(
      f.r
        .preview("A", f.p.id)
        .quotes.filter((x) => !x.guaranteed.reason)
        .map((x) => x.slotId)[0],
    ).toBeUndefined();
  });
  it("rejects stale totals, unavailable items and invalid requests", () => {
    const { r, s, p } = failed();
    const b = body(r, "A", "2027-01-22-18", "pooled", p.id);
    r.overrides.set("2027-01-22-18/i0", { pricePaise: 25000 });
    expect(() => r.submit("A", b)).toThrow(/Quote/);
    r.overrides.set("2027-01-22-18/i0", { available: false });
    expect(() =>
      r.submit("A", body(r, "A", "2027-01-22-18", "pooled", p.id)),
    ).toThrow(/unavailable/);
    s.guaranteedRestaurantIds = [];
    expect(
      r.preview("A", p.id).quotes.find((x) => x.slotId === "2027-01-15-18")!
        .guaranteed.reason,
    ).toMatch(/Restaurant/);
    s.guaranteedCapacity = 0;
    s.guaranteedRestaurantIds = ["r0"];
    expect(
      r.preview("A", p.id).quotes.find((x) => x.slotId === "2027-01-15-18")!
        .guaranteed.reason,
    ).toMatch(/capacity/);
    for (const item of [
      { id: "i0", quantity: -1 },
      { id: "wrong", quantity: 1 },
      { id: "i1", quantity: 2 },
      { id: "i0", quantity: 1.5 },
    ])
      expect(() =>
        r.edit("A", "cart", 1, {
          slotId: "2027-01-22-18",
          restaurantId: "r0",
          items: [item],
        }),
      ).toThrow();
    expect(() => r.submit("A", { ...b, mode: "other" as Mode })).toThrow();
    expect(() => r.slot("none")).toThrow();
    expect(() => r.student("seed0")).toThrow();
  });
  it.each([true, false])("co-loads only with room, spare=%s", (spare) => {
    const r = new Run(undefined, recordingClock),
      s = r.slot("2027-01-08-18");
    s.pooledMinimumPaise = 180_000;
    s.carryingCapacity = spare ? 4 : 3;
    book(r, "A", "2027-01-08-18", "i0");
    const g = book(r, "B", "2027-01-08-18", "i1", "guaranteed");
    r.advance(s.pooledCutoffAt);
    expect(r.trips(s)).toHaveLength(spare ? 1 : 2);
    expect(
      r
        .trips(s)
        .flatMap((x) => x.orderIds)
        .filter((x) => x === g.id),
    ).toHaveLength(1);
    expect([g.fee, g.status, r.summary("B", s).studentCount]).toEqual([
      20000,
      "Confirmed",
      3,
    ]);
  });
  it("allows compatible later guarantees and accepts further pooled orders before cutoff", () => {
    const r = new Run(undefined, recordingClock),
      s = r.slot("2027-01-15-18");
    s.pooledMinimumPaise = 100_000;
    book(r, "A", "2027-01-15-18", "i0");
    r.advance(s.pooledCutoffAt);
    const g = book(r, "B", "2027-01-15-18", "i0", "guaranteed");
    expect(r.trips(s)[0].orderIds).toContain(g.id);
    expect(r.trips(s)[0].type).toBe("Mixed");
    const t = r.slot("2027-01-22-18");
    t.pooledMinimumPaise = 16_900;
    book(r, "A", "2027-01-22-18", "i1");
    expect(book(r, "B", "2027-01-22-18", "i0").status).toBe("Confirmed");
  });
  it("arbitrates concurrent HTTP requests, isolates reviewers and invalidates stale requests after reset", async () => {
    const app = api(undefined, () => new Run(undefined, recordingClock)),
      client = request.agent(app);
    const { body: initial } = await client.get("/api/state?student=A");
    const generation = initial.generation;
    const payloads = await Promise.all(
      ["A", "B"].map(async (student) => {
        const { body: state } = await client
          .put("/api/cart?student=" + student)
          .send({
            generation,
            draft: "cart",
            version: 0,
            cart: {
              slotId: "2027-01-08-18",
              restaurantId: "r0",
              items: [{ id: "i0", quantity: 1 }],
            },
          })
          .expect(200);
        return {
          generation,
          draft: "cart",
          mode: "guaranteed",
          key: student,
          slotId: "2027-01-08-18",
          quoteId: state.drafts.cart.quotes.find(
            (x: { slotId: string }) => x.slotId === "2027-01-08-18",
          )!.guaranteed.quoteId,
        };
      }),
    );
    const responses = await Promise.all(
      payloads.map((p) => client.post("/api/orders?student=" + p.key).send(p)),
    );
    expect(responses.map((x) => x.status).sort()).toEqual([200, 409]);
    expect(
      (await request(app).get("/api/slots/2027-01-08-18?student=A")).body
        .remaining,
    ).toBe(1);
    const { body: fresh } = await client
      .post("/api/reset?student=B")
      .send({ generation });
    expect(fresh.studentId).toBe("A");
    expect(fresh.slots).toEqual(initial.slots);
    expect(fresh.drafts.cart.cart.items).toEqual([]);
    await client.post("/api/orders?student=A").send(payloads[0]).expect(409);
  });
});
it("offers nine IST pickups every day with independent cross-midnight cutoffs", () => {
  const run = new Run(undefined, recordingClock);
  expect(run.slots).toHaveLength(135);
  expect(new Set(run.slots.map((s) => s.id)).size).toBe(135);
  for (let d = 8; d <= 22; d++) {
    const today = run.slots.filter((s) =>
      s.id.startsWith("2027-01-" + String(d).padStart(2, "0") + "-"),
    );
    expect(
      today.map((s) =>
        new Date(s.pickupAt).toLocaleTimeString("en-GB", {
          timeZone: "Asia/Kolkata",
          hour: "2-digit",
          minute: "2-digit",
        }),
      ),
    ).toEqual([
      "02:00",
      "06:00",
      "10:00",
      "12:00",
      "14:00",
      "16:00",
      "18:00",
      "20:00",
      "22:00",
    ]);
  }
  const late = book(run, "A", "2027-01-08-22", "i0", "guaranteed");
  const early = book(run, "A", "2027-01-09-2", "i1", "pooled");
  const next = book(run, "A", "2027-01-09-6", "i0", "guaranteed");
  expect(run.slot("2027-01-09-2").pooledCutoffAt).toBe(
    "2027-01-08T18:30:00.000Z",
  );
  run.advance(run.slot("2027-01-09-2").pooledCutoffAt);
  expect([late.status, early.status, next.status]).toEqual([
    "Ready for pickup",
    "Cancelled",
    "Confirmed",
  ]);
  const replace = run.submit(
    "A",
    body(run, "A", "2027-01-09-2", "guaranteed", early.id),
  );
  run.advance(run.slot("2027-01-09-2").pickupAt);
  expect(replace.status).toBe("Ready for pickup");
  expect(next.status).toBe("Confirmed");
});

it("omits unchanged polls only for the same generation, student and revision", async () => {
  const agent = request.agent(
    api(undefined, () => new Run(undefined, recordingClock)),
  );
  const state = (await agent.get("/api/state?student=A").expect(200)).body;
  const tag = [state.generation, "A", state.revision].join("/");
  await agent
    .get("/api/state?student=A")
    .set("X-Campus-Version", tag)
    .expect(204);
  await agent
    .get("/api/state?student=B")
    .set("X-Campus-Version", tag)
    .expect(200);
  await agent
    .get("/api/state?student=A")
    .set("X-Campus-Version", tag + "1")
    .set("Accept-Encoding", "gzip")
    .expect("Content-Encoding", "gzip")
    .expect(200);
  await agent
    .post("/api/reset?student=A")
    .send({ generation: state.generation })
    .expect(200);
  await agent
    .get("/api/state?student=A")
    .set("X-Campus-Version", tag)
    .expect(200);
});

it("confirms on one ₹2,000 food order, accepts excess value and counts each student once", () => {
  const r = new Run(undefined, recordingClock);
  const s = r.slot("2027-01-09-18");
  r.overrides.set(s.id + "/i0", { pricePaise: 20_000 });
  r.edit("A", "cart", 0, {
    slotId: s.id,
    restaurantId: "r0",
    items: [{ id: "i0", quantity: 10 }],
  });
  const req = body(r, "A", s.id);
  expect(r.summary("A", s)).toMatchObject({
    studentCount: 0,
    pooledSubtotalPaise: 0,
  });
  const order = r.submit("A", req);
  expect(order.status).toBe("Confirmed");
  expect(r.submit("A", req)).toBe(order);
  expect(r.summary("A", s)).toMatchObject({
    studentCount: 1,
    pooledSubtotalPaise: 200_000,
    pooledStatus: "Confirmed",
  });
  book(r, "B", s.id, "i1");
  expect(r.summary("A", s)).toMatchObject({
    studentCount: 2,
    pooledSubtotalPaise: 216_900,
  });
});

it("four students, delivery fees and rounding cannot tip a pool one paise short", () => {
  const r = new Run(undefined, recordingClock);
  const s = r.slot(r.walkthrough.first);
  const a = book(r, "A", s.id, "i0");
  r.overrides.set(s.id + "/i1", { pricePaise: 16_899 });
  const b = book(r, "B", s.id, "i1");
  expect(r.summary("A", s)).toMatchObject({
    studentCount: 4,
    pooledSubtotalPaise: 199_999,
    pooledStatus: "Pooling",
  });
  r.advance(s.pooledCutoffAt);
  expect([a.status, b.status]).toEqual(["Cancelled", "Cancelled"]);
  expect(r.summary("A", s)).toMatchObject({
    studentCount: 4,
    pooledSubtotalPaise: 199_999,
    pooledStatus: "Cancelled",
  });
});

it("a guaranteed order does not close the monetary gap or add a pooled student", () => {
  const r = new Run(undefined, recordingClock);
  const s = r.slot("2027-01-09-18");
  r.overrides.set(s.id + "/i0", { pricePaise: 190_000 });
  const a = book(r, "A", s.id, "i0");
  const b = book(r, "B", s.id, "i1", "guaranteed");
  expect(r.summary("A", s)).toMatchObject({
    studentCount: 1,
    pooledSubtotalPaise: 190_000,
    pooledStatus: "Pooling",
  });
  r.advance(s.pooledCutoffAt);
  expect([a.status, b.status]).toEqual(["Cancelled", "Confirmed"]);
  expect(r.trips(s)[0].orderIds).toEqual([b.id]);
});

it("keeps confidence optional and independent of actual confirmations", () => {
  const r = new Run(undefined, recordingClock);
  const s = r.slot(r.walkthrough.first);
  expect(r.summary("A", s).confidence).toBeNull();
  for (const [scenario, likelihood] of [
    ["busy", "High"],
    ["typical", "Medium"],
    ["quiet", "Low"],
  ] as const) {
    r.setScenario(s.id, scenario);
    expect(r.summary("A", s).confidence).toBe(likelihood);
    expect(s.pooledStatus).toBe("Pooling");
  }
  r.setScenario(s.id, "busy");
  r.advance(s.pooledCutoffAt);
  expect(s.pooledStatus).toBe("Cancelled");
  expect(r.summary("A", s).confidence).toBeNull();
  expect(r.batch(s).every((o) => o.chargedPaise === 0)).toBe(true);
});

it.each([
  [10, "pooled", 10, 1, 400],
  [1, "guaranteed", 10, 1, 50],
  [2, "guaranteed", 10, 1, 300],
  [10, "pooled", 4, 3, 0],
  [2, "guaranteed", 1, 2, 100],
] as const)(
  "accounts for %i %s orders at capacity %i",
  (n, mode, capacity, trips, contribution) => {
    const r = new Run(undefined, recordingClock, false, {
      bagsPerRider: capacity,
    });
    const s = r.slot("2027-01-09-18");
    r.overrides.set(s.id + "/i0", {
      pricePaise: mode === "pooled" ? 20000 : 25000,
    });
    for (let i = 0; i < n; i++) book(r, "student" + i, s.id, "i0", mode);
    r.advance(s.pooledCutoffAt);
    const result = r.summary("A", s);
    expect(result.trips).toHaveLength(trips);
    expect(result.economics).toMatchObject({
      payouts: trips * 20000,
      contribution: contribution * 100,
    });
    s.exceptionPaise = 1234;
    expect(r.summary("A", s).economics.contribution).toBe(
      contribution * 100 - 1234,
    );
  },
);

it.each([
  [{}, 1],
  [{ positionKm: 8 }, 2],
  [{ corridor: "separate" }, 2],
  [{ qualityMinutes: 42 }, 2],
  [{ prepMinutes: 48 }, 2],
] as const)(
  "checks kitchen and route constraints for mixed trips %o",
  (change, count) => {
    const r = new Run(undefined, recordingClock);
    const s = r.slot("2027-01-09-18");
    Object.assign(s.kitchens.r1, change);
    r.overrides.set(s.id + "/i0", { pricePaise: 200000 });
    const p = book(r, "A", s.id, "i0");
    const g = book(r, "B", s.id, "i1", "guaranteed");
    r.advance(s.pooledCutoffAt);
    const summary = r.summary("A", s);
    expect(summary.trips).toHaveLength(count);
    expect(summary.economics).toMatchObject({
      payouts: count * 20000,
      fees: 22000,
    });
    expect([p.chargedPaise, g.chargedPaise]).toEqual([202000, 36900]);
  },
);

it("rechecks recovery up to the last millisecond and leaves later pools open", () => {
  let clock = recordingClock();
  const run = new Run(undefined, () => clock);
  const slot = run.slot(run.walkthrough.second);
  const o = book(run, "A", slot.id, "i0");
  clock = Date.parse(slot.pooledCutoffAt);
  run.syncTime();
  const req = body(run, "A", slot.id, "guaranteed", o.id);
  const eligible = () =>
    run.preview("A", o.id).quotes.filter((q) => !q.guaranteed.reason);
  expect(eligible().map((q) => q.slotId)).toEqual([slot.id]);
  slot.guaranteedCapacity = 0;
  expect(() => run.submit("A", req)).toThrow(/capacity/);
  slot.guaranteedCapacity = 1;
  clock += 30 * 60000 - 1;
  run.syncTime();
  expect(eligible()).toHaveLength(1);
  clock++;
  run.syncTime();
  expect(() => run.submit("A", req)).toThrow(/closed/);
  expect(eligible()).toHaveLength(0);
  expect(o.replacedBy).toBeUndefined();
  expect(o.chargedPaise).toBe(0);
  const next = run.walkthrough.replacement;
  const replacement = run.submit("A", body(run, "A", next, "pooled", o.id));
  expect(replacement.replacementForOrderId).toBe(o.id);
  expect(replacement.chargedPaise).toBe(0);
});
