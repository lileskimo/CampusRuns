# Campus Runs | IIT Jodhpur

Food for Thought 2.0 prototype. Submission deadline 22 December 2026. The repository remains private. The approved public demo uses the display-only catalogue in `offline/`. Keep the raw discovery data, local snapshot and credentials out of Git.

## Run locally

Use Node 22.20 or newer compatible Node 22 and npm 10. From this directory run

```sh
npm ci
npm run dev
```

Open **http://127.0.0.1:5173** and choose **Demo controls → Reset demo**. Express and Vite share one loopback listener. The dev server prefers the local snapshot and uses the bundled menu on a fresh checkout. Use `CATALOGUE=offline npm run dev` to rehearse with the exact bundled menu. The recording works offline without a Swiggy session. Use `CATALOGUE=demo npm run dev` to force fixtures. After `npm run build`, `npm start` uses the bundled offline menu and images. It binds to loopback locally and to the service port on Render. Use `npm run dev` for the private rehearsal. Set `PORT` to change the port.

- Use the student button at top right to switch identities. Two tabs on the same origin share the simulation via a browser session cookie. Each tab can select its own student. Independent browser profiles get separate simulations. The identity selector is for demonstration only.
- The server clock follows current IST locally and on Render. Every request checks the clock, including checkout and background polls. Named jumps pause the clock at the selected event. **Reset demo** returns to the current time as A with fresh carts, order IDs, capacity and manifests. A server restart also clears sessions.
- Browse dishes directly on the home screen or open a restaurant menu. Checkout shows the pickup day, available times, pooled progress and both delivery choices. Changing the selection re-quotes the cart. Prices and stock can vary by pickup.
- The pickup calendar covers today and the next 14 days in Jodhpur. It rolls over at midnight IST and retains slots needed by receipts. Checkout defaults to the next available pooled pickup. Earlier guaranteed-only times remain selectable until their own cutoff. Every day has nine pickups in IST — 2 am, 6 am, 10 am, noon, 2 pm, 4 pm, 6 pm, 8 pm and 10 pm. The pooled cutoff is two hours before each pickup and guaranteed booking closes 90 minutes before. The 6 pm recording slot closes at 4 pm for pooled orders and 4:30 pm for guaranteed orders. The 2 am slot closes at midnight and 12:30 am respectively.
- The one-way road distance is common to each campus and restaurant cluster. Guaranteed delivery costs ₹50 through 10 km plus ₹10 per extra km. Pooled delivery costs 10% of that fee with a ₹10 floor. The threshold is ten times the guaranteed fee. At 25 km that gives ₹200 guaranteed, ₹20 pooled and a ₹2,000 threshold. The server stores paise and rounds fractional charges to the nearest paise. There is no individual minimum.
- Each student has one restaurant per cart and one active order per pickup. Different students can order from different participating kitchens. Payment is simulated. A guaranteed order pays in full on submission after availability, stock, deadline and capacity checks. A pooled order pays only on confirmation. Only submitted pooled food counts, including any simulated students. Fees, guarantees, drafts and retries add nothing. Confirmation happens immediately when the threshold is reached, including when one order meets it.
- Missing the pooled cutoff cancels only pending pooled orders. The final pool value stays visible. The receipt shows the original quote and ₹0 charged. A notice links to recovery. The original slot accepts a guaranteed replacement until its own cutoff, subject to stock and capacity. Any later eligible pool can be chosen independently. Each choice restores an editable cart, requotes the items and requires explicit submission. The server links the new ID and rejects duplicate replacements, stale prices and closed bookings.
- The first open pooled pickup has two synthetic group meals. The following Friday at 6 pm has one. These use actual lines from the selected catalogue. Other pickups start empty. **Run fulfilment → Add demo pooled order** adds simulated students to open pools. Skip this during the scripted demonstration. The Friday after the second scenario has a simulated price and stock change.
- Ordinary sessions start without history. Only progress and remaining time appear. **Demo controls → Pool Confidence** lets the presenter select insufficient history or a simulated busy, typical or quiet profile for the viewed pickup. Tap the coloured likelihood row to see the explanation. It uses qualitative stand-ins for similar-slot fulfilment and cluster demand, weekday, IST pickup time, food progress, time left and the last 15 minutes of submitted demand excluding seed orders. No historical rates or probabilities are claimed. Confidence never changes booking decisions.

## Competition walkthrough

Run `npm run build` and `npm start` for the bundled Swiggy Food MCP catalogue. Open [Campus Runs](http://127.0.0.1:5173), then choose **Demo controls → Start Friday walkthrough**. This clears both demo students' carts and orders and fixes the clock at 3:30 pm IST on 25 December 2026. Use the student selector in the upper right. The following IDs assume no extra submissions. [Presentation captures](presentation/screenshots/) show the production client with the saved menu.

### Friday, 25 December 2026 · Collect at 6 pm

1. As **A**, add **Cheese & Herb Pizza** at La Pino'z Pizza. Select **Checkout**. The 6 pm pickup shows two students, ₹1,731 of ₹2,000 pooled and ₹269 to go with 30 minutes left. Tap the simulated high likelihood for details. Compare ₹109 pooled with ₹289 guaranteed.
2. Keep pooled and choose **Place order · ₹109**. CR1004 takes the food pool to ₹1,820. The charge stays at ₹0 pending confirmation.
3. Switch to **B** and add the single **Veg Biryani** at Shree Kissan Bhojnalay. Choose **Checkout → Place order · ₹200**. CR1005 takes pooled food to exactly ₹2,000. All four orders confirm immediately.
4. Open **Run fulfilment → Pooled cutoff**. At 4 pm one rider has four bags across two kitchens. The illustrative contribution is ₹280 for this four-order trip. Choose **Pickup time → Student A · CR1004** to show the ready receipt and ₹109 payment.

### Friday, 1 January 2027 · Collect at 6 pm

5. As **A**, use **Demo controls → Next Friday**. Add the same pizza and book pooled at 6 pm. CR1006 takes the pool from ₹1,011 to ₹1,100.
6. Switch to **B**. Add **Deluxe Thali** from Shree Kissan Bhojnalay. Choose **Checkout → Guaranteed delivery → Place order · ₹380**. CR1007 confirms for ₹180 food plus ₹200 delivery. The pool stays at ₹1,100.
7. Choose **Run fulfilment → Pooled cutoff**. At 4 pm the pool misses by ₹900. B's guaranteed order remains assigned. Open **Student A · CR1006** to show ₹0 charged and the recovery options.
8. Choose one ending. Preview both checkouts before confirming if you want to show both branches in a single recording.

| Ending | What to show |
| --- | --- |
| Keep 6 pm | Select **Switch to guaranteed delivery**. Review the ₹200 fee and ₹289 total. **Demo controls → Recovery midpoint** moves to 4:15 pm with 15 minutes left. **Confirm replacement · ₹289** creates CR1008. The two guarantees can share one trip. |
| Later pool | Return via **Order CR1006** without paying. **Guaranteed cutoff** in Demo controls closes the switch exactly at 4:30 pm. **Choose another pooled slot** offers 8 pm that day. For the price change select **Friday, 8 Jan → 6 pm**. Review ₹89 → ₹99 and ₹20 delivery. **Confirm replacement · ₹119** creates CR1008 pending the new pool. **View original** shows the cancellation and link. |
| Do nothing | Leave the receipt. No replacement, payment or automatic upgrade occurs. B remains confirmed. |

**Reset demo** returns to current IST. **Start Friday walkthrough** repeats the recording with default assumptions. To test unavailable stock, include Sweet Corn Pizza Regular in the original basket and choose 8 January at 6 pm. Edit the cart before confirming.

## Trips and illustrative economics

A slot is a pickup time. A pool groups food for a campus, cluster and slot. A trip is one rider manifest. Each simulation serves one campus and one eligible cluster. The catalogue supplies its restaurants. Defaults live in `server/operations.ts` and can be overridden in the `Run` constructor. **Run fulfilment → Custom run** starts a fresh rehearsal with editable distance, bags per rider, net food rate, round-trip payout and exception costs per slot. It clears the current simulation. The scripted amounts assume the default settings.

- Two guaranteed spaces are available per slot. The first seeded slot in live-clock mode has one to demonstrate contention. Rider capacity defaults to ten bags, with one labelled bag per order. Provisional trips become assigned at the pooled cutoff. The planner places confirmed pooled bags first, then adds compatible guaranteed bags in booking order. Late guarantees can use space or start another trip. Sharing never alters a booked charge.
- The route check assumes the same corridor, at most 3 km between the outermost stops, 20 minutes of parallel prep, 1.5 minutes per road km, four extra minutes per km between stops, three minutes per kitchen and a 75-minute quality window. Stops and timings are simulated. These are feasibility checks for a demonstration, without live mapping, load measurements or dispatch.
- Contribution equals 20% of confirmed food plus retained fees less one ₹200 round-trip payout per rider and any exception costs. The payout is illustrative for 25–30 km. Adjust it for other routes. Campus staffing and gate-to-student distribution are excluded. Until assignment, the panel estimates costs from planned manifests.

| One trip at 25 km | Food | Fees | Net food | Payout | Contribution |
| --- | ---: | ---: | ---: | ---: | ---: |
| 10 pooled orders | ₹2,000 | ₹200 | ₹400 | ₹200 | +₹400 |
| 1 guarantee | ₹250 | ₹200 | ₹50 | ₹200 | +₹50 |
| 2 guarantees | ₹500 | ₹400 | ₹100 | ₹200 | +₹300 |
| 25 Dec demo, 4 pooled orders | ₹2,000 | ₹80 | ₹400 | ₹200 | +₹280 |

Prices, future availability, stock, kitchen acceptance, payments, delivery, in-app notifications and order fulfilment are simulated. Live time updates on API reads, including background polls. Demo jumps pause time until the next jump or reset. The app never places a real order. The browser uses saved catalogue data only. Live MCP access remains a separate, read-only import workflow.

## Catalogue and access check

The 21 December 2026 offline build includes 36 dishes from eight Sardarpura outlets, each dish with its own locally cached Swiggy photo. Search by restaurant or dish, swipe the restaurant or dish row or use the arrow buttons. The two recording outlets remain first. If a photo is missing in a future local import, a neutral icon appears. The fallback demo catalogue uses illustrative photos. Restaurant participation, future prices, stock and delivery are simulated. The separate **Demo catalogue** uses fictional outlets and works on a fresh checkout without private data. For that version use Blue City Pizza’s Margherita and The Biryani Pot’s Veg Biryani, then Chicken Biryani for the guarantee. The fixture totals are ₹209 pooled, ₹389 guaranteed, ₹419 for chicken and ₹219 for the replacement.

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
- `npm run test:e2e` builds, starts a separate local server on port 5198 and uses installed Google Chrome through Playwright. Includes two consecutive desktop recording runs, a reduced-motion mobile run with external requests blocked, independent tabs, cutoff races and isolated production-build cases. With the private snapshot installed, the suite also runs the complete recording against that catalogue at 375 and 1366 px with external requests blocked. The bundled catalogue runs both competition endings even without a private snapshot. To regenerate the eight presentation captures after a build, run `npx playwright test -g "competition walkthrough"` and copy `test-results/competition/*.png` to `presentation/screenshots/`.
- `npx playwright test tests/integration.spec.ts` runs just the browser-to-API checks. They use the same session cookie for Chrome and direct Express reads to compare cart prices, submitted quotes, receipts, capacity and trip assignments. They also cover an in-flight cutoff, competing cart edits, switching students and resetting with an old quote.
- Each tab remembers the last checkout selection per student for the current cart version. The server holds the items, computes prices and checks availability again at submission. A closed checkout requires review. Resuming a cart from the home page defaults to an eligible pickup if the previous mode is no longer bookable.
- Co-loading and ineligible-restaurant tests use isolated configurations. With the bundled catalogue, the two Friday pools start at ₹1,731 and ₹1,011. The later rebooking example starts at ₹0. The fixture menus start at ₹1,642, ₹816 and ₹0. A pooled replacement starts pending and will cancel if the minimum is missed.

## Pilot assumptions

The team reports a roughly 25 km city trip and occasional direct orders around ₹2,000 with possible main-gate collection 1.5–2 km from hostels. The ₹2,000 pooled food threshold follows the illustrative 25 km route fee. It has not been validated as a break-even threshold. Pilot viability depends on whether order contribution covers restaurant pickups, travel and handoff. Hostel-area pickup is proposed and subject to institute approval, with the main gate a possible fallback. The anonymous survey is live. No survey results are claimed. Seed orders are synthetic and provide no evidence of demand.
