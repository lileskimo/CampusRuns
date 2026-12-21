# Campus Runs | IIT Jodhpur

Food for Thought 2.0 prototype. Submission deadline 22 December 2026. The repository remains private. The approved public demo uses the display-only catalogue in `offline/`. Keep the raw discovery data, local snapshot and credentials out of Git.

## Run locally

Use Node 22.20 or newer compatible Node 22 and npm 10. From this directory run

```sh
npm ci
npm run dev
```

Open **http://127.0.0.1:5173** and choose **Demo controls → Reset demo**. Express and Vite share one loopback listener. The dev server automatically uses a valid local snapshot when present. The recording works offline without a Swiggy session. Use `CATALOGUE=demo npm run dev` to force fixtures. After `npm run build`, `npm start` uses the bundled offline menu and images. It binds to loopback locally and to the service port on Render. Use `npm run dev` for the private rehearsal. Set `PORT` to change the port.

- Use the student button at top right to switch identities. Two tabs on the same origin share the simulation via a browser session cookie. Each tab can select its own student. Independent browser profiles get separate simulations. The identity selector is for demonstration only.
- The server clock follows current IST locally and on Render. Every request checks the clock, including checkout and background polls. Named jumps pause the clock at the selected event. **Reset demo** returns to the current time as A with fresh carts, order IDs, capacity and manifests. A server restart also clears sessions.
- Browse dishes directly on the home screen or open a restaurant menu. Checkout shows the pickup day, available times, pooled progress and both delivery choices. Changing the selection re-quotes the cart. Prices and stock can vary by pickup.
- The pickup calendar covers today and the next 14 days in Jodhpur. It rolls over at midnight IST and retains slots needed by receipts. Checkout defaults to the next available pooled pickup. Earlier guaranteed-only times remain selectable until their own cutoff. Every day has nine pickups in IST — 2 am, 6 am, 10 am, noon, 2 pm, 4 pm, 6 pm, 8 pm and 10 pm. The pooled cutoff is two hours before each pickup and guaranteed booking closes 90 minutes before. The 6 pm recording slot closes at 4 pm for pooled orders and 4:30 pm for guaranteed orders. The 2 am slot closes at midnight and 12:30 am respectively.
- For a food subtotal up to ₹100, delivery costs ₹15 pooled or ₹150 guaranteed. Both fees increase linearly to ₹150 pooled and ₹200 guaranteed at ₹2,000, then stay flat. Round each fee once per order to the nearest rupee (half up). These are demo prices. Checkout and replacement quotes use the current slot prices. Receipts keep the booked fee.
- A pickup confirms as soon as submitted pooled food subtotals reach ₹2,000. A single student can reach the minimum. The joined count is the number of distinct students with pooled orders, including simulated students. Guaranteed orders, delivery fees, carts and retries add nothing. At cutoff an unsuccessful pool retains its final progress for display, cancels at no charge and leaves guaranteed trips intact. There are two guaranteed spaces per pickup except at the initial seeded pooled pickup, which has one to demonstrate a capacity race. A confirmed pooled trip has room for up to five bags. At cutoff, existing guarantees can use spare space at a matching restaurant stop. Later guarantees travel separately.
- When a session starts, the first open pooled slot has two background orders. The following Friday at 6 pm has one. The seeded baskets are synthetic group meals priced from the active menu. The Friday after that has the replacement price and availability changes. Other slots start empty. To try successful pooling on another day, open **Run fulfilment**, select the day and time, then use **Add demo pooled order** to simulate extra students before cutoff. Each click creates one labelled bag. Skip this control during the scripted walkthrough.
- One restaurant per cart and one active order per student per pickup slot. Orders, item snapshots, reservations, editable drafts, quote validation and cutoff logic live in `server/run.ts`. The API uses integer paise and ISO timestamps. Checkout, restaurant participation, stock, pricing and campus delivery are simulated. No charge or real fulfilment occurs.

## Recording script | about 105 seconds

For the expanded 21 December snapshot, use 1440 × 900 at 100% zoom. Verify the dated Swiggy Food MCP catalogue label before recording. Choose **Demo controls → Start Friday walkthrough**. This clears the demo and sets the clock to the next Friday at 3:30 pm IST, including today if it is Friday and that time has not passed. The three dates appear under **How it works**. The IDs below assume no other submissions. Select the day and time at checkout after choosing your food. The initial 6 pm slot is selected by default.

| Elapsed | Clicks and expected results |
| --- | --- |
| 0–12 s | Show the IIT Jodhpur home screen with the first two restaurants and their dishes. Explain the existing city bulk-order workaround and independent campus checkout. |
| 12–30 s | Student A → **La Pino'z Pizza** → **Add** Cheese & Herb Pizza → **Checkout** → **First Friday, 6 pm**. Show ₹1,731 from two students, the proposed hostel pickup and ₹104 pooled vs ₹239 guaranteed. Keep pooled → **Place order**. CR1004 brings the pool to ₹1,820 from three students, ₹180 short. |
| 30–45 s | Top-right student button → **Student B** → **Shree Kissan Bhojnalay** → Add the single Veg Biryani (₹180) → Checkout → **First Friday, 6 pm** → Place order. CR1005 confirms the pool at exactly ₹2,000 from four students. |
| 45–65 s | **Run fulfilment → Pooled cutoff**. Show one trip with CR1001 + CR1004 at La Pino'z Pizza and CR1002 + CR1005 at Shree Kissan Bhojnalay, then IIT Jodhpur. **Pickup time → Student A · CR1004** opens a ready receipt. |
| 65–78 s | **Demo controls → Next Friday**. As A add Cheese & Herb Pizza from the home screen → Checkout → **Second Friday, 6 pm** → Place order. CR1006 brings the pool from ₹1,011 to ₹1,100 with two students. |
| 78–90 s | Switch to B → Shree Kissan Bhojnalay → Add Deluxe Thali → Checkout → **Second Friday, 6 pm** → **Guaranteed delivery** → **Place order · ₹332**. Show CR1007. The pool stays at ₹1,100 with two students. **Run fulfilment → Pooled cutoff** shows A cancelled ₹900 short and B confirmed with one dedicated bag. |
| 90–110 s | **Student A · CR1006 → Switch to guaranteed delivery** previews ₹239 for the second Friday. Do not confirm. Use **Order CR1006** at top left → **Choose another pooled slot**. The earliest alternative is 8 pm that evening. Open **Pickup day**, choose **the third Friday**, then **6 pm**. Review ₹89 → ₹99 plus ₹15. **Confirm replacement · ₹114** creates CR1008. **View original** shows the unchanged cancellation and replacement link. |

Optional ending from the original receipt — **Run fulfilment → Pickup time → Student B · CR1007**. B is ready even though the pool failed. Use **Start Friday walkthrough** to repeat the recording. To test an unavailable item, add Sweet Corn Pizza Regular or Veg Biryani (Pack Of 4) before recovering to the third Friday at 6 pm. Remove it or edit the menu before confirming.

## Catalogue and access check

The 21 December 2026 offline build includes 36 dishes from eight Sardarpura outlets, each dish with its own locally cached Swiggy photo. Search by restaurant or dish, swipe the restaurant or dish row or use the arrow buttons. The two recording outlets remain first. If a photo is missing in a future local import, a neutral icon appears. The fallback demo catalogue uses illustrative photos. Restaurant participation, future prices, stock and delivery are simulated. The separate **Demo catalogue** uses fictional outlets and works on a fresh checkout without private data. For that version use Blue City Pizza’s Margherita and The Biryani Pot’s Veg Biryani, then Chicken Biryani for the guarantee. The fixture totals are ₹210 pooled, ₹341 guaranteed, ₹372 for chicken and ₹221 for the replacement.

**Verified 19 December 2026, IST**. The [Builders Club index](https://mcp.swiggy.com/builders/llms.txt) listed 20 Food tools. Anonymous initialization returned HTTP 401. OAuth, authenticated tool listing, `search_restaurants` and outlet-scoped `search_menu` succeeded. The live `get_restaurant_menu` schema required a saved address ID despite the coordinate option in the reference. The importer skipped that call. No saved address or other account data was requested.

**Expanded 21 December 2026, IST**. Authenticated restaurant and dish searches succeeded again. Seven open outlets supplied current selections — La Pino'z Pizza (6), Shadab's Kebabs (5), Frozen Monkey (6), KFC (4), Roadster Meal Cafe (4), Rominus Pizza And Burger (4) and Burger Farm (4). All eight outlets are within 1.2 km of the Sardarpura discovery point. Shree Kissan Bhojnalay was closed during this search. Its three dishes retain the 19 December source date from the earlier open-outlet check. The refreshed photos matched the original outlet, dish IDs, names and prices. These are menu snapshots and do not indicate live availability.

For each selected dish the importer verified numeric prices against displayed INR labels, normalized prices to paise and excluded required customizations. The two seed items are ₹89 and ₹180. Photos come from the image URLs on the matching dish results. The offline package verifies the cached files against their content hashes.

To refresh the same selection, stop the recording and run `npm run catalogue:refresh` from a terminal. Sign in as below. The command reuses the search queries and outlet and dish IDs saved inside the ignored snapshot. A failed validation leaves the previous file intact. If prices, dishes or stock change, review the new results before saving. Restart the dev server after a successful refresh.

**Optional read-only import** — run `npm run catalogue:login` in a local terminal, separately from the app. Use the [Swiggy sign-in flow](https://mcp.swiggy.com/builders/docs/start/authenticate.md) on the same computer.

1. Wait for the sign-in link. Open [localhost:5187/login](http://localhost:5187/login) within 15 minutes. Only enter a phone number and OTP on the official `https://mcp.swiggy.com` page. Review consent for **Local Menu Reader**. Swiggy's `mcp:tools` permission is broad. The importer restricts calls to the read-only restaurant and dish discovery tools below.
2. Return to localhost in the same browser. Close the tab once it shows **Signed in**. Keep the terminal open. Never share the callback URL, OTP or tokens. If consent is declined or the session expires, restart the command. The importer keeps the access token in memory for this run. The prototype has no access to the login session.
3. An existing authorized process can alternatively run `npm run catalogue:import` with `SWIGGY_TOKEN` injected into its environment. Keep credentials out of files and command history.

**Discovery and verification**

1. The reader checks the live schema for each tool independently. It starts with [restaurant search](https://mcp.swiggy.com/builders/docs/reference/food/search_restaurants.md) for pizza near 26.2758, 73.0050. At the prompt use `search biryani` or another food query. Choose at least two distinct OPEN outlets in the same Jodhpur neighbourhood within 2 km of the discovery point.
2. Use `menu <restaurantID>` for the [restaurant menu](https://mcp.swiggy.com/builders/docs/reference/food/get_restaurant_menu.md). If a compatible full menu is unavailable, `dishes <restaurantID> <query>` uses [dish search](https://mcp.swiggy.com/builders/docs/reference/food/search_menu.md) scoped to that outlet. Only IDs from discovery should be used. No address, cart, order or payment calls are supported.
3. Choose at least three in-stock dishes per restaurant with no required customizations. Check the first dish's displayed base price in INR independently for each outlet. At the prompt type `save ` followed by a JSON array of two or more objects, each with `query` (restaurant search), `id` (outlet ID string), `items` (ordered array of dish ID strings), and `rupees` (verified first price). Include `dishQueries` (array of strings) if using dish search, or `pages` (array of numbers) for specific full menu pages. For repeat imports set `CATALOGUE_CHOICES` to the same JSON. Type `exit` to cancel without saving.
4. Only a successful import writes the ignored `catalogue.local.json`. Use `CATALOGUE=snapshot npm run dev` to request it. Verify the **Swiggy Food MCP catalogue · fetched [date]** label. Use the first dish at each outlet for the walkthrough, with the displayed prices and names. Reset preserves the loaded catalogue. A missing or invalid snapshot falls back to fixtures. The saved file is loaded on startup. Keep it private on the recording machine.

## Expanding the private catalogue

Run `npm run catalogue:expand` to sign in and discover more Sardarpura outlets. The reader saves filtered restaurant and menu fields to the ignored `.catalogue/discovery.json` as results arrive. Use `find <query>` and `read <outletID> <query>` in the importer to add candidates. Use `exit` when finished. The importer never saves the sign-in token.

Run `npm run catalogue:choose` to list eligible dishes. To build a snapshot pass one comma-separated argument per outlet, with its ID followed by at least three dish IDs. Keep the two walkthrough restaurants first, with the recorded dishes first in their menus. For an off-hours photo refresh, use `keep:<outletID>` in place of a list to retain a previously verified open menu and its fetch date. This requires a match on all prior dish IDs, names and prices. Each price must match its displayed INR label. Only exact dish matches from the same outlet are eligible for photo caching. The importer downloads supported image formats from approved hosts without OAuth credentials. The local server serves only photos referenced in the active snapshot and the Swiggy attribution logo. Restart the dev server after changing the snapshot.

## Render deployment

The existing web service uses the private CampusRuns repository, branch `main`, with the repository root as working directory. Use Node 22, build command `npm ci --include=dev && npm run build` and start command `npm start`. Render supplies the port. The app reads only `offline/offline.json` and `offline/menu-images/` for its catalogue. No Swiggy login, tokens, redirects or outbound menu requests are used in production. Missing catalogue files stop startup. Check `/healthz` and verify that all dishes have photos on the home screen. Sessions reset on deploy.

To change the menu, generate a new package as below, then replace only `offline/offline.json` and `offline/menu-images/` with the generated `offline.json` and `menu-images/`. Review the changed files and remove any unused images. Run `npm run build` and `RENDER_PACKAGE=. npx playwright test` before pushing. These tests launch the production server and run both phone and desktop walkthroughs with external requests blocked.

## Standalone package

Run `npm run render:pack` locally after verifying the catalogue. It prints a new folder under `.render-private/`. Missing dish photos stop packaging so the last successful build stays usable. The standalone package contains the compiled client and Express server, a display-only menu and the selected offline images. It omits the MCP SDK, import scripts, discovery files, external photo URLs, credentials and upstream IDs. No Swiggy sign-in or runtime catalogue requests are required. No external host receives the build when this command runs.

From the repository root use `RENDER_PACKAGE=.render-private/<printed-folder> npx playwright test` to check the standalone package with outside requests blocked. To rehearse, run `npm start` from the printed folder on a free port. The standalone server binds loopback locally and uses the host-provided PORT on Render.

The standalone package is optional. The existing service builds the app directly from source and uses the same display files.

## Verification

- `npm test` runs Vitest and Supertest domain and API checks plus a loopback sign-in test with mocked OAuth responses. Also checks price normalization, stock, customizations and seed orders. The tests use no Swiggy account.
- `npm run build` type-checks and builds the client.
- `npm run test:e2e` builds, starts a separate local server on port 5198 and uses installed Google Chrome through Playwright. Includes two consecutive desktop recording runs, a reduced-motion mobile run with external requests blocked, independent tabs, cutoff races and isolated production-build cases. With the private snapshot installed, the suite also runs the complete recording against that catalogue at 375 and 1366 px with external requests blocked. Screenshots are ignored under `test-results/`.
- `npx playwright test tests/integration.spec.ts` runs just the browser-to-API checks. They use the same session cookie for Chrome and direct Express reads to compare cart prices, submitted quotes, receipts, capacity and trip assignments. They also cover an in-flight cutoff, competing cart edits, switching students and resetting with an old quote.
- Each tab remembers the last checkout selection per student for the current cart version. The server holds the items, computes prices and checks availability again at submission. A closed checkout requires review. Resuming a cart from the home page defaults to an eligible pickup if the previous mode is no longer bookable.
- Co-loading and ineligible-restaurant tests use isolated configurations. With the bundled catalogue, the three Friday pickups start at ₹1,731, ₹1,011 and ₹0 respectively. The fixture menus start at ₹1,642, ₹816 and ₹0. A pooled replacement starts pending and will cancel if the minimum is missed.

## Pilot assumptions

The team reports a roughly 25 km city trip and occasional direct orders around ₹2,000 with possible main-gate collection 1.5–2 km from hostels. The ₹2,000 prototype minimum is a demo assumption inspired by this workaround. It has not been validated as a break-even threshold. Pilot viability depends on whether order contribution covers restaurant pickups, travel and handoff. Hostel-area pickup is proposed and subject to institute approval, with the main gate a possible fallback. The anonymous survey is live. No survey results are claimed. Seed orders are synthetic and provide no evidence of demand.
