import { expect, it } from "vitest";
import request from "supertest";
import { api } from "../server/api";
import { Run } from "../server/run";
import { campusDate } from "../shared/calendar";

function session(time: string) {
  let milliseconds = Date.parse(time);
  const clock = () => milliseconds;
  const client = request.agent(
    api(undefined, (walkthrough) => new Run(undefined, clock, walkthrough)),
  );
  return {
    client,
    set: (iso: string) => {
      milliseconds = Date.parse(iso);
    },
    state: async () =>
      (await client.get("/api/state?student=A").expect(200)).body,
  };
}

it("uses actual campus time by default, even on a UTC host", async () => {
  const start = Date.now();
  const { body } = await request(api()).get("/api/state?student=A").expect(200);
  expect(Date.parse(body.now)).toBeGreaterThanOrEqual(start);
  expect(Date.parse(body.now)).toBeLessThanOrEqual(Date.now());
  expect(body.slots[0].id).toBe(campusDate(body.now) + "-2");
  expect(body.simulated).toBe(false);
});

it("rolls through New Year in IST and preserves a pending order and its pickup", async () => {
  const { client, state, set } = session("2026-12-31T18:29:59.900Z");
  const initial = await state();
  expect(initial.slots[0].id).toBe("2026-12-31-2");
  expect(initial.walkthrough.first).toBe("2027-01-01-2");
  const slotId = initial.walkthrough.first;
  const { generation } = initial;
  const { body: edited } = await client
    .put("/api/cart?student=A")
    .send({
      generation,
      version: 0,
      draft: "cart",
      cart: { slotId, restaurantId: "r0", items: [{ id: "i0", quantity: 1 }] },
    })
    .expect(200);
  const quote = edited.drafts.cart.quotes.find(
    (q: { slotId: string }) => q.slotId === slotId,
  );
  const submit = {
    generation,
    slotId,
    draft: "cart",
    mode: "pooled",
    key: "midnight",
    quoteId: quote.pooled.quoteId,
  };
  await client.post("/api/orders?student=A").send(submit).expect(200);
  set("2026-12-31T18:30:00.000Z");
  const after = await state();
  expect(after.slots[0].id).toBe("2027-01-01-2");
  expect(after.slots.at(-1).id).toBe("2027-01-15-22");
  expect(after.orders[0].status).toBe("Cancelled");
  expect(after.drafts.CR1004.quotes[0].guaranteed.reason).toBe("");
  expect(after.generation).toBe(generation);
  set("2026-12-31T19:00:00.000Z");
  expect((await state()).drafts.CR1004.quotes[0].guaranteed.reason).toMatch(
    /closed/,
  );
});

it("revalidates wall time on submission and processes pickup across a long idle interval", async () => {
  const { client, state, set } = session("2028-02-29T15:59:59+05:30");
  const { generation, walkthrough } = await state();
  const slotId = walkthrough.first;
  expect(slotId).toBe("2028-02-29-18");
  const { body: edit } = await client
    .put("/api/cart?student=A")
    .send({
      generation,
      version: 0,
      draft: "cart",
      cart: { slotId, restaurantId: "r0", items: [{ id: "i0", quantity: 1 }] },
    })
    .expect(200);
  const quote = edit.drafts.cart.quotes.find(
    (q: { slotId: string }) => q.slotId === slotId,
  );
  set("2028-02-29T16:00:00+05:30");
  const submit = { generation, slotId, draft: "cart", key: "cutoff" };
  await client
    .post("/api/orders?student=A")
    .send({ ...submit, mode: "pooled", quoteId: quote.pooled.quoteId })
    .expect(409);
  await client
    .post("/api/orders?student=A")
    .send({ ...submit, mode: "guaranteed", quoteId: quote.guaranteed.quoteId })
    .expect(200);
  set("2028-04-01T11:00:00+05:30");
  const later = await state();
  expect(later.slots.at(-1).id).toBe("2028-04-15-22");
  expect(later.orders[0].status).toBe("Ready for pickup");
  expect(
    later.slots.find((s: { id: string }) => s.id === slotId).trips[0].status,
  ).toBe("Ready for pickup");
});

it("refreshes the clock across minutes, pauses for walkthroughs and resets to live time", async () => {
  const { client, state, set } = session("2026-12-25T16:01:59+05:30");
  const initial = await state();
  const { generation, revision } = initial;
  expect(initial.walkthrough.first).toBe("2026-12-25-20");
  set("2026-12-25T16:02:00+05:30");
  await client
    .get("/api/state?student=A")
    .set("X-Campus-Version", [generation, "A", revision].join("/"))
    .expect(200);
  const { body: rehearsal } = await client
    .post("/api/reset?student=A")
    .send({ generation, walkthrough: true })
    .expect(200);
  expect(rehearsal.walkthrough).toEqual({
    first: "2027-01-01-18",
    second: "2027-01-08-18",
    replacement: "2027-01-15-18",
  });
  expect(rehearsal.simulated).toBe(true);
  set("2027-01-07T11:30:00+05:30");
  expect((await state()).now).toBe("2027-01-01T10:00:00.000Z");
  const { body: fresh } = await client
    .post("/api/reset?student=B")
    .send({ generation: rehearsal.generation })
    .expect(200);
  expect(fresh.now).toBe("2027-01-07T06:00:00.000Z");
  expect(fresh.simulated).toBe(false);
  expect(fresh.studentId).toBe("A");
});
