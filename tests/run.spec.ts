import { test, expect, type Page } from "@playwright/test";
const link = (p: Page, name: string | RegExp) => p.getByRole("link", { name });
const btn = (p: Page, name: string | RegExp) => p.getByRole("button", { name });
const visible = (p: Page, text: string | RegExp) =>
  expect(p.getByText(text).filter({ visible: true }).first()).toBeVisible();
async function reset(p: Page) {
  await btn(p, "Demo controls").click();
  await p.getByRole("dialog").getByText("Reset demo").click();
  await expect(p.locator(".venue")).toHaveCount(2);
  await expect(btn(p, "Student A")).toBeVisible();
}
async function switchUser(p: Page, id: string) {
  await btn(p, "Switch student").click();
  await p
    .getByRole("dialog")
    .getByText("Student " + id)
    .click();
  await expect(p.locator(".discovery")).toBeVisible();
}
async function selectTime(p: Page, d: number, h: number) {
  const date = d + " Jan";
  await p.getByLabel("Pickup day").selectOption(date);
  const label = (h % 12 || 12) + ":00 " + (h < 12 ? "am" : "pm");
  await p.locator(".slots").getByRole("button", { name: label }).click();
  await expect(p.locator(".slots [aria-pressed=true]")).toContainText(label);
}
async function checkout(
  p: Page,
  day: number,
  dish: string,
  guaranteed = false,
) {
  if (day === 8 && dish === "Margherita") await layout(p, "restaurants");
  await link(
    p,
    dish.includes("Biryani") ? "The Biryani Pot" : "Blue City Pizza",
  ).click();
  await btn(p, "Add " + dish).click();
  if (day === 8 && dish === "Margherita") await layout(p, "menu");
  await link(p, "Checkout").click();
  await expect(p.getByRole("radio")).toHaveCount(2);
  await selectTime(p, day, 18);
  if (guaranteed)
    await p.getByRole("radio", { name: /Guaranteed delivery/ }).check();
}
async function book(p: Page, day: number, dish: string, guaranteed = false) {
  await checkout(p, day, dish, guaranteed);
  await btn(p, "Place order").click();
  await expect(p.locator("h1")).toHaveText(/Order CR/);
}
async function jump(p: Page, text: string) {
  await btn(p, "Demo controls").click();
  await p.getByRole("dialog").getByRole("button", { name: text }).click();
  await expect(p.getByRole("dialog")).toHaveCount(0);
}
async function layout(p: Page, key: string) {
  await p.evaluate(() => document.fonts.ready);
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    key,
  ).toBeTruthy();
  await expect
    .poll(() =>
      p
        .locator(".stop")
        .evaluateAll((stops) =>
          stops.every((s) => getComputedStyle(s).opacity === "1"),
        ),
    )
    .toBe(true);
  await p.screenshot({
    path: "test-results/" + p.viewportSize()!.width + "-" + key + ".png",
    fullPage: true,
  });
}
async function walkthrough(p: Page) {
  await reset(p);
  await layout(p, "home");
  await checkout(p, 8, "Margherita");
  await visible(p, "₹214 total");
  await visible(p, "₹338 total");
  await layout(p, "checkout");
  await btn(p, "Place order").click();
  await visible(p, "Waiting for slot confirmation");
  await visible(p, "3 of 4");
  await visible(p, "Order CR1004");
  await expect(p.locator(".fill")).toHaveCSS(
    "transform",
    "matrix(0.75, 0, 0, 1, 0, 0)",
  );
  await switchUser(p, "B");
  await book(p, 8, "Veg Biryani");
  await visible(p, "4 of 4");
  await visible(p, "Confirmed");
  await visible(p, "Order CR1005");
  await expect(p.locator(".fill")).toHaveCSS(
    "transform",
    "matrix(1, 0, 0, 1, 0, 0)",
  );
  await layout(p, "confirmed");
  await link(p, "Run fulfilment").click();
  await btn(p, "Pooled cutoff").click();
  await visible(p, "Pool closed");
  await expect(p.locator(".bag")).toHaveCount(4);
  await expect(p.locator(".stop")).toHaveCount(3);
  await visible(p, "1 trip to campus");
  await layout(p, "run");
  await btn(p, "Pickup time").click();
  await btn(p, "Student A · CR1004").click();
  await visible(p, "Your food is ready for pickup");
  await switchUser(p, "B");
  await link(p, "My Orders").first().click();
  await expect(p.locator("main")).not.toContainText("CR1004");
  await link(p, "CR1005").click();
  await visible(p, "Your food is ready for pickup");
  await jump(p, "Next Friday");
  await switchUser(p, "A");
  await book(p, 15, "Margherita");
  await visible(p, "2 of 4");
  await switchUser(p, "B");
  await book(p, 15, "Chicken Biryani", true);
  await visible(p, "2 of 4");
  await visible(p, "Guaranteed for Friday at 6:00 pm");
  await visible(p, "₹149");
  await link(p, "Run fulfilment").click();
  await btn(p, "Pooled cutoff").click();
  await visible(p, "Pool cancelled");
  await visible(p, "Dedicated trip");
  await expect(p.locator(".bag")).toHaveText(["CR1007 · Guaranteed"]);
  await btn(p, "Student A · CR1006").click();
  await visible(p, "Slot cancelled · You weren’t charged.");
  await layout(p, "cancel");
  await link(p, "Switch to guaranteed").click();
  await visible(p, "Confirm replacement · ₹338");
  await p.reload();
  await visible(p, "Confirm replacement · ₹338");
  await link(p, "Order CR1006").click();
  await link(p, "Choose another pooled").click();
  await selectTime(p, 22, 18);
  await visible(p, "₹199 each");
  await visible(p, "Confirm replacement · ₹224");
  await layout(p, "recovery");
  await btn(p, "Confirm replacement").click();
  await visible(p, "Order CR1008");
  await link(p, "View original").click();
  await visible(p, "Slot cancelled · You weren’t charged.");
  await visible(p, "View replacement · CR1008");
  await link(p, "Run fulfilment").click();
  await expect(p.locator(".bag")).toHaveCount(1);
  await btn(p, "Pickup time").click();
  await btn(p, "Student B · CR1007").click();
  await visible(p, "Your food is ready for pickup");
}
for (const width of [390, 1440])
  test("complete recording at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    if (width === 390) await page.emulateMedia({ reducedMotion: "reduce" });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", (route) =>
      route.request().url().startsWith("http://127.0.0.1:5198")
        ? route.continue()
        : (errors.push("external request"), route.abort()),
    );
    await page.goto("/");
    await walkthrough(page);
    if (width === 1440) await walkthrough(page);
    expect(errors).toEqual([]);
  });
test("two tabs compete for capacity then see a reset", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await checkout(page, 8, "Farmhouse", true);
  const b = await context.newPage();
  await b.goto("/");
  await switchUser(b, "B");
  await checkout(b, 8, "Chicken Biryani", true);
  let ready = 0,
    release!: () => void;
  const both = new Promise<void>((resolve) => (release = resolve));
  await context.route("**/api/orders?*", async (route) => {
    if (++ready === 2) release();
    await both;
    await route.continue();
  });
  await Promise.all([
    btn(page, "Place order").click(),
    btn(b, "Place order").click(),
  ]);
  const pages = [page, b];
  await expect
    .poll(() => pages.filter((x) => x.url().includes("#receipt")).length)
    .toBe(1);
  const other = pages.find((x) => x.url().includes("checkout"))!;
  await visible(other, "Guaranteed capacity is full.");
  await link(other, "Try guaranteed on 8 Jan · 8:00 pm").click();
  await expect(btn(other, "Place order")).toBeEnabled();
  await reset(other);
  const first = pages.find((x) => x !== other)!;
  await first.bringToFront();
  await expect(first.locator(".venue")).toHaveCount(2);
  await expect(btn(first, "Student A")).toBeVisible();
});
test("off-script cart, cutoff, unavailable item and editable draft", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 360, height: 740 });
  await p.goto("/");
  await checkout(p, 15, "Margherita");
  await link(p, "Menu").click();
  await btn(p, "Add Garlic Bread").click();
  await link(p, "Restaurants").click();
  await link(p, "The Biryani Pot").click();
  await btn(p, "Add Veg Biryani").click();
  await btn(p, "Keep cart").click();
  await link(p, "Resume cart").click();
  await selectTime(p, 15, 18);
  await visible(p, "₹313 total");
  await btn(p, "Place order").click();
  await jump(p, "Next Friday");
  await link(p, "My Orders").first().click();
  await link(p, "CR1004").click();
  await jump(p, "Pooled cutoff");
  await link(p, "Choose another pooled").click();
  await selectTime(p, 22, 18);
  await expect(btn(p, "Confirm replacement")).toBeDisabled();
  await btn(p, "Remove one Garlic Bread").click();
  await p.reload();
  await visible(p, "Confirm replacement · ₹224");
  await link(p, "Order CR1004").click();
  await link(p, "Switch to guaranteed").click();
  await jump(p, "Guaranteed cutoff");
  await visible(p, "Guaranteed booking closed.");
  await link(p, "Try guaranteed on 15 Jan · 8:00 pm").click();
  await selectTime(p, 22, 18);
  await btn(p, "Confirm replacement").click();
  await visible(p, "Guaranteed for Friday at 6:00 pm");
  await layout(p, "late");
});
test("pooled booking closes under an open checkout, guarantee stays available", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 430, height: 820 });
  await p.goto("/");
  await checkout(p, 8, "Margherita");
  await jump(p, "Pooled cutoff");
  await expect(btn(p, "Place order")).toBeDisabled();
  await p.getByRole("radio", { name: /Guaranteed delivery/ }).check();
  await btn(p, "Place order").click();
  await visible(p, "Guaranteed for Friday at 6:00 pm");
  await layout(p, "guaranteed");
});

test("different replacements from two tabs cannot both win", async ({
  page: p,
  context,
}) => {
  await p.goto("/");
  await book(p, 8, "Margherita");
  await jump(p, "Pooled cutoff");
  await link(p, "Switch to guaranteed").click();
  const b = await context.newPage();
  await b.goto("/#receipt/CR1004");
  await link(b, "Choose another pooled").click();
  let arrived = 0,
    release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await context.route("**/api/orders?*", async (route) => {
    if (++arrived === 2) release();
    await gate;
    await route.continue();
  });
  await Promise.all(
    [p, b].map((page) => btn(page, "Confirm replacement").click()),
  );
  await expect
    .poll(() => [p, b].filter((x) => x.url().includes("receipt/CR1005")).length)
    .toBe(1);
  await p.goto("/#orders");
  await expect(p.locator("main a.panel")).toHaveCount(2);
  await link(p, "CR1004").click();
  await visible(p, "View replacement · CR1005");
  await visible(p, "Amount charged · ₹0");
});
test("keyboard navigation, accepting cart switch, reset and final Friday closure", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 1280, height: 720 });
  await p.goto("/");
  await btn(p, "How it works").click();
  await p.keyboard.press("Escape");
  await expect(btn(p, "How it works")).toBeFocused();
  await layout(p, "home");
  await checkout(p, 22, "Veg Biryani");
  await link(p, "Menu").click();
  await link(p, "Restaurants").click();
  await link(p, "Blue City Pizza").click();
  await btn(p, "Add Margherita").click();
  await btn(p, "Clear cart and add").click();
  await link(p, "Checkout").click();
  await selectTime(p, 22, 18);
  await expect(p.locator("main")).not.toContainText("Veg Biryani");
  await p.getByRole("radio", { name: /Pooled delivery/ }).focus();
  await p.keyboard.press("ArrowRight");
  await expect(btn(p, "Place order · ₹348")).toBeVisible();
  await p.keyboard.press("ArrowLeft");
  await selectTime(p, 22, 22);
  await btn(p, "Place order · ₹214").click();
  await jump(p, "Pickup time");
  await visible(p, "Slot cancelled · You weren’t charged.");
  await visible(p, "No eligible pickup remaining.");
  await link(p, "Campus Runs").first().click();
  await visible(p, "All demo bookings have closed");
  await reset(p);
});

// Extra capacity configurations run on an isolated loopback Express instance.
// The recording server never exposes test overrides or admin endpoints.
import express from "express";
import { once } from "node:events";
import { api } from "../server/api";
import { Run } from "../server/run";
import { fixtures } from "../server/catalogue";
async function isolated(page: Page, exercise: (run: Run) => Promise<void>) {
  const run = new Run();
  run.slot("8-18").pooledMinimumOrders = 3;
  run.slot("15-18").guaranteedRestaurantIds = ["r1"];
  const site = api(fixtures, () => run);
  site.use(express.static("dist"));
  const server = site.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string")
      throw Error("Missing loopback port");
    await page.goto("http://127.0.0.1:" + address.port);
    await exercise(run);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}
test("production build co-loads an eligible guarantee exactly once", async ({
  page: p,
}) => {
  await isolated(p, async (run) => {
    await book(p, 8, "Margherita");
    await switchUser(p, "B");
    await book(p, 8, "Veg Biryani", true);
    await link(p, "Run fulfilment").click();
    await visible(p, "2 trips to campus");
    await btn(p, "Pooled cutoff").click();
    await visible(p, "1 trip to campus");
    await expect(p.locator(".bag")).toHaveCount(4);
    await expect(p.locator(".bag").filter({ hasText: "CR1005" })).toHaveCount(
      1,
    );
    await visible(p, "3 of 3");
    await btn(p, "Student B · CR1005").click();
    await visible(p, "Guaranteed for Friday at 6:00 pm");
    await visible(p, "₹149");
    expect(run.remaining(run.slot("8-18"))).toBe(0);
  });
});
test("production build handles ineligibility, a changed quote, and a lost response", async ({
  page: p,
}) => {
  await isolated(p, async (run) => {
    await checkout(p, 15, "Margherita");
    await visible(p, "Restaurant unavailable for guaranteed delivery.");
    await link(p, "Try guaranteed on 15 Jan · 8:00 pm").click();
    await selectTime(p, 22, 18);
    await visible(p, "Place order · ₹348");
    // Simulate a price change between the final quote and server validation.
    await p.route(
      "**/api/orders?*",
      async (route) => {
        run.overrides.set("22-18/i0", { pricePaise: 20900 });
        await route.continue();
      },
      { times: 1 },
    );
    await btn(p, "Place order").click();
    await visible(p, "Quote changed.");
    await visible(p, "Place order · ₹358");
    expect(run.state("A").orders).toHaveLength(0);
    await btn(p, "Dismiss").click();
    await p.route(
      "**/api/orders?*",
      async (route) => {
        const result = await route.fetch();
        expect(result.status()).toBe(200);
        await route.abort();
      },
      { times: 1 },
    );
    await btn(p, "Place order").click();
    await visible(p, "Order CR1004");
    expect(run.state("A").orders).toHaveLength(1);
    await link(p, "My Orders").first().click();
    await expect(p.locator("main a.panel")).toHaveCount(1);
    await visible(p, "₹358 total");
  });
});
test("open A receipt updates across tabs as B confirms the pool and advances time", async ({
  page: a,
  context,
}) => {
  await a.goto("/");
  await book(a, 8, "Margherita");
  await visible(a, "Waiting for slot confirmation");
  const b = await context.newPage();
  await b.goto("/");
  await switchUser(b, "B");
  await book(b, 8, "Chicken Biryani");
  await a.bringToFront();
  await visible(a, "Confirmed");
  await visible(a, "4 of 4");
  await visible(a, "Order CR1004");
  await expect(a.locator("main")).not.toContainText("CR1005");
  await b.bringToFront();
  await jump(b, "Pickup time");
  await a.bringToFront();
  await visible(a, "Your food is ready for pickup");
  await visible(b, "Your food is ready for pickup");
});
test("food first, weekend pickup grid, overnight cutoffs and distinct slots for one student", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto("/");
  await expect(p.locator(".slots")).toHaveCount(0);
  await btn(p, "Add Margherita").click();
  await link(p, "Checkout").click();
  await selectTime(p, 9, 2);
  await expect(p.locator(".slots button b")).toHaveText([
    "2:00 am",
    "6:00 am",
    "10:00 am",
    "12:00 pm",
    "2:00 pm",
    "4:00 pm",
    "6:00 pm",
    "8:00 pm",
    "10:00 pm",
  ]);
  await visible(p, "Saturday, 9 Jan 2027 · 2:00 am");
  await visible(p, "by 12:00 am");
  await visible(p, "by 12:30 am");
  await layout(p, "overnight");
  await p.reload();
  await visible(p, "Saturday, 9 Jan 2027 · 2:00 am");
  await btn(p, "Place order").click();
  await visible(p, "Waiting for slot confirmation");
  await link(p, "Browse food").click();
  await btn(p, "Add Veg Biryani").click();
  await link(p, "Checkout").click();
  await selectTime(p, 9, 6);
  await expect(
    p.locator(".slots").getByRole("button", { name: "2:00 am Booked" }),
  ).toBeDisabled();
  await p.getByRole("radio", { name: /Guaranteed delivery/ }).check();
  await btn(p, "Place order").click();
  await visible(p, "Guaranteed for Saturday at 6:00 am");
  await link(p, "Run fulfilment").click();
  await p.getByLabel("Pickup time", { exact: true }).selectOption("9-2");
  for (let i = 2; i <= 4; i++) {
    await btn(p, "Add demo pooled order").click();
    await visible(p, i + " of 4");
  }
  await btn(p, "Pooled cutoff").click();
  await visible(p, "Sat, 9 Jan · 12:00 am IST");
  await expect(p.locator(".bag")).toHaveCount(4);
  await btn(p, "Pickup time").click();
  await btn(p, "Student A · CR1004").click();
  await visible(p, "Your food is ready for pickup");
  await link(p, "My Orders").first().click();
  await visible(p, "Guaranteed for Saturday at 6:00 am");
});
