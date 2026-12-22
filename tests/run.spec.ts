import { recordingClock } from "./recording-time";
import { test, expect, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { catalogue, fixtures } from "../server/catalogue";
import { readOffline } from "../server/hosted";
const link = (p: Page, name: string | RegExp) => p.getByRole("link", { name });
const btn = (p: Page, name: string | RegExp) => p.getByRole("button", { name });
const visible = (p: Page, text: string | RegExp) =>
  expect(p.getByText(text).filter({ visible: true }).first()).toBeVisible();
async function reset(p: Page, count = 2) {
  await btn(p, "Demo controls").click();
  await p.getByRole("dialog").getByText("Reset demo").click();
  await expect(p.locator(".venue")).toHaveCount(count);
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
  const date = "2027-01-" + String(d).padStart(2, "0");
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
  const venue = await p
    .locator(".quick-dish")
    .filter({
      has: p.getByRole("heading", { name: dish, exact: true }),
    })
    .locator("small")
    .innerText();
  await link(p, venue).click();
  await p.getByRole("button", { name: "Add " + dish, exact: true }).click();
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
async function walkthrough(p: Page, data = fixtures) {
  const pizza = data.items.find((i) => i.restaurantId === "r0")!;
  const [rice, second] = data.items.filter((i) => i.restaurantId === "r1");
  const price = (extra: number) =>
    "₹" +
    (pizza.pricePaise / 100 + extra).toLocaleString("en-IN", {
      maximumFractionDigits: 2,
    });
  await reset(p, data.restaurants.length);
  await layout(p, "home");
  await checkout(p, 8, pizza.name);
  const imported = data.restaurants[0].name === "La Pino'z Pizza";
  await visible(p, imported ? "₹1,731 / ₹2,000" : "₹1,642 / ₹2,000");
  await visible(p, "2 students joined");
  await visible(p, "25 km · No order minimum");
  await visible(p, "Save ₹180 vs guaranteed");
  await visible(p, price(20) + " total");
  await visible(p, price(200) + " total");
  await layout(p, "checkout");
  await btn(p, "Place order").click();
  await visible(p, "Waiting for slot confirmation");
  await visible(p, "3 students joined");
  await visible(p, imported ? "₹1,820 / ₹2,000" : "₹1,831 / ₹2,000");
  await visible(p, imported ? "₹180 more to confirm" : "₹169 more to confirm");
  await visible(p, "Order CR1004");
  await expect(p.locator(".fill")).toHaveCSS(
    "transform",
    imported ? "matrix(0.91, 0, 0, 1, 0, 0)" : "matrix(0.9155, 0, 0, 1, 0, 0)",
  );
  await switchUser(p, "B");
  await checkout(p, 8, rice.name);
  await visible(p, "Your pooled order would confirm this run");
  await btn(p, "Place order").click();
  await visible(p, "4 students joined");
  await visible(p, "₹2,000 / ₹2,000");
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
  await book(p, 15, pizza.name);
  await visible(p, "2 students joined");
  await visible(p, imported ? "₹1,100 / ₹2,000" : "₹1,005 / ₹2,000");
  await switchUser(p, "B");
  await book(p, 15, second.name, true);
  await visible(p, "Guaranteed for Friday at 6:00 pm");
  await expect(p.locator(".receipt")).not.toContainText(/pool/i);
  await expect(p.getByRole("progressbar")).toHaveCount(0);
  await visible(p, "₹200");
  await link(p, "Run fulfilment").click();
  await visible(p, "2 students joined");
  await visible(p, imported ? "₹1,100 / ₹2,000" : "₹1,005 / ₹2,000");
  await btn(p, "Pooled cutoff").click();
  await visible(p, "Pool cancelled");
  await visible(p, "Dedicated trip");
  await expect(p.locator(".bag")).toHaveText(["CR1007 · Guaranteed"]);
  await btn(p, "Student A · CR1006").click();
  await visible(p, "Pool cancelled · You weren’t charged.");
  await visible(p, imported ? "₹900 short at cutoff" : "₹995 short at cutoff");
  await layout(p, "cancel");
  await link(p, "Switch to guaranteed").click();
  await visible(p, "Confirm replacement · " + price(200));
  await p.reload();
  await visible(p, "Confirm replacement · " + price(200));
  await link(p, "Order CR1006").click();
  await link(p, "Choose another pooled").click();
  await selectTime(p, 22, 18);
  await visible(p, price(10) + " each");
  await visible(p, "Confirm replacement · " + price(30));
  await layout(p, "recovery");
  await btn(p, "Confirm replacement").click();
  await visible(p, "Order CR1008");
  await visible(p, "1 student joined");
  await visible(p, price(10) + " / ₹2,000");
  await link(p, "View original").click();
  await visible(p, "Pool cancelled · You weren’t charged.");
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
  await visible(p, "₹308 total");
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
  await visible(p, "Confirm replacement · ₹219");
  await link(p, "Order CR1004").click();
  await link(p, "Switch to guaranteed").click();
  await jump(p, "Guaranteed cutoff");
  await visible(p, "Guaranteed booking closed.");
  await expect(btn(p, "Confirm replacement")).toBeDisabled();
  await link(p, "Try pooled on 15 Jan · 8:00 pm").click();
  await selectTime(p, 22, 18);
  await btn(p, "Confirm replacement").click();
  await visible(p, "Waiting for slot confirmation");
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
  await expect(btn(p, "Place order · ₹399")).toBeVisible();
  await p.keyboard.press("ArrowLeft");
  await selectTime(p, 22, 22);
  await btn(p, "Place order · ₹209").click();
  await jump(p, "Pickup time");
  await visible(p, "Pool cancelled · You weren’t charged.");
  await visible(p, "No later pooled pickup available.");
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
async function serveLocal(
  page: Page,
  site: express.Express,
  exercise: () => Promise<void>,
) {
  site.use(express.static("dist"));
  const server = site.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string")
      throw Error("Missing loopback port");
    await page.goto("http://127.0.0.1:" + address.port);
    await exercise();
  } finally {
    server.closeAllConnections();
    server.close();
  }
}
async function isolated(page: Page, exercise: (run: Run) => Promise<void>) {
  const run = new Run(undefined, recordingClock);
  run.slot("2027-01-08-18").pooledMinimumPaise = 180_000;
  run.slot("2027-01-15-18").guaranteedRestaurantIds = ["r1"];
  await serveLocal(
    page,
    api(fixtures, () => run),
    () => exercise(run),
  );
}

for (const width of [375, 1366])
  test("offline snapshot recording at " + width, async ({ page: p }) => {
    test.skip(
      !process.env.RENDER_PACKAGE && !existsSync("catalogue.local.json"),
      "Private snapshot not installed",
    );
    const data = process.env.RENDER_PACKAGE
      ? readOffline(
          process.env.RENDER_PACKAGE === "."
            ? "offline"
            : process.env.RENDER_PACKAGE,
        )
      : catalogue("snapshot");
    expect(data).not.toBe(fixtures);
    await p.setViewportSize({ width, height: width === 375 ? 812 : 900 });
    if (width === 375) await p.emulateMedia({ reducedMotion: "reduce" });
    const external: string[] = [];
    await p.route("**/*", (route) => {
      if (new URL(route.request().url()).hostname === "127.0.0.1")
        return route.continue();
      external.push(route.request().url());
      return route.abort();
    });
    const checkRecording = async () => {
      await expect(p.locator(".venue")).toHaveCount(data.restaurants.length);
      for (const outlet of data.restaurants) {
        await expect(link(p, outlet.name)).toContainText(outlet.source);
      }
      for (const item of data.items) {
        await expect(
          p.getByRole("button", { name: "Add " + item.name, exact: true }),
        ).toBeVisible();
      }
      await expect(p.getByText("Powered by Swiggy")).toBeVisible();
      await expect
        .poll(() =>
          p
            .locator(".discovery img")
            .evaluateAll((images) =>
              images.every((i) => (i as HTMLImageElement).naturalWidth > 0),
            ),
        )
        .toBe(true);
      expect(await p.locator(".quick-dish img").count()).toBe(
        data.items.filter((i) => i.photo).length,
      );
      if (data.restaurants.length > 4) {
        const menu = p.getByRole("region", { name: "On the menu" });
        const lastDish = menu.locator(".quick-dish").last();
        await menu.scrollIntoViewIfNeeded();
        expect(
          await menu.evaluate(
            (el) =>
              el.scrollWidth > el.clientWidth &&
              el.scrollHeight === el.clientHeight,
          ),
        ).toBe(true);
        await expect(lastDish).not.toBeInViewport();
        await expect(btn(p, "Previous dishes")).toBeDisabled();
        await btn(p, "More dishes").click();
        await expect(menu.locator(".quick-dish").first()).not.toBeInViewport();
        await btn(p, "Previous dishes").click();
        await expect(btn(p, "Previous dishes")).toBeDisabled();
        await menu.hover();
        await p.mouse.wheel(20000, 0);
        await expect(btn(p, "More dishes")).toBeDisabled();
        await expect(lastDish).toBeInViewport({ ratio: 0.95 });
        await lastDish.getByRole("button", { name: /^Add / }).click();
        await expect(link(p, "Checkout")).toBeInViewport();
        await expect(lastDish).toBeInViewport({ ratio: 0.95 });
        await lastDish.getByRole("button", { name: /^Remove one / }).click();
        await expect(link(p, "Checkout")).toHaveCount(0);
        await btn(p, "More restaurants").click();
        await expect(btn(p, "Previous restaurants")).toBeEnabled();
        const last = data.restaurants.at(-1)!;
        const extra = data.items.find((item) => item.restaurantId === last.id)!;
        const search = p.getByRole("searchbox");
        await search.fill("no such meal 123");
        await btn(p, "Clear search").click();
        expect(await menu.evaluate((el) => el.scrollLeft)).toBe(0);
        await search.fill(last.name);
        await expect(p.locator(".venue")).toHaveCount(1);
        await expect(link(p, last.name)).toBeVisible();
        await search.fill(extra.name);
        await book(p, 8, extra.name, true);
        await visible(p, last.name);
        await visible(p, "Guaranteed for Friday at 6:00 pm");
        await link(p, "Run fulfilment").click();
        await expect(
          p.locator(".bag").filter({ hasText: "CR1004" }),
        ).toHaveCount(1);
        await visible(p, last.name);
      }
      await walkthrough(p, data);
      await reset(p, data.restaurants.length);
      await expect(p.locator(".venue").first()).toContainText(
        data.restaurants[0].source,
      );
    };
    if (process.env.RENDER_PACKAGE) {
      await p.goto("/");
      const state = await (await p.request.get("/api/state?student=A")).json();
      expect(state.restaurants.map((r: { name: string }) => r.name)).toEqual(
        data.restaurants.map((r) => r.name),
      );
      expect(JSON.stringify(state)).not.toMatch(
        /swiggyItemId|swiggyRestaurantId|mcp.swiggy.com|media-assets.swiggy.com/,
      );
      for (const file of [
        "offline.json",
        "offline/offline.json",
        "server.cjs",
        "catalogue.local.json",
        ".catalogue/discovery.json",
      ])
        expect((await p.request.get("/" + file)).status()).toBe(404);
      await checkRecording();
    } else
      await serveLocal(
        p,
        api(data, () => new Run(data, recordingClock)),
        checkRecording,
      );
    expect(external).toEqual([]);
  });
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
    await visible(p, "3 students joined");
    await btn(p, "Student B · CR1005").click();
    await visible(p, "Guaranteed for Friday at 6:00 pm");
    await visible(p, "₹200");
    expect(run.remaining(run.slot("2027-01-08-18"))).toBe(0);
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
    await visible(p, "Place order · ₹399");
    // Simulate a price change between the final quote and server validation.
    await p.route(
      "**/api/orders?*",
      async (route) => {
        run.overrides.set("2027-01-22-18/i0", { pricePaise: 20900 });
        await route.continue();
      },
      { times: 1 },
    );
    await btn(p, "Place order").click();
    await visible(p, "Quote changed.");
    await visible(p, "Place order · ₹409");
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
    await visible(p, "₹409 total");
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
  await visible(a, "4 students joined");
  await visible(a, "₹2,050 / ₹2,000");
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
  await p
    .getByLabel("Pickup time", { exact: true })
    .selectOption("2027-01-09-2");
  for (let i = 2; i <= 4; i++) {
    await btn(p, "Add demo pooled order").click();
    await visible(p, i + " students joined");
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

test("current IST selects overnight pickup and rolls across midnight in an open checkout", async ({
  page: p,
}) => {
  let clock = Date.parse("2026-12-31T23:58:00+05:30");
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.setViewportSize({ width: 375, height: 812 });
  await serveLocal(
    p,
    api(fixtures, (walkthrough) => new Run(fixtures, () => clock, walkthrough)),
    async () => {
      await visible(p, "Thu, 31 Dec · 11:58 pm IST");
      await btn(p, "Add Margherita").click();
      await link(p, "Checkout").click();
      await visible(p, "Friday, 1 Jan 2027 · 2:00 am");
      await expect(p.locator(".slots [aria-pressed=true]")).toContainText(
        "2:00 am",
      );
      clock = Date.parse("2027-01-01T00:00:00+05:30");
      await visible(p, "Fri, 1 Jan · 12:00 am IST");
      await expect(
        p.getByRole("radio", { name: /Pooled delivery/ }),
      ).toBeDisabled();
      await expect(
        p.getByRole("radio", { name: /Guaranteed delivery/ }),
      ).toBeEnabled();
      await expect(
        p.getByLabel("Pickup day").locator("option:checked"),
      ).toContainText("Today, 1 Jan");
      await btn(p, "Demo controls").click();
      await btn(p, "Start Friday walkthrough").click();
      await visible(p, "Fri, 25 Dec · 3:30 pm IST");
      await reset(p);
      await visible(p, "Fri, 1 Jan · 12:00 am IST");
      await btn(p, "Add Margherita").click();
      await link(p, "Checkout").click();
      await visible(p, "Friday, 1 Jan 2027 · 6:00 am");
      await expect(
        p.getByRole("radio", { name: /Pooled delivery/ }),
      ).toBeChecked();
    },
  );
});

for (const recovery of ["guaranteed", "pooled"]) {
  test(
    "competition walkthrough with " + recovery + " recovery",
    async ({ page: p }) => {
      const data = readOffline("offline");
      const app = api(data, undefined, "offline/menu-images");
      const mobile = recovery === "guaranteed";
      await p.setViewportSize(
        mobile ? { width: 375, height: 812 } : { width: 1440, height: 1000 },
      );
      await p.emulateMedia({ reducedMotion: "reduce" });
      await p.route("**/*", (route) =>
        new URL(route.request().url()).hostname === "127.0.0.1"
          ? route.continue()
          : route.abort(),
      );
      await serveLocal(p, app, async () => {
        const shot = async (name: string) => {
          await p.evaluate(() => document.fonts.ready);
          expect(
            await p.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          ).toBe(true);
          if (mobile) return;
          if (name.includes("trip") || name.includes("survives"))
            await p.setViewportSize({ width: 1440, height: 1150 });
          else await p.setViewportSize({ width: 1440, height: 1000 });
          await p.mouse.move(1, 1);
          await p.evaluate(() => window.scrollTo(0, 0));
          await p.screenshot({
            path: "test-results/competition/" + name + ".png",
            animations: "disabled",
          });
        };
        const cart = async (dish: string) => {
          await p
            .getByRole("button", { name: "Add " + dish, exact: true })
            .click();
          await link(p, "Checkout").click();
          await expect(p.locator(".slots [aria-pressed=true]")).toContainText(
            "6:00 pm",
          );
        };
        const pizza = "Cheese & Herb Pizza";
        await btn(p, "Demo controls").click();
        await btn(p, "Start Friday walkthrough").click();
        await visible(p, "Fri, 25 Dec · 3:30 pm IST");
        await cart(pizza);
        await visible(p, "Friday, 25 Dec 2026");
        await visible(p, "₹1,731 / ₹2,000");
        await visible(p, "₹269 more to confirm · 30 minutes remaining");
        await visible(p, "High likelihood of confirmation");
        await visible(p, "₹289 total");
        await shot("01-checkout");
        await p.locator(".confidence summary").click();
        await expect(p.getByRole("tooltip")).toBeVisible();
        await shot("02-pool-confidence");
        await p.locator(".confidence summary").click();
        await p.getByRole("radio", { name: /Guaranteed delivery/ }).check();
        await expect(p.locator(".checkout .progress, .confidence")).toHaveCount(
          0,
        );
        await expect(p.locator(".checkout")).not.toContainText(
          /₹1,731|₹2,000|students joined/,
        );
        await expect(p.locator(".slots")).not.toContainText(/₹|Confirmed/);
        await expect(btn(p, "Place order · ₹289")).toBeEnabled();
        await p.getByRole("radio", { name: /Pooled delivery/ }).check();
        await visible(p, "₹1,731 / ₹2,000");
        await visible(p, "High likelihood of confirmation");
        await btn(p, "Demo controls").click();
        await p.getByLabel("Simulated history").selectOption("launch");
        await expect(p.locator(".confidence")).toHaveCount(0);
        await p.getByLabel("Simulated history").selectOption("typical");
        await expect(p.locator(".confidence")).toContainText(
          "Medium likelihood",
        );
        await p.keyboard.press("Escape");
        await btn(p, "Place order · ₹109").click();
        await visible(p, "₹1,820 / ₹2,000");
        await visible(p, "Amount charged · ₹0");
        await switchUser(p, "B");
        await cart("Veg Biryani");
        await btn(p, "Place order · ₹200").click();
        await visible(p, "₹2,000 / ₹2,000");
        await visible(p, "Amount charged · ₹200");
        await shot("03-confirmed");
        await link(p, "Run fulfilment").click();
        await btn(p, "Pooled cutoff").click();
        await visible(p, "Assigned");
        await visible(p, "+₹280");
        await expect(p.locator(".bag")).toHaveCount(4);
        await shot("04-shared-trip");
        await btn(p, "Pickup time").click();
        await btn(p, "Student A · CR1004").click();
        await visible(p, "Amount charged · ₹109");
        await jump(p, "Next Friday");
        await cart(pizza);
        await visible(p, "Friday, 1 Jan 2027");
        await visible(p, "Low likelihood of confirmation");
        await btn(p, "Place order · ₹109").click();
        await visible(p, "₹1,100 / ₹2,000");
        await switchUser(p, "B");
        await cart("Deluxe Thali");
        await p.getByRole("radio", { name: /Guaranteed delivery/ }).check();
        await btn(p, "Place order · ₹380").click();
        await visible(p, "Amount charged · ₹380");
        await expect(p.locator(".progress, .confidence")).toHaveCount(0);
        await link(p, "Run fulfilment").click();
        await visible(p, "₹1,100 / ₹2,000");
        await btn(p, "Pooled cutoff").click();
        await visible(p, "Pool cancelled");
        await expect(p.locator(".bag")).toHaveText("CR1007 · Guaranteed");
        await visible(p, "+₹36");
        await shot("05-guarantee-survives");
        await btn(p, "Student A · CR1006").click();
        await visible(p, "30 minutes remaining · Closes at 4:30 pm");
        await visible(p, "Amount charged · ₹0");
        await shot("06-cancellation");
        await link(p, "Switch to guaranteed").click();
        await visible(p, "Confirm replacement · ₹289");
        await expect(p.locator(".checkout .progress")).toHaveCount(0);
        await expect(p.locator(".checkout")).not.toContainText(
          /Pool cancelled|short at cutoff/,
        );
        await shot("07-switch-to-guaranteed");
        await jump(p, "Recovery midpoint");
        await visible(p, "15 minutes remaining");
        if (mobile) {
          await btn(p, "Confirm replacement · ₹289").click();
          await visible(p, "Amount charged · ₹289");
          await expect(p.locator(".receipt")).not.toContainText(/pool/i);
          await expect(p.locator(".progress, .confidence")).toHaveCount(0);
          await visible(p, "Replaces CR1006");
          await link(p, "Run fulfilment").click();
          await visible(p, "Guaranteed trip · 2 bags");
          await visible(p, "1 trip to campus");
        } else {
          await jump(p, "Guaranteed cutoff");
          await expect(btn(p, "Confirm replacement")).toBeDisabled();
          await link(p, "Order CR1006").click();
          await expect(btn(p, "Switch to guaranteed")).toBeDisabled();
          await link(p, "Choose another pooled").click();
          await selectTime(p, 8, 18);
          await visible(p, "₹99 each");
          await visible(p, "Confirm replacement · ₹119");
          await shot("08-later-pool");
          await btn(p, "Confirm replacement").click();
          await visible(p, "Order CR1008");
          await visible(p, "Replaces CR1006");
          await visible(p, "₹99 / ₹2,000");
          await link(p, "View original").click();
          await visible(p, "View replacement · CR1008");
          await visible(p, "Amount charged · ₹0");
        }
      });
    },
  );
}

test("custom run recalculates route fees, threshold and illustrative trip costs", async ({
  page: p,
}) => {
  await p.goto("/");
  await btn(p, "Demo controls").click();
  await p
    .getByRole("dialog")
    .getByRole("link", { name: "Run fulfilment" })
    .click();
  await p.getByText("Custom run · Adjust assumptions").click();
  await p.getByLabel("One-way distance").fill("30");
  await p.getByLabel("Bags per rider").fill("2");
  await p.getByLabel("Food contribution (%)").fill("25");
  await p.getByLabel("Round trip (₹)").fill("220");
  await p.getByLabel("Exceptions per slot").fill("10");
  await btn(p, "Reset and start custom run").click();
  await visible(p, "Friday, 25 Dec 2026");
  await visible(p, "/ ₹2,500");
  await visible(p, "Up to 2 bags per rider");
  await visible(p, "Net food contribution (25%)");
  await visible(p, "0 × ₹220");
  await visible(p, "−₹10");
  await link(p, "View restaurants").click();
  await btn(p, "Add Margherita").click();
  await link(p, "Checkout").click();
  await visible(p, "₹25 delivery fee");
  await visible(p, "₹250 delivery fee");
  await expect(p.locator(".economics")).toHaveCount(0);
});
