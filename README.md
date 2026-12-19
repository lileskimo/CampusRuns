# Campus Runs | IIT Jodhpur

Private Food for Thought 2.0 prototype. Submission deadline 22 December 2026. Keep the repository, recording and app private pending Swiggy approval. No public deployment or remote is configured.

## Run locally

Use Node 22.20 or newer compatible Node 22 and npm 10. From this directory run

```sh
npm ci
npm run dev
```

Open **http://127.0.0.1:5173** and choose **Demo controls → Reset demo**. Express and Vite share one loopback listener. No internet, credentials or external services are needed after installation in demo mode. For a production-style local rehearsal use `npm run build` and then `npm start` with the dev server stopped. Set `PORT` to change the port.

- Use the student button at top right to switch identities. Two tabs on the same origin share the simulation via a browser session cookie. Each tab can select its own student. Independent browser profiles get separate simulations. The identity selector is for demonstration only.
- The clock advances only on named jumps. Run fulfilment has day and time selectors and shortcuts to each student’s receipt. The footer controls work from any screen. Reset returns to A at 3:30 pm IST on 8 January with fresh carts, order IDs, capacity and manifests. A server restart also clears sessions.
- Browse dishes directly on the home screen or open a restaurant menu. Checkout shows the pickup day, available times, pooled progress and both delivery choices. Changing the selection re-quotes the cart. Prices and stock can vary by pickup.
- The simulation covers 8–22 January 2027 inclusive. Every day has nine pickups in IST — 2 am, 6 am, 10 am, noon, 2 pm, 4 pm, 6 pm, 8 pm and 10 pm. The pooled cutoff is two hours before each pickup and guaranteed booking closes 90 minutes before. The 6 pm recording slot closes at 4 pm for pooled orders and 4:30 pm for guaranteed orders. The 2 am slot closes at midnight and 12:30 am respectively.
- The demo minimum is four independent pooled orders per slot. There are two guaranteed spaces per pickup except at 6 pm on 8 Jan, which has one to demonstrate a capacity race. A confirmed pooled trip has room for up to five bags. At cutoff, existing guarantees can use spare space at a matching restaurant stop. Later guarantees travel separately.
- The recording uses the 6 pm slots on 8, 15 and 22 Jan. Other slots start empty. To try successful pooling on another day, open **Run fulfilment**, select the day and time, then use **Add demo pooled order** to simulate extra students before cutoff. Each click creates one labelled bag. Skip this control during the scripted walkthrough.
- One restaurant per cart and one active order per student per pickup slot. Orders, item snapshots, reservations, editable drafts, quote validation and cutoff logic live in `server/run.ts`. The API uses integer paise and ISO timestamps. Checkout, restaurant participation, stock, pricing and campus delivery are simulated. No charge or real fulfilment occurs.

## Recording script | about 105 seconds

Use 1440 × 900 at 100% zoom. Start with one reset. The IDs below assume no other submissions. Select the day and time at checkout after choosing your food. The initial 6 pm slot is selected by default.

| Elapsed | Clicks and expected results |
| --- | --- |
| 0–12 s | Show the IIT Jodhpur home screen with the two restaurants and their dishes. Explain the existing city bulk-order workaround and independent campus checkout. |
| 12–30 s | Student A → **Blue City Pizza** → **Add** Margherita → **Checkout** → **8 Jan, 6 pm**. Show 2 of 4, the proposed hostel pickup and ₹214 pooled vs ₹338 guaranteed. Keep pooled → **Place order**. CR1004 waits at 3/4. |
| 30–45 s | Top-right student button → **Student B** → **The Biryani Pot** → Add Veg Biryani → Checkout → **8 Jan, 6 pm** → Place order. CR1005 confirms the pool at 4/4. |
| 45–65 s | **Run fulfilment → Pooled cutoff**. Show one trip with CR1001 + CR1004 at Blue City Pizza and CR1002 + CR1005 at The Biryani Pot, then IIT Jodhpur. **Pickup time → Student A · CR1004** opens a ready receipt. |
| 65–78 s | **Demo controls → Next Friday**. As A add Margherita from the home screen → Checkout → **15 Jan, 6 pm** → Place order. CR1006 brings the pool to 2/4. |
| 78–90 s | Switch to B → The Biryani Pot → Add Chicken Biryani → Checkout → **15 Jan, 6 pm** → **Guaranteed delivery** → **Place order · ₹368**. Show CR1007 and unchanged 2/4. **Run fulfilment → Pooled cutoff** shows A cancelled and B confirmed with one dedicated bag. |
| 90–110 s | **Student A · CR1006 → Switch to guaranteed delivery** previews ₹338 for 15 Jan. Do not confirm. Use **Order CR1006** at top left → **Choose another pooled slot**. The earliest alternative is 8 pm that evening. Open **Pickup day**, choose **22 Jan**, then **6 pm**. Review ₹189 → ₹199 plus ₹25. **Confirm replacement · ₹224** creates CR1008. **View original** shows the unchanged cancellation and replacement link. |

Optional ending from the original receipt — **Run fulfilment → Pickup time → Student B · CR1007**. B is ready even though the pool failed. Reset before recording again. To test an unavailable item, add Garlic Bread or Raita before recovering to 22 Jan at 6 pm. Remove it or edit the menu before confirming.

## Catalogue and access check

The default **Demo catalogue** uses two fictional Sardarpura outlets. The illustration and dish images are locally bundled, generated artwork. They are illustrative. `server/catalogue.ts` provides the same interface for fixture and snapshot data.

On 19 December 2026 the [Builders Club index](https://mcp.swiggy.com/builders/llms.txt) listed 20 Food tools. The SDK connection to `https://mcp.swiggy.com/food` without credentials returned **HTTP 401** at initialization. OAuth discovery returned **HTTP 200**, local client registration returned **HTTP 201** and the loopback sign-in link redirected to Swiggy with S256 PKCE. Sign-in and authenticated tool listing succeeded. The first import stopped while validating the menu tool schema. No snapshot has been imported. Serviceability, prices and a real clustered pair remain unverified.

**Optional read-only import** — run `npm run catalogue:login` in a local terminal, separately from the app. Use the [Swiggy sign-in flow](https://mcp.swiggy.com/builders/docs/start/authenticate.md) on the same computer.

1. Wait for the sign-in link. Open [localhost:5187/login](http://localhost:5187/login) within 15 minutes. Only enter a phone number and OTP on the official `https://mcp.swiggy.com` page. Review consent for **Local Menu Reader**. Swiggy's `mcp:tools` permission is broad. The importer restricts calls to the read-only restaurant and dish discovery tools below.
2. Return to localhost in the same browser. Close the tab once it shows **Signed in**. Keep the terminal open. Never share the callback URL, OTP or tokens. If consent is declined or the session expires, restart the command. The importer keeps the access token in memory for this run. The prototype has no access to the login session.
3. An existing authorized process can alternatively run `npm run catalogue:import` with `SWIGGY_TOKEN` injected into its environment. Keep credentials out of files and command history.

**Discovery and verification**

1. The reader checks the live schema for each tool independently. It starts with [restaurant search](https://mcp.swiggy.com/builders/docs/reference/food/search_restaurants.md) for pizza near 26.2758, 73.0050. At the prompt use `search biryani` or another food query. Choose two distinct OPEN outlets in the same Jodhpur neighbourhood within 2 km of the discovery point.
2. Use `menu <restaurantID>` for the [restaurant menu](https://mcp.swiggy.com/builders/docs/reference/food/get_restaurant_menu.md). If a compatible full menu is unavailable, `dishes <restaurantID> <query>` uses [dish search](https://mcp.swiggy.com/builders/docs/reference/food/search_menu.md) scoped to that outlet. Only IDs from discovery should be used. No address, cart, order or payment calls are supported.
3. Choose at least three in-stock dishes per restaurant with no required customizations. Check the first dish's displayed base price in INR independently for each outlet. At the prompt type `save ` followed by a JSON array of two objects, each with `query` (restaurant search), `id` (outlet ID string), `items` (ordered array of dish ID strings), and `rupees` (verified first price). Include `dishQueries` (array of strings) if using dish search, or `pages` (array of numbers) for specific full menu pages. For repeat imports set `CATALOGUE_CHOICES` to the same JSON. Type `exit` to cancel without saving.
4. Only a successful import writes the ignored `catalogue.local.json`. Use `CATALOGUE=snapshot npm run dev` to request it. Verify the **Swiggy Food MCP catalogue · fetched [date]** label. Use the first dish at each outlet for the walkthrough, with the displayed prices and names. Reset preserves the loaded catalogue. A missing or invalid snapshot falls back to fixtures. Plain `npm run dev` always uses fixtures.

## Verification

- `npm test` runs Vitest and Supertest domain and API checks plus a loopback sign-in test with mocked OAuth responses. The tests use no Swiggy account.
- `npm run build` type-checks and builds the client.
- `npm run test:e2e` builds, starts a separate local server on port 5198 and uses installed Google Chrome through Playwright. Includes two consecutive desktop recording runs, a reduced-motion mobile run with external requests blocked, independent tabs, cutoff races and isolated production-build cases. Screenshots are ignored under `test-results/`.
- `npx playwright test tests/integration.spec.ts` runs just the browser-to-API checks. They use the same session cookie for Chrome and direct Express reads to compare cart prices, submitted quotes, receipts, capacity and trip assignments. They also cover an in-flight cutoff, competing cart edits, switching students and resetting with an old quote.
- Each tab remembers the last checkout selection per student for the current cart version. The server holds the items, computes prices and checks availability again at submission. Returning to a closed slot requires choosing an available option.
- Co-loading and ineligible-restaurant tests use isolated configurations. The 6 pm pickups on 8, 15 and 22 Jan start at 2/4, 1/4 and 0/4 respectively. A pooled replacement starts pending and will cancel if the minimum is missed.

## Pilot assumptions

The team reports a roughly 25 km city trip and occasional direct orders around ₹2,000 with possible main-gate collection 1.5–2 km from hostels. That amount describes an existing workaround. Pilot viability depends on whether order contribution covers restaurant pickups, travel and handoff. Hostel-area pickup is proposed and subject to institute approval, with the main gate a possible fallback. The anonymous survey is live. No survey results are claimed. Seed orders are synthetic and provide no evidence of demand.
