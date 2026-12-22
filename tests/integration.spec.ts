import { expect, test, type Page } from "@playwright/test";
import type { Draft, Item, Order, State, Summary, Trip } from "../shared/types";

// page.request shares the real browser cookie. Read the API independently
// of React's /state cache, including after navigation and page reloads.
async function read<T>(page: Page, path: string, student = "A"): Promise<T> {
  const result = await page.request.get("/api/" + path + "?student=" + student);
  expect(result.ok(), path).toBeTruthy();
  return result.json();
}
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const pickup = (p: Page) => p.locator(".slots [aria-pressed=true]");
const guarantee = (p: Page) =>
  p.getByRole("radio", { name: /Guaranteed delivery/ });
const checkout = (p: Page) => p.getByRole("link", { name: /Checkout/ });

test("the menu, cart, submitted quote, receipt and trip agree for a multi-item order", async ({
  page: p,
}) => {
  await p.goto("/");
  await button(p, "Add Margherita").click();
  await button(p, "Add one Margherita").click();
  await expect(p.locator(".qty")).toHaveText("2");
  await button(p, "Add Farmhouse").click();
  await expect(p.locator(".qty")).toHaveCount(2);
  await checkout(p).click();
  await p.getByLabel("Pickup day").selectOption("2027-01-22");
  await expect(pickup(p)).toContainText("6:00 pm");
  await guarantee(p).check();

  const menu = await read<Item[]>(p, "slots/2027-01-22-18/menu");
  const draft = await read<Draft>(p, "quotes/cart");
  const quote = draft.quotes.find((q) => q.slotId === "2027-01-22-18")!;
  expect(quote.items.map((i) => [i.name, i.quantity, i.pricePaise])).toEqual([
    ["Margherita", 2, 19900],
    ["Farmhouse", 1, 24900],
  ]);
  expect(
    quote.items.every((i) =>
      menu.some((m) => m.id === i.id && m.pricePaise === i.pricePaise),
    ),
  ).toBe(true);
  expect(quote.subtotal).toBe(64700);
  expect(quote.pooled).toMatchObject({ fee: 2000, total: 66700 });
  await expect(p.locator(".fee-saving")).toHaveText("Save ₹180 vs guaranteed");
  expect(quote.guaranteed).toMatchObject({
    fee: 20000,
    total: 84700,
    reason: "",
  });
  await expect(p.getByText("₹647", { exact: true })).toBeVisible();
  await expect(p.locator(".chosen")).toContainText("₹200 delivery fee");
  await expect(p.locator(".chosen")).toContainText("₹847 total");
  expect(await read<Order[]>(p, "orders")).toEqual([]);
  const prior = await read<Summary>(p, "slots/2027-01-22-18");
  const [posted] = await Promise.all([
    p.waitForResponse(
      (r) =>
        r.url().endsWith("/api/orders?student=A") &&
        r.request().method() === "POST",
    ),
    button(p, "Place order · ₹847").click(),
  ]);
  expect(posted.status()).toBe(200);
  expect(posted.request().postDataJSON()).toMatchObject({
    slotId: "2027-01-22-18",
    mode: "guaranteed",
    quoteId: quote.guaranteed.quoteId,
  });
  const { orderId } = await posted.json();
  await expect(p.locator("h1")).toHaveText("Order " + orderId);
  await p.reload();
  await expect(p.locator("h1")).toHaveText("Order " + orderId);
  await expect(p.getByText("₹847", { exact: true })).toBeVisible();
  const [order] = await read<Order[]>(p, "orders");
  expect(order).toMatchObject({
    id: orderId,
    slotId: "2027-01-22-18",
    studentId: "A",
    items: quote.items,
    subtotal: quote.subtotal,
    fee: 20000,
    total: 84700,
    status: "Confirmed",
  });
  expect(await read<Order[]>(p, "orders", "B")).toEqual([]);
  expect((await read<Draft>(p, "quotes/cart")).cart.items).toEqual([]);
  const slot = await read<Summary>(p, "slots/2027-01-22-18");
  expect(slot.studentCount).toBe(prior.studentCount);
  expect(slot.pooledSubtotalPaise).toBe(prior.pooledSubtotalPaise);
  expect(slot.remaining).toBe(prior.remaining - 1);
  const trips = await read<Trip[]>(p, "slots/2027-01-22-18/trips");
  expect(trips).toMatchObject([
    { type: "Dedicated", orderIds: [orderId], status: "Planned" },
  ]);
  await p.getByRole("link", { name: "Run fulfilment" }).click();
  await expect(p.locator(".bag")).toHaveText(orderId + " · Guaranteed");
  await p.getByRole("button", { name: "Pickup time" }).click();
  await expect(p.locator(".badge.green")).toHaveText("Ready for pickup");
  expect((await read<Order[]>(p, "orders"))[0].status).toBe("Ready for pickup");
  expect((await read<Trip[]>(p, "slots/2027-01-22-18/trips"))[0].status).toBe(
    "Ready for pickup",
  );
});

test("a student's chosen time and mode survive leaving checkout and switching students", async ({
  page: p,
}) => {
  await p.goto("/");
  await button(p, "Add Veg Biryani").click();
  await checkout(p).click();
  await p.getByLabel("Pickup day").selectOption("2027-01-11");
  await p.locator(".slots").getByRole("button", { name: "2:00 am" }).click();
  await guarantee(p).check();
  await expect(button(p, "Place order · ₹369")).toBeVisible();
  const change = async (id: string) => {
    await p.getByRole("button", { name: /Switch student/ }).click();
    await p
      .getByRole("dialog")
      .getByText("Student " + id)
      .click();
    await expect(p.locator(".discovery")).toBeVisible();
  };
  await change("B");
  await expect(checkout(p)).toHaveCount(0);
  await button(p, "Add Margherita").click();
  await checkout(p).click();
  await expect(button(p, "Place order · ₹209")).toBeVisible();
  await change("A");
  await p.reload();
  await checkout(p).click();
  await expect(p.getByLabel("Pickup day")).toHaveValue("2027-01-11");
  await expect(pickup(p)).toContainText("2:00 am");
  await expect(guarantee(p)).toBeChecked();
  await expect(button(p, "Place order · ₹369")).toBeVisible();
  expect((await read<Summary>(p, "slots/2027-01-11-2")).remaining).toBe(2);
  expect(await read<Order[]>(p, "orders")).toEqual([]);
});

test("the UI recovers when a real server cutoff lands between click and submission", async ({
  page: p,
}) => {
  await p.goto("/");
  await button(p, "Add Margherita").click();
  await checkout(p).click();
  await guarantee(p).check();
  const { generation } = await read<State>(p, "state");
  const before = await read<Summary>(p, "slots/2027-01-08-18");
  // Advance the actual server, then deliver the original UI request unchanged.
  await p.route(
    "**/api/orders?*",
    async (route) => {
      const jump = await p.request.post("/api/clock?student=B", {
        data: { generation, target: before.guaranteedCutoffAt },
      });
      expect(jump.status()).toBe(200);
      await route.continue();
    },
    { times: 1 },
  );
  const [result] = await Promise.all([
    p.waitForResponse((r) => r.url().includes("/api/orders?")),
    button(p, "Place order · ₹389").click(),
  ]);
  expect(result.status()).toBe(409);
  await expect(p.getByRole("alert")).toContainText(
    "Guaranteed booking closed.",
  );
  await expect(button(p, "Place order · ₹389")).toBeDisabled();
  expect((await read<Summary>(p, "slots/2027-01-08-18")).remaining).toBe(
    before.remaining,
  );
  expect(await read<Order[]>(p, "orders")).toEqual([]);
  await p
    .getByRole("link", { name: /Try guaranteed on 8 Jan · 8:00 pm/ })
    .click();
  await expect(pickup(p)).toContainText("8:00 pm");
  await button(p, "Place order · ₹389").click();
  await expect(p.locator("h1")).toHaveText("Order CR1004");
  expect(await read<Order[]>(p, "orders")).toMatchObject([
    { slotId: "2027-01-08-20", deliveryMode: "guaranteed", total: 38900 },
  ]);
});

test("a stale cart edit is rejected and the winning quantities and prices are restored", async ({
  page: p,
}) => {
  await p.goto("/");
  await button(p, "Add Margherita").click();
  await checkout(p).click();
  await expect(button(p, "Place order · ₹209")).toBeEnabled();
  const { generation, drafts } = await read<State>(p, "state");
  const { cart, version } = drafts.cart;
  // Hold the outgoing edit while the same browser session commits a competing edit.
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await p.route(
    "**/api/cart?*",
    async (route) => {
      await gate;
      await route.continue();
    },
    { times: 1 },
  );
  const [request] = await Promise.all([
    p.waitForRequest("**/api/cart?*"),
    button(p, "Add one Margherita").click(),
  ]);
  try {
    expect(request.postDataJSON()).toMatchObject({
      version,
      cart: { items: [{ id: "i0", quantity: 2 }] },
    });
    await expect(button(p, "Add one Margherita")).toBeDisabled();
    await expect(button(p, "Remove one Margherita")).toBeDisabled();
    await expect(button(p, "Place order · ₹209")).toBeDisabled();
    const other = await p.request.put("/api/cart?student=A", {
      data: {
        generation,
        draft: "cart",
        version,
        cart: { ...cart, items: [{ id: "i0", quantity: 3 }] },
      },
    });
    expect(other.status()).toBe(200);
  } finally {
    release();
  }
  await expect(p.getByRole("alert")).toContainText(
    "Cart changed in another tab",
  );
  await expect(p.locator(".qty")).toHaveText("3");
  await expect(button(p, "Place order · ₹587")).toBeEnabled();
  await p.reload();
  await expect(p.locator(".qty")).toHaveText("3");
  expect((await read<Draft>(p, "quotes/cart")).version).toBe(version + 1);
  expect((await read<Summary>(p, "slots/2027-01-08-18")).studentCount).toBe(2);
  expect(await read<Order[]>(p, "orders")).toEqual([]);
});

test("reset and new carts cannot revive the previous selection or quote", async ({
  page: p,
}) => {
  await p.goto("/");
  await button(p, "Add Margherita").click();
  await checkout(p).click();
  await p.getByLabel("Pickup day").selectOption("2027-01-22");
  await guarantee(p).check();
  await expect(button(p, "Place order · ₹399")).toBeEnabled();
  const old = await read<State>(p, "state");
  const oldQuote = old.drafts.cart.quotes.find(
    (q) => q.slotId === "2027-01-22-18",
  )!;
  await button(p, "Demo controls").click();
  await button(p, "Reset demo").click();
  await expect(p.locator(".discovery")).toBeVisible();
  await button(p, "Add Margherita").click();
  await checkout(p).click();
  await expect(p.getByLabel("Pickup day")).toHaveValue("2027-01-08");
  await expect(button(p, "Place order · ₹209")).toBeEnabled();
  const stale = await p.request.post("/api/orders?student=A", {
    data: {
      generation: old.generation,
      draft: "cart",
      slotId: "2027-01-22-18",
      mode: "guaranteed",
      key: "stale",
      quoteId: oldQuote.guaranteed.quoteId,
    },
  });
  expect(stale.status()).toBe(409);
  expect(await read<Order[]>(p, "orders")).toEqual([]);
  expect((await read<Summary>(p, "slots/2027-01-22-18")).remaining).toBe(2);
});
