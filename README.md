# Campus Runs | IIT Jodhpur

Order from the city, pay separately and share a scheduled delivery to campus. A prototype for **Swiggy Food for Thought 2.0**.

[Open the prototype](https://campusruns.onrender.com/) · [Video guide and screenshots](presentation/README.md)

## Index

| Explore the product | Run and understand the code |
| --- | --- |
| [The problem](#the-problem) | [Run locally](#run-locally) |
| [User journey](#user-journey) | [Tech stack](#tech-stack) |
| [Pricing and confirmation](#pricing-and-confirmation) | [Architecture](#architecture) |
| [Competition walkthrough](#competition-walkthrough) | [Swiggy Food MCP](#swiggy-food-mcp) |
| [Trips and illustrative economics](#trips-and-illustrative-economics) | [Tests and deployment](#tests-and-deployment) |

## The problem

**Why should buying an ₹89 pizza mean organising a ₹2,000 group order?**

At IIT Jodhpur, the team has encountered restaurants that ask for a large order before making the roughly 25 km trip from the city. Students have to find enough people who want food from the same restaurant, collect payments and coordinate pickup. The main gate can still be 1.5–2 km from the hostels.

Campus Runs groups demand by **campus, restaurant cluster and pickup time**. One student can order pizza and another can order biryani from a nearby kitchen. Each has a separate cart, bill and receipt. Swiggy can send one rider for both bags when the route, preparation times and carrying capacity allow.

Students who can wait for a pool pay a lower delivery fee. Students who need certainty can pay for guaranteed delivery. The business question is whether sharing the round trip makes smaller orders viable on a route like Sardarpura to IIT Jodhpur.

## User journey

Each student chooses dishes from one restaurant, selects a pickup and sees both totals before submitting. Here is the journey for **an ₹89 pizza at 6 pm**.

![For a 6 pm pickup, the ₹89 pizza costs ₹109 if the pool confirms or ₹289 guaranteed. If the pool falls short at 4 pm, the student can switch, rebook or pay nothing.](docs/diagrams/user-journey.svg)

If guaranteed delivery is unavailable, the student can edit the cart or choose another pickup. A replacement after a pool cancellation restores the cart, checks current prices and availability, and requires the student to confirm again. The new order links to the cancelled receipt. Only one replacement can succeed. Students can still choose a later eligible pool after the 30-minute same-slot window closes.

## Pricing and confirmation

Fees depend on the one-way road distance from the restaurant cluster to campus. **There is no individual order minimum.**

| At the default 25 km | Pooled | Guaranteed |
| --- | --- | --- |
| Delivery fee | ₹20 | ₹200 |
| Total for an ₹89 pizza | ₹109 | ₹289 |
| Booking closes | 120 minutes before pickup | 90 minutes before pickup |
| When the student pays | When pooled food reaches ₹2,000 | At checkout after eligibility checks |
| If the pool falls short | Cancelled at no charge | Remains confirmed at the quoted fee |

The [pricing function](server/operations.ts) charges ₹50 for the first 10 km of guaranteed delivery and ₹10 per additional kilometre. Pooled delivery costs 10% of that fee, with a ₹10 floor. The pool target is ten times the guaranteed fee. The server rounds prices to the nearest paise.

Only submitted pooled food subtotals count towards the target. Delivery charges and guaranteed orders contribute nothing to it. A single pooled order can meet the target. Later batching never changes the delivery fee.

**Pool Confidence** helps a student decide whether to wait. With insufficient history, the app shows only progress and time remaining. In **Demo controls → Pool Confidence**, choose a simulated busy, typical or quiet scenario. Tap the likelihood row to inspect the inputs. The estimate uses similar-slot fulfilment and demand, weekday, pickup time, current food value, time left and recent ordering activity. It never triggers confirmation. Guaranteed checkout and receipts omit pool details.

[Back to index](#index)

## Run locally

Use **Node.js 22.20 or a later 22.x release** and **npm 10**. The repository includes the menu and photos. You can run both Fridays without a Swiggy account, API key, database or private snapshot.

From the repository root, install dependencies, build the client and start the server.

```sh
npm ci
npm run build
npm start
```

1. Open [http://127.0.0.1:5173](http://127.0.0.1:5173/). The [health check](http://127.0.0.1:5173/healthz) should return `OK`.
2. Choose **Demo controls → Start Friday walkthrough**. Check that the clock reads 3:30 pm IST on 25 December 2026.
3. Follow the [two-Friday walkthrough](#competition-walkthrough). Switch between A and B using the student selector at the top right.

Stop the server with **Ctrl+C**. If port 5173 is occupied, run `PORT=5257 npm start` in a POSIX shell and open [port 5257](http://127.0.0.1:5257/).

### Development mode

After `npm ci`, choose one command below. Express and Vite share a port. Stop the production server first if it is using that port.

| Command | What the app loads |
| --- | --- |
| `npm run dev` | Local snapshot when present, otherwise the bundled menu on a fresh checkout |
| `CATALOGUE=offline npm run dev` | The saved menu and prices used in the recording |
| `CATALOGUE=demo npm run dev` | Fictional fixtures with different dishes and totals |

The environment variable examples use POSIX syntax. In PowerShell, set the variable first, for example `$env:CATALOGUE = "offline"`, then run `npm run dev`.

## Tech stack

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Student and operations views | React 19, TypeScript, CSS, GSAP, Lucide | Discovery, checkout, animated progress, receipts and trip views |
| Application server | Node.js 22, Express 5, tsx | JSON API, session cookies, simulation clock and static files |
| Business rules | TypeScript and in-memory state | Quotes, stock checks, pooled confirmation, recovery and trip planning |
| Menu import | Swiggy Food MCP, MCP TypeScript SDK, OAuth | Read-only restaurant and dish discovery before the demo |
| Build and hosting | Vite 8, esbuild, Render | Client build, optional standalone package and hosted demo |
| Tests | Vitest, Supertest, Playwright | Business rules, API behaviour and desktop and mobile journeys |

## Architecture

The prototype runs as **one Express service**. It serves the React client, the saved catalogue photos and the API. Catalogue preparation is a separate step that can be skipped when running the repository.

![Swiggy Food MCP supplies a saved catalogue before the demo. During the demo, React calls Express, which manages orders, Pool Confidence and trips in memory.](docs/diagrams/architecture.svg)

### What happens when a student checks out

1. **Build a quote.** The [React client](client/main.tsx) saves the cart through `PUT /api/cart`. The [checkout view](client/checkout.tsx) compares server quotes for eligible pickup times and modes.
2. **Validate the order.** [Express](server/api.ts) maps the browser’s `campus` cookie to a [Run](server/run.ts). On `POST /api/orders`, the server checks the quote again, rejects stale prices and returns the original order for an identical retry.
3. **Update the pool.** The server records the order and checks the food total. Each request also checks the simulation clock, so a cutoff can cancel a pending pool. [Pool Confidence](server/confidence.ts) is calculated separately.
4. **Refresh both views.** Visible tabs poll `GET /api/state` every 1.8 seconds. An unchanged revision returns HTTP 204. Tabs in the same browser profile share the simulation, while each tab remembers its selected student. A server restart clears all sessions.
5. **Plan fulfilment.** The [trip planner](server/operations.ts) groups eligible confirmed orders and calculates contribution. The [operations view](client/operations.tsx) displays costs and lets presenters adjust assumptions.

The client and server share [TypeScript types](shared/types.ts) and [IST calendar helpers](shared/calendar.ts). The student selector is a demo control. Payments, stock, restaurant participation, kitchen acceptance, rider dispatch and fulfilment are simulated. No real orders are placed.

[Back to index](#index)

## Competition walkthrough

In the [hosted demo](https://campusruns.onrender.com/) or the local production build, choose **Demo controls → Start Friday walkthrough**. The clock pauses at **3:30 pm IST on Friday, 25 December 2026**. Start as Student A and use the top-right selector to switch students. The order IDs below assume no extra submissions.

### Friday, 25 December 2026 · Collect at 6 pm

1. As **A**, add **Cheese & Herb Pizza** at La Pino'z Pizza. Select **Checkout**. The 6 pm pickup shows two students, ₹1,731 of ₹2,000 pooled and ₹269 to go with 30 minutes left. Tap the simulated high likelihood for details. Compare ₹109 pooled with ₹289 guaranteed.
2. Keep pooled and choose **Place order · ₹109**. CR1004 takes the food pool to ₹1,820. The charge stays at ₹0 pending confirmation.
3. Switch to **B** and add the single **Veg Biryani** at Shree Kissan Bhojnalay. Choose **Checkout → Place order · ₹200**. CR1005 takes pooled food to exactly ₹2,000. All four orders confirm immediately.
4. Open **Run fulfilment → Pooled cutoff**. At 4 pm one rider has four bags across two kitchens. The illustrative contribution is ₹280 for this four-order trip. Choose **Pickup time → Student A · CR1004** to show the ready receipt and ₹109 payment.

### Friday, 1 January 2027 · Collect at 6 pm

5. As **A**, use **Demo controls → Next Friday**. Add the same pizza and book pooled at 6 pm. CR1006 takes the pool from ₹1,011 to ₹1,100.
6. Switch to **B**. Add **Deluxe Thali** from Shree Kissan Bhojnalay. Choose **Checkout → Guaranteed delivery → Place order · ₹380**. CR1007 confirms for ₹180 food plus ₹200 delivery. The pool stays at ₹1,100.
7. Choose **Run fulfilment → Pooled cutoff**. At 4 pm the pool misses by ₹900. B's guaranteed order remains assigned. Open **Student A · CR1006** to show ₹0 charged and the recovery options.
8. **Recorded ending** — Select **Choose another pooled slot** and keep **8 pm on 1 January**. Review ₹89 for the pizza plus ₹20 delivery. Select **Confirm replacement · ₹109**. CR1008 links back to CR1006 and waits for the new pool to confirm. The student has paid ₹0 so far. The 8 pm pool closes at 6 pm.

### Other recovery paths

Try these from CR1006 before submitting a replacement. Only one replacement can succeed. Restart the Friday walkthrough to try another ending after confirmation.

| Choice | What to check |
| --- | --- |
| Keep the 6 pm pickup | Select **Switch to guaranteed delivery**. Review the ₹200 fee and ₹289 total. **Demo controls → Recovery midpoint** moves to 4:15 pm with 15 minutes left. **Confirm replacement · ₹289** creates a new confirmed order if stock and capacity allow. The two guarantees can share one trip. |
| Try a later pool after 4:30 pm | **Demo controls → Guaranteed cutoff** closes the same-slot switch exactly at 4:30 pm. **Choose another pooled slot** remains available. Select **Friday, 8 Jan → 6 pm** to see the pizza change from ₹89 to ₹99. With ₹20 delivery, the new total is ₹119, payable only if that pool confirms. |
| Do nothing | Leave the receipt. The pizza stays cancelled at ₹0 and B’s thali stays confirmed. |

For an unavailable-item example, include Sweet Corn Pizza Regular in the original basket and choose 8 January at 6 pm. Edit the restored cart before confirming.

<details>
<summary>Pickup calendar, demo clock and extra simulated orders</summary>

- The calendar covers today and the next 14 days in IST. Pickups run at 2 am, 6 am, 10 am, noon, 2 pm, 4 pm, 6 pm, 8 pm and 10 pm. Pooled booking closes 120 minutes before pickup and guaranteed booking closes 90 minutes before. Checkout defaults to the next open pool. Earlier guaranteed-only slots remain selectable while eligible.
- The server checks current IST on requests and background polls. Jumping to an event pauses the demo clock. **Reset demo** clears orders and returns to current IST as Student A. **Start Friday walkthrough** clears both carts and orders and starts the recorded scenario.
- Two simulated group orders populate the first open pool and one populates the next Friday at 6 pm. **Run fulfilment → Add demo pooled order** lets you explore other outcomes. Skip this during the walkthrough to preserve the recorded totals and order IDs.

</details>

## Trips and illustrative economics

A **slot** is a pickup time. A **pool** groups food for a campus, cluster and slot. A **trip** is one rider’s route with a set of confirmed orders. One pool can require several trips, and a guaranteed order can share a trip with a confirmed pool.

**Run fulfilment → Custom run** clears the current simulation and starts a new one. You can adjust the [defaults](server/operations.ts) for distance, bags per rider, food contribution rate, round-trip payout and exception costs.

- Two guaranteed spaces are available per slot. The first seeded slot in live-clock mode has one to demonstrate contention. Rider capacity defaults to ten bags, with one labelled bag per order. Provisional trips become assigned at the pooled cutoff. The planner places confirmed pooled bags first, then adds compatible guaranteed bags in booking order. Late guarantees can use space or start another trip. Sharing never alters a booked charge.
- The route check assumes the same corridor, at most 3 km between the outermost stops, 20 minutes of parallel prep, 1.5 minutes per road km, four extra minutes per km between stops, three minutes per kitchen and a 75-minute quality window. Stops and timings are simulated. These are feasibility checks for a demonstration, without live mapping, load measurements or dispatch.
- Contribution equals 20% of confirmed food plus retained fees less one ₹200 round-trip payout per rider and any exception costs. The payout is illustrative for 25–30 km. Adjust it for other routes. Campus staffing and gate-to-student distribution are excluded. Until assignment, the panel estimates costs from planned manifests.

| One trip at 25 km | Food | Fees | Net food | Payout | Contribution |
| --- | ---: | ---: | ---: | ---: | ---: |
| 10 pooled orders | ₹2,000 | ₹200 | ₹400 | ₹200 | +₹400 |
| 1 guarantee | ₹250 | ₹200 | ₹50 | ₹200 | +₹50 |
| 2 guarantees | ₹500 | ₹400 | ₹100 | ₹200 | +₹300 |
| 25 Dec demo, 4 pooled orders | ₹2,000 | ₹80 | ₹400 | ₹200 | +₹280 |

The four-order demo and ten-order example both reach ₹2,000 in food. Six additional ₹20 delivery fees explain the ₹120 difference in contribution when all bags fit on one trip.

### What the pilot still needs to test

The ₹2,000 target follows the 25 km pricing rule. The team’s observations about restaurant minimums do not establish a break-even point. Real demand, preparation times, carrying capacity and handoff costs still need field testing. Seed orders are synthetic. Hostel-area pickup requires institute approval, with the main gate as a possible fallback.

[Back to index](#index)

## Swiggy Food MCP

The [importer](scripts/import.ts) used `search_restaurants` and restaurant-specific `search_menu` calls to find dishes in Sardarpura. The [packaging script](scripts/pack.ts) keeps display fields and verified photos, excluding credentials, private discovery data and upstream IDs.

The hosted app loads **36 dishes from eight restaurants** from [the bundled catalogue](offline/offline.json). In-app search filters those saved results. A fetch date tells you when a menu was collected. Current stock, participation and prices are simulated.

Keep `catalogue.local.json`, `.catalogue/` and sign-in credentials out of Git. The instructions below are only needed to inspect or update the catalogue.

<details>
<summary>Catalogue sources and verified MCP calls</summary>

**Verified 19 December 2026, IST**. The [Builders Club index](https://mcp.swiggy.com/builders/llms.txt) listed 20 Food tools. Anonymous initialization returned HTTP 401. OAuth, authenticated tool listing, `search_restaurants` and outlet-scoped `search_menu` succeeded. The live `get_restaurant_menu` schema required a saved address ID despite the coordinate option in the reference. The importer skipped that call. No saved address or other account data was requested.

**Expanded 21 December 2026, IST**. Authenticated restaurant and dish searches succeeded again. Seven open outlets supplied current selections — La Pino'z Pizza (6), Shadab's Kebabs (5), Frozen Monkey (6), KFC (4), Roadster Meal Cafe (4), Rominus Pizza And Burger (4) and Burger Farm (4). All eight outlets are within 1.2 km of the Sardarpura discovery point. Shree Kissan Bhojnalay was closed during this search. Its three dishes retain the 19 December source date from the earlier open-outlet check. The refreshed photos matched the original outlet, dish IDs, names and prices. These are menu snapshots and do not indicate live availability.

For each selected dish the importer verified numeric prices against displayed INR labels, normalized prices to paise and excluded required customizations. The two seed items are ₹89 and ₹180. Photos come from the image URLs on the matching dish results. The offline package verifies the cached files against their content hashes.

The fictional fixture menu uses Blue City Pizza’s Margherita and The Biryani Pot’s Veg Biryani, then Chicken Biryani for the guarantee. Fixture totals are ₹209 pooled, ₹389 guaranteed, ₹419 for chicken and ₹219 for the later price-change example.

</details>

<details>
<summary>Refresh or expand the private catalogue</summary>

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

**Expanding the private catalogue**

Run `npm run catalogue:expand` to sign in and discover more Sardarpura outlets. The reader saves filtered restaurant and menu fields to the ignored `.catalogue/discovery.json` as results arrive. Use `find <query>` and `read <outletID> <query>` in the importer to add candidates. Use `exit` when finished. The importer never saves the sign-in token.

Run `npm run catalogue:choose` to list eligible dishes. To build a snapshot pass one comma-separated argument per outlet, with its ID followed by at least three dish IDs. Keep the two walkthrough restaurants first, with the recorded dishes first in their menus. For an off-hours photo refresh, use `keep:<outletID>` in place of a list to retain a previously verified open menu and its fetch date. This requires a match on all prior dish IDs, names and prices. Each price must match its displayed INR label. Only exact dish matches from the same outlet are eligible for photo caching. The importer downloads supported image formats from approved hosts without OAuth credentials. The local server serves only photos referenced in the active snapshot and the Swiggy attribution logo. Restart the dev server after changing the snapshot.

</details>

## Tests and deployment

| Command | What it checks |
| --- | --- |
| `npm test` | Vitest and Supertest checks for pricing, order transitions, API requests, catalogue validation and mocked sign-in |
| `npm run build` | TypeScript checks and the Vite production build |
| `npm run test:e2e` | Playwright tests in installed Google Chrome, including desktop and mobile checkouts, cutoff races and recovery |
| `npx playwright test tests/integration.spec.ts` | Browser and API agreement on cart edits, receipts, capacity, resets and trip assignment |

The browser tests start a separate server on port 5198. They require no Swiggy account. To regenerate the eight presentation screenshots, build first, run `npx playwright test -g "competition walkthrough"` and copy `test-results/competition/*.png` to `presentation/screenshots/`.

<details>
<summary>Deploy on Render or create a standalone package</summary>

**Render deployment**

The existing web service uses the private CampusRuns repository, branch `main`, with the repository root as working directory. Use Node 22, build command `npm ci --include=dev && npm run build` and start command `npm start`. Render supplies the port. The app reads only `offline/offline.json` and `offline/menu-images/` for its catalogue. No Swiggy login, tokens, redirects or outbound menu requests are used in production. Missing catalogue files stop startup. Check `/healthz` and verify that all dishes have photos on the home screen. Sessions reset on deploy.

To change the menu, generate a new package as below, then replace only `offline/offline.json` and `offline/menu-images/` with the generated `offline.json` and `menu-images/`. Review the changed files and remove any unused images. Run `npm run build` and `RENDER_PACKAGE=. npx playwright test` before pushing. These tests launch the production server and run both phone and desktop walkthroughs with external requests blocked.

**Standalone package**

Run `npm run render:pack` locally after verifying the catalogue. It prints a new folder under `.render-private/`. Missing dish photos stop packaging so the last successful build stays usable. The standalone package contains the compiled client and Express server, a display-only menu and the selected offline images. It omits the MCP SDK, import scripts, discovery files, external photo URLs, credentials and upstream IDs. No Swiggy sign-in or runtime catalogue requests are required. No external host receives the build when this command runs.

From the repository root use `RENDER_PACKAGE=.render-private/<printed-folder> npx playwright test` to check the standalone package with outside requests blocked. To rehearse, run `npm start` from the printed folder on a free port. The standalone server binds loopback locally and uses the host-provided PORT on Render.

The standalone package is optional. The existing service builds the app directly from source and uses the same display files.

</details>

[Back to index](#index)
