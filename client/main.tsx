import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  Clock3,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Search,
  MapPin,
  SlidersHorizontal,
  ShoppingBag,
  Route as RouteIcon,
  ArrowLeft,
  RotateCcw,
  Users,
  ShieldCheck,
  Info,
  Check,
  CheckCircle2,
  ReceiptText,
  X,
  CircleHelp,
  Utensils,
} from "lucide-react";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/plus-jakarta-sans";
import "./style.css";
import {
  Back,
  Progress,
  SlotHead,
  Modal,
  weekday,
  stamp,
  Pickup,
  Route,
  go,
  time,
  date,
  day,
  money,
  deliveryPriceLabel,
  status,
  modeLabel,
} from "./bits";
import { PickupPicker } from "./pickups";
import { Bill, Qty, Checkout, CartBusy, resumeChoice } from "./checkout";
import type { Item, Mode, State, Order, Quote, Summary } from "../shared/types";

type ResponseState = State & { orderId?: string };
async function request(
  student: string,
  path = "state",
  body?: object,
  previous?: State,
): Promise<ResponseState> {
  const res = await fetch(
    "/api/" + path + "?student=" + student,
    body
      ? {
          method: path === "cart" ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : previous && previous.studentId === student
        ? {
            headers: {
              "X-Campus-Version": [
                previous.generation,
                student,
                previous.revision,
              ].join("/"),
            },
          }
        : {},
  );
  if (res.status === 204 && previous) return previous;
  const json = await res.json();
  if (!res.ok) throw Error(json.error);
  return json;
}
function useCarousel(path: string, filter: string, data?: State) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: true, right: true });
  function updateEdges() {
    const el = ref.current;
    if (!el) return;
    const left = el.scrollLeft < 2;
    const right = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
    setEdges((old) =>
      old.left === left && old.right === right ? old : { left, right },
    );
  }
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.scrollTo({ left: 0, behavior: "instant" });
    const observer = new ResizeObserver(updateEdges);
    observer.observe(el);
    updateEdges();
    return () => observer.disconnect();
  }, [path, data?.studentId, data?.generation, filter]);
  function pageBy(direction: number) {
    const el = ref.current;
    if (!el?.firstElementChild) return;
    const gap = parseFloat(getComputedStyle(el).columnGap);
    const stride = el.firstElementChild.getBoundingClientRect().width + gap;
    const count = Math.max(1, Math.round((el.clientWidth + gap) / stride));
    el.scrollBy({ left: direction * count * stride });
  }
  function buttons(label: string) {
    return (
      <>
        <button
          aria-label={"Previous " + label}
          disabled={edges.left}
          onClick={() => pageBy(-1)}
        >
          <ChevronLeft size={18} />
        </button>
        <button
          aria-label={"More " + label}
          disabled={edges.right}
          onClick={() => pageBy(1)}
        >
          <ChevronRight size={18} />
        </button>
      </>
    );
  }
  return {
    ref,
    onScroll: updateEdges,
    buttons,
    scrollable: !edges.left || !edges.right,
  };
}

function App() {
  const [data, setData] = useState<State>();
  const [filter, setFilter] = useState("");
  const [path, setPath] = useState(location.hash.slice(1));
  const [modal, setModal] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const latest = useRef<State | undefined>(undefined);
  const active = useRef(sessionStorage.student === "B" ? "B" : "A");
  const epoch = useRef(sessionStorage.generation || "");
  const seq = useRef(0);
  const prior = useRef<{ id: string; amount: number } | null>(null);
  const retry = useRef({ quote: "", key: "" });
  const apply = (d: State, force = false) => {
    if (epoch.current && d.generation !== epoch.current) {
      active.current = sessionStorage.student = "A";
      prior.current = null;
      setFilter("");
      retry.current = { quote: "", key: "" };
      setModal("");
      setError("");
      go("home");
    }
    epoch.current = sessionStorage.generation = d.generation;
    if (active.current !== d.studentId) {
      void refresh();
      return;
    }
    latest.current = d;
    setData((prev) =>
      prev &&
      prev.generation === d.generation &&
      prev.studentId === d.studentId &&
      (prev.revision > d.revision || (!force && prev.revision === d.revision))
        ? prev
        : d,
    );
  };
  async function refresh(force = false) {
    const id = ++seq.current;
    try {
      const d = await request(
        active.current,
        "state",
        undefined,
        force ? undefined : latest.current,
      );
      if (id === seq.current) {
        apply(d, force);
        setError((x) => (x.startsWith("Connection") ? "" : x));
      }
    } catch {
      if (id === seq.current) setError("Connection lost. Retrying locally…");
    }
  }
  useEffect(() => {
    const hash = () => {
      if (!location.hash.startsWith("#receipt/")) prior.current = null;
      setPath(location.hash.slice(1));
      setFilter("");
      setModal("");
      setError("");
      window.scrollTo(0, 0);
    };
    const focus = () => void refresh();
    addEventListener("hashchange", hash);
    addEventListener("focus", focus);
    void refresh();
    const poll = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 1800);
    return () => {
      clearInterval(poll);
      removeEventListener("hashchange", hash);
      removeEventListener("focus", focus);
    };
  }, []);
  const venues = useCarousel(path, filter, data);
  const dishes = useCarousel(path, filter, data);
  if (!data)
    return <main role="status">{error || "Loading Campus Runs…"}</main>;
  const state = data;
  const { studentId, slots, orders, restaurants, now, drafts } = state;
  const imported = restaurants.some((r) => r.swiggyRestaurantId || r.imported);
  const [page, id, a, b, c] = path.split("/");
  const current =
    slots.find((t) => now < t.pooledCutoffAt) ??
    slots.find((t) => now < t.guaranteedCutoffAt) ??
    slots.at(-1)!;
  const slot = (id: string) => slots.find((t) => t.id === id);
  const restaurant = (id: string) => restaurants.find((r) => r.id === id);
  const s = slot(id) ?? current;
  const browsing =
    (page === "menu" && id === "browse") ||
    !["menu", "checkout"].includes(page);
  const menuItems = browsing ? state.catalogue : s.menu;
  const draft =
    page === "checkout" ? a : page === "menu" ? b || "cart" : "cart";
  const mode: Mode =
    (page === "checkout" ? b : c) === "guaranteed" ? "guaranteed" : "pooled";
  const d = Object.hasOwn(drafts, draft) ? drafts[draft] : undefined;
  const cart = d?.cart;
  const receipt = orders.find((o) => o.id === id);
  const close = () => setModal("");
  async function mutate(
    route: string,
    body: object,
    then?: (d: ResponseState) => void,
  ) {
    if (busy) return;
    setBusy(true);
    setError("");
    const who = active.current;
    try {
      const send = () =>
        request(who, route, { ...body, generation: state.generation });
      // A dropped order response is safe to replay with the exact same key and quote.
      const res = await send().catch((err) => {
        if (route === "orders" && err instanceof TypeError) return send();
        throw err;
      });
      if (who === active.current) {
        seq.current++;
        apply(res);
        then?.(res);
      }
    } catch (e) {
      setError(
        e instanceof TypeError
          ? "Connection interrupted. Check My Orders before trying again."
          : e instanceof Error
            ? e.message
            : "Please retry.",
      );
      await refresh(true);
    } finally {
      setBusy(false);
    }
  }
  function switchTo(student: string, where = "home") {
    active.current = sessionStorage.student = student;
    setFilter("");
    prior.current = null;
    close();
    setError("");
    setData(undefined);
    go(where);
    void refresh();
  }
  function edit(item: Item, amount: number) {
    if (!cart || !d) return;
    const lines = cart.restaurantId === item.restaurantId ? cart.items : [];
    const n = (lines.find((l) => l.id === item.id)?.quantity ?? 0) + amount;
    const items = lines.filter((l) => l.id !== item.id);
    if (n > 0) items.push({ id: item.id, quantity: n });
    items.sort((x, y) => x.id.localeCompare(y.id));
    void mutate("cart", {
      draft,
      version: d.version,
      cart: {
        slotId: browsing ? "" : s.id,
        restaurantId: item.restaurantId,
        items,
      },
    });
  }
  function submit(q: Quote) {
    const quote = q[mode].quoteId;
    if (retry.current.quote !== quote)
      retry.current = { quote, key: crypto.randomUUID() };
    prior.current = { id: s.id, amount: s.pooledSubtotalPaise };
    void mutate(
      "orders",
      { draft, slotId: s.id, mode, key: retry.current.key, quoteId: quote },
      (res) => go("receipt/" + res.orderId),
    );
  }
  function advance(target: string) {
    void mutate("clock", { target }, () => {
      close();
      if (slots.some((t) => target === t.startAt)) go("home");
    });
  }
  function jumps(focus = current) {
    const next = slots.find(
      (t) =>
        t.startAt > now &&
        day(t.startAt) !== day(now) &&
        weekday(t.pickupAt) === "Friday" &&
        time(t.pickupAt) === "6:00 pm",
    );
    const tomorrow = slots.find(
      (t) =>
        day(t.startAt) !== day(now) &&
        t.startAt > now &&
        time(t.pickupAt) === "6:00 pm",
    );
    return (
      <div className="row wrap jumps">
        {[
          [focus.pooledCutoffAt, "Pooled cutoff"],
          [focus.guaranteedCutoffAt, "Guaranteed cutoff"],
          [focus.pickupAt, "Pickup time"],
          ...(tomorrow && tomorrow !== next
            ? [[tomorrow.startAt, "Next day"]]
            : []),
          ...(next ? [[next.startAt, "Next Friday"]] : []),
        ].map(([target, label]) => (
          <button
            key={target}
            disabled={busy || target <= now}
            onClick={() => advance(target)}
          >
            {label}
            <small>
              {day(target) !== day(now) ? day(target) + " · " : ""}
              {time(target)}
            </small>
          </button>
        ))}
      </div>
    );
  }
  const runLink = (t: Summary) => (
    <a href={"#run/" + t.id} className="row runlink" onClick={close}>
      <RouteIcon size={18} />
      Run fulfilment
      <ChevronRight size={16} />
    </a>
  );
  const clock = (
    <span className="row clock">
      <Clock3 size={16} />
      {weekday(now).slice(0, 3)}, {day(now)} · {time(now)} IST
    </span>
  );
  const reset = (
    <button
      className="link"
      disabled={busy}
      onClick={() => void mutate("reset", {}, () => go("home"))}
    >
      <RotateCcw size={16} />
      Reset demo
    </button>
  );
  function cartLink() {
    const { cart } = drafts.cart;
    if (!cart.items.length) return null;
    const { quote, mode } = resumeChoice(state);
    return (
      <div className="dock home-cart">
        <a
          className="btn primary wide"
          href={"#checkout/" + (quote?.slotId ?? current.id) + "/cart/" + mode}
        >
          <ShoppingBag size={18} />
          Resume cart · {restaurant(cart.restaurantId)?.name}
          <span className="grow" />
          Checkout <ArrowRight size={16} />
        </a>
      </div>
    );
  }
  function home() {
    const closed = slots.every((x) => x.guaranteedCutoffAt <= now);
    const basket = drafts.cart.cart;
    const extended = restaurants.length > 2;
    const q = filter.trim().toLowerCase();
    const matches = state.catalogue.filter((i) =>
      (i.name + " " + restaurant(i.restaurantId)?.name)
        .toLowerCase()
        .includes(q),
    );
    const outlets = restaurants.filter((r) =>
      matches.some((i) => i.restaurantId === r.id),
    );
    return (
      <div className="discovery">
        <div className="between discoverTitle">
          <h1>
            What are you <span>craving?</span>
          </h1>
          <button className="how" onClick={() => setModal("help")}>
            <CircleHelp size={17} />
            How it works
          </button>
        </div>
        <p>Choose food, then schedule pickup at IIT Jodhpur.</p>
        {closed && (
          <div className="panel pad between wrap">
            <b>All demo bookings have closed</b>
            <a href="#orders">My Orders</a>
            {reset}
          </div>
        )}
        {extended && (
          <div className="catalogue-tools between">
            <label className="catalogue-search row">
              <Search size={18} />
              <input
                type="search"
                aria-label="Search dishes or restaurants"
                placeholder="Search dishes or restaurants"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            </label>
            <div className="row paging">
              <small aria-live="polite">
                {outlets.length}{" "}
                {outlets.length === 1 ? "restaurant" : "restaurants"}
              </small>
              {venues.buttons("restaurants")}
            </div>
          </div>
        )}
        <div
          ref={venues.ref}
          onScroll={venues.onScroll}
          className={extended ? "venues expanded" : "venues"}
        >
          {outlets.map((r) => {
            const menu = state.catalogue.filter((i) => i.restaurantId === r.id);
            const cover = menu.find((item) => item.photo)?.photo;
            return (
              <a
                key={r.id}
                href={"#menu/browse/" + r.id}
                className="panel venue"
              >
                {cover ? (
                  <img alt="" src={cover} />
                ) : (
                  <div className="unpictured">
                    <Utensils aria-hidden />
                  </div>
                )}
                <div className="between">
                  <div>
                    <h2>{r.name}</h2>
                    <small className="row">
                      <MapPin size={15} />
                      {imported ? (
                        <span>
                          {r.neighbourhood}, Jodhpur
                          <br />
                          {r.source.split(" · fetched ")[0]} ·{" "}
                          <span className="fetch-date">
                            fetched {r.source.split(" · fetched ")[1]}
                          </span>
                        </span>
                      ) : (
                        r.neighbourhood + ", Jodhpur · " + r.source
                      )}
                    </small>
                  </div>
                  <span className="row menu-link">
                    View menu <ArrowRight size={18} />
                  </span>
                </div>
              </a>
            );
          })}
        </div>
        <div className="between sectiontitle">
          <div className="row paging dish-paging">
            <h2 id="menu-heading">On the menu</h2>
            {dishes.scrollable && dishes.buttons("dishes")}
          </div>
          {runLink(current)}
        </div>
        <div
          className="quick"
          ref={dishes.ref}
          onScroll={dishes.onScroll}
          role="region"
          aria-labelledby="menu-heading"
          tabIndex={dishes.scrollable ? 0 : undefined}
        >
          {!matches.length && (
            <div className="panel pad between wrap">
              <span>No dishes match this search.</span>
              <button className="link" onClick={() => setFilter("")}>
                Clear search
              </button>
            </div>
          )}
          {matches.map((item) => (
            <div className="panel quick-dish" key={item.id}>
              {item.photo ? (
                <img src={item.photo} alt="" />
              ) : (
                <div className="unpictured">
                  <Utensils aria-hidden />
                </div>
              )}
              <div className="grow">
                <small>{restaurant(item.restaurantId)?.name}</small>
                <h3>{item.name}</h3>
                <b>{money(item.pricePaise)}</b>
              </div>
              <Qty
                item={item}
                n={basket.items.find((x) => x.id === item.id)?.quantity ?? 0}
                edit={(i, n) =>
                  basket.items.length && basket.restaurantId !== i.restaurantId
                    ? setModal("switch/" + i.id)
                    : edit(i, n)
                }
              />
            </div>
          ))}
        </div>
        <aside className="campus-note">
          <div>
            <h3>City favourites, every day</h3>
            <p>
              Pickups every 2 hours from 10 am to 10 pm and every 4 hours
              overnight.
            </p>
            <Pickup s={current} />
          </div>
        </aside>
        {cartLink()}
      </div>
    );
  }
  function menu() {
    const r = restaurant(a);
    if (
      !r ||
      !cart ||
      !d ||
      !s.restaurantIds.includes(a) ||
      (draft !== "cart" && cart.restaurantId !== a)
    )
      return missing();
    const other = cart.items.length > 0 && cart.restaurantId !== a;
    const resumed = browsing ? resumeChoice(state) : undefined;
    const q = resumed?.quote ?? d.quotes.find((x) => x.slotId === s.id);
    const selected = resumed?.mode ?? mode;
    const booked = orders.find(
      (o) => o.slotId === s.id && o.status !== "Cancelled",
    );
    return (
      <div className="stack narrow">
        <Back
          to={
            draft === "cart"
              ? "home"
              : "checkout/" + id + "/" + draft + "/" + mode
          }
          label={draft === "cart" ? "Restaurants" : "Replacement"}
        />
        <h1>{r.name}</h1>
        <div className="muted">
          {r.neighbourhood}, Jodhpur · {r.source}
        </div>
        {!browsing && <SlotHead s={s} />}
        {!browsing && booked && (
          <a className="note" href={"#receipt/" + booked.id}>
            Already booked · View {booked.id} →
          </a>
        )}
        <div className="panel dishes">
          {menuItems
            .filter((i) => i.restaurantId === a)
            .map((i) => (
              <div className="dish" key={i.id}>
                <div className="stack small">
                  <h3>
                    {i.veg !== undefined && (
                      <span
                        aria-label={i.veg ? "Vegetarian" : "Non-vegetarian"}
                        className={"veg " + (i.veg ? "" : "non")}
                      />
                    )}{" "}
                    {i.name}
                  </h3>
                  <b>{money(i.pricePaise)}</b>
                  {i.description && <small>{i.description}</small>}
                  {!i.available && (
                    <strong className="warn">
                      Unavailable for this pickup
                    </strong>
                  )}
                </div>
                <div className="food">
                  {i.photo && <img alt="" src={i.photo} />}
                  <Qty
                    item={i}
                    n={cart.items.find((l) => l.id === i.id)?.quantity ?? 0}
                    edit={(item, n) =>
                      other ? setModal("switch/" + i.id) : edit(item, n)
                    }
                  />
                </div>
              </div>
            ))}
        </div>
        {q && !other && q.items.length > 0 ? (
          <div className="dock">
            <a
              href={"#checkout/" + q.slotId + "/" + draft + "/" + selected}
              className="btn primary wide"
            >
              <ShoppingBag size={18} />
              {q.items.reduce((sum, x) => sum + x.quantity, 0)}{" "}
              {q.items.length === 1 && q.items[0].quantity === 1
                ? "item"
                : "items"}{" "}
              · {money(q.subtotal)}
              <span className="grow" />
              {draft === "cart" ? "Checkout" : "Review"}
              <ArrowRight size={18} />
            </a>
          </div>
        ) : (
          cartLink()
        )}
      </div>
    );
  }
  function missing() {
    return (
      <div className="stack narrow">
        <Back to="home" />
        <h2>
          {page === "checkout" ? "No active checkout" : "Order unavailable"}
        </h2>
        <p>
          {page === "checkout"
            ? "If you just placed an order, you’ll find your receipt in My Orders."
            : "Check your selected student or choose another order."}
        </p>
        {cartLink()}
        <a className="btn outline" href="#orders">
          My Orders
        </a>
      </div>
    );
  }
  function history() {
    return (
      <div className="stack narrow">
        <Back to="home" />
        <h1>My Orders</h1>
        {!orders.length && (
          <div className="panel pad stack">
            <h3>No orders yet</h3>
            <a className="btn primary" href="#home">
              Browse food
            </a>
          </div>
        )}
        {orders.map((o) => {
          const t = slot(o.slotId)!;
          return (
            <a
              className="panel pad stack small"
              href={"#receipt/" + o.id}
              key={o.id}
            >
              <div className="between">
                <h3>
                  {restaurant(o.restaurantId)?.name} · {o.id}
                </h3>
                <ChevronRight />
              </div>
              <b className={o.status === "Cancelled" ? "warn" : "good"}>
                {status(o, t)}
              </b>
              <div>
                {date(t)} · {time(t.pickupAt)}
              </div>
              <Pickup s={t} />
              <div className="between ruled">
                <span>
                  {modeLabel(o.deliveryMode)} · {money(o.fee)} fee
                </span>
                <b>{money(o.total)} total</b>
              </div>
            </a>
          );
        })}
        {cartLink()}
      </div>
    );
  }
  function recovery(o: Order) {
    if (o.replacedBy)
      return (
        <a className="btn outline" href={"#receipt/" + o.replacedBy}>
          View replacement · {o.replacedBy}
        </a>
      );
    const draft = drafts[o.id];
    return (
      <section className="stack small">
        <h3>Recover this order</h3>
        {(["pooled", "guaranteed"] as const).map((m) => {
          const label =
            m === "pooled"
              ? "Choose another pooled slot"
              : "Switch to guaranteed delivery";
          const next =
            draft.quotes.find((q) => !q[m].reason) ??
            draft.quotes.find(
              (q) => !slot(q.slotId)!.booking[o.restaurantId][m],
            );
          return next ? (
            <a
              key={m}
              className="choice panel between"
              href={"#checkout/" + next.slotId + "/" + o.id + "/" + m}
            >
              <span>
                <b>{label}</b>
                <small>
                  {stamp(slot(next.slotId)!)} · {money(next[m].fee)} fee ·{" "}
                  {next[m].reason
                    ? "Edit items"
                    : money(next[m].total) + " total"}
                </small>
              </span>
              <ChevronRight size={18} />
            </a>
          ) : (
            <div className="note" key={m}>
              {label} · No eligible pickup remaining.
            </div>
          );
        })}
      </section>
    );
  }
  function detail(o: Order) {
    const t = slot(o.slotId)!;
    const cancelled = o.status === "Cancelled";
    const previous = prior.current?.id === t.id ? prior.current.amount : undefined;
    return (
      <div className="stack">
        <Back to="orders" label="My Orders" />
        <div className="between wrap">
          <h1>Order {o.id}</h1>
          {runLink(t)}
        </div>
        <div className="columns">
          <div className="stack">
            <div className="panel pad stack">
              <h2
                aria-live="polite"
                className={
                  "row " +
                  (cancelled
                    ? "warn"
                    : o.status === "Confirmed" ||
                        o.status === "Ready for pickup"
                      ? "good"
                      : "accent")
                }
              >
                {cancelled ? (
                  <Info />
                ) : o.status === "Waiting for slot confirmation" ? (
                  <Clock3 />
                ) : (
                  <CheckCircle2 />
                )}
                {status(o, t)}
              </h2>
              <div>
                <b>{date(t)}</b>
                <Pickup s={t} />
              </div>
              <Progress key={t.id} s={t} previous={previous} />
              {cancelled ? (
                <p>
                  Your pooled order was cancelled because the pool fell short of{" "}
                  {money(t.pooledMinimumPaise)} in food orders. Guaranteed
                  orders for this time still go ahead.
                </p>
              ) : (
                <small>
                  {o.deliveryMode === "guaranteed"
                    ? "Your guarantee is independent of pooled demand."
                    : o.status === "Waiting for slot confirmation"
                      ? "We’ll confirm by " +
                        time(t.pooledCutoffAt) +
                        " or cancel at no charge."
                      : "Your bag is part of the shared campus trip."}
                </small>
              )}
            </div>
            {cancelled && recovery(o)}
            {o.replacementForOrderId && (
              <a href={"#receipt/" + o.replacementForOrderId} className="link">
                Replaces {o.replacementForOrderId} · View original
              </a>
            )}
          </div>
          <section className="panel pad stack">
            <h3>{restaurant(o.restaurantId)?.name}</h3>
            <Bill order={o} />
            {cancelled && <b>Amount charged · ₹0</b>}
          </section>
        </div>
        <a className="link" href="#home">
          <ArrowLeft size={16} />
          Browse food
        </a>
      </div>
    );
  }
  function presenter() {
    const t = s;
    const demo = t.bags.filter((x) =>
      state.students.some((a) => a.id === x.studentId),
    );
    return (
      <div className="stack runview">
        <Back to="home" />
        <div className="between wrap">
          <h1>Run fulfilment</h1>
          <PickupPicker state={state} s={t} onPick={(x) => go("run/" + x.id)} />
        </div>
        <div className="columns presenter">
          <div className="stack">
            <div className="panel pad stack">
              <h3>
                {date(t)} · {t.campusName}
              </h3>
              <Progress key={t.id} s={t} />
              <small>
                {now >= t.pooledCutoffAt
                  ? "Pool closed"
                  : "Pooled cutoff " + time(t.pooledCutoffAt)}{" "}
                ·{" "}
                {now >= t.guaranteedCutoffAt
                  ? "Guaranteed closed"
                  : t.remaining +
                    " guaranteed " +
                    (t.remaining === 1 ? "space" : "spaces") +
                    " left"}
              </small>
              {demo.map((o) => (
                <button
                  key={o.id}
                  className="between ruled"
                  onClick={() => switchTo(o.studentId, "receipt/" + o.id)}
                >
                  <span className="stack tiny">
                    <b>
                      Student {o.studentId} · {o.id}
                    </b>
                    <small>
                      {modeLabel(o.deliveryMode)} · {o.status}
                    </small>
                  </span>
                  <ChevronRight size={17} />
                </button>
              ))}
            </div>
            <div className="panel pad stack controls">
              <div className="between wrap">
                <b>Demo controls</b>
                {clock}
              </div>
              {jumps(t)}
              <div className="between wrap">
                {now < t.pooledCutoffAt && t.pooledStatus === "Pooling" && (
                  <button
                    className="link"
                    disabled={busy}
                    onClick={() =>
                      void mutate("demo-order", {
                        slotId: t.id,
                        pooledSubtotalPaise: t.pooledSubtotalPaise,
                      })
                    }
                  >
                    <Users size={16} />
                    Add demo pooled order
                  </button>
                )}
                {reset}
              </div>
            </div>
          </div>
          <div className="stack">
            <h2>
              {t.trips.length} {t.trips.length === 1 ? "trip" : "trips"} to
              campus
            </h2>
            {t.trips.map((trip) => (
              <Route key={trip.id} trip={trip} s={t} state={state} />
            ))}
            {!t.trips.length && (
              <div className="panel pad">
                {t.pooledStatus === "Cancelled"
                  ? "No confirmed orders for this pickup."
                  : "Trips appear when orders are confirmed."}
              </div>
            )}
            {now < t.pooledCutoffAt && (
              <small>
                Assignments freeze at the pooled cutoff. A guaranteed bag can
                join a confirmed run with a matching stop and space.
              </small>
            )}
            <a className="link" href="#home">
              View restaurants <ArrowRight size={16} />
            </a>
          </div>
        </div>
      </div>
    );
  }
  const screen = () => {
    if (page === "orders") return history();
    if (page === "receipt") return receipt ? detail(receipt) : missing();
    if (page === "run") return presenter();
    if (page === "menu" && id === "browse") return menu();
    if (!slot(id)) return home();
    if (page === "menu") return menu();
    if (page === "checkout")
      return d?.quotes.length ? (
        <Checkout
          state={state}
          s={s}
          draft={draft}
          mode={mode}
          edit={edit}
          submit={submit}
          busy={busy}
          choose={(m, t = s) => {
            const url = "checkout/" + t.id + "/" + draft + "/" + m;
            window.history.replaceState(null, "", "#" + url);
            setPath(url);
          }}
        />
      ) : (
        missing()
      );
    return home();
  };
  const viewed = page === "receipt" && receipt ? slot(receipt.slotId)! : s;
  const change = menuItems.find((x) => "switch/" + x.id === modal);
  return (
    <>
      <header>
        <nav className="shell between">
          <a href="#home" className="brand">
            <img src="/mark.svg" alt="" />
            Campus Runs
          </a>
          <span className="campus row">
            <MapPin size={18} />
            IIT Jodhpur
          </span>
          <span className="grow" />
          <a className="row my" href="#orders" aria-label="My Orders">
            <ReceiptText size={20} />
            <span>My Orders</span>
          </a>
          <button
            aria-label={"Student " + studentId + " · Switch student"}
            className="profile row"
            onClick={() => setModal("profile")}
          >
            <span className={"avatar " + studentId}>{studentId}</span>
            <span className="profiletext">Student {studentId}</span>
            <ChevronDown size={16} />
          </button>
        </nav>
      </header>
      <main className="shell" key={studentId}>
        {imported && (
          <div className="catalogue-credit">
            <span>
              <img
                alt=""
                width={24}
                height={24}
                src="/catalogue-photos/swiggy-square.jpg"
                onError={(event) => {
                  event.currentTarget.hidden = true;
                }}
              />
              Powered by Swiggy
            </span>
            <small>Menu data only · Participation simulated</small>
          </div>
        )}
        <CartBusy.Provider value={busy}>{screen()}</CartBusy.Provider>
      </main>
      <footer>
        <div className="shell between">
          <small>Prototype · checkout and campus delivery simulated</small>
          <div className="row">
            {clock}
            <button className="btn demo" onClick={() => setModal("demo")}>
              <SlidersHorizontal size={16} />
              Demo controls
            </button>
          </div>
        </div>
      </footer>
      {error && (
        <div role="alert" className="alert between">
          {error}
          <button aria-label="Dismiss" onClick={() => setError("")}>
            <X />
          </button>
        </div>
      )}
      {modal === "profile" && (
        <Modal close={close} title="Switch student">
          {state.students.map((x) => (
            <button
              className="row choice panel"
              key={x.id}
              onClick={() => (x.id === studentId ? close() : switchTo(x.id))}
            >
              <span className={"avatar " + x.id}>{x.id}</span>
              {x.displayName}
              <span className="grow" />
              {x.id === studentId && <Check />}
            </button>
          ))}
          <small>Each student has a separate cart and order history.</small>
        </Modal>
      )}
      {change && (
        <Modal title="Switch restaurants?" close={close}>
          <p>
            This will clear your cart from{" "}
            {restaurant(cart!.restaurantId)?.name} and add {change.name}.
          </p>
          <button
            className="btn primary"
            onClick={() => {
              edit(change, 1);
              close();
            }}
          >
            Clear cart and add
          </button>
          <button className="btn outline" onClick={close}>
            Keep cart
          </button>
        </Modal>
      )}
      {modal === "demo" && (
        <Modal title="Demo controls" close={close}>
          {clock}
          <small>
            {state.simulated
              ? "Demo time is paused. Reset to return to current IST."
              : "Live campus time. Jump to an event to pause the clock there."}
          </small>
          {jumps(viewed)}
          {runLink(viewed)}
          <button className="link" onClick={() => setModal("help")}>
            Try the demo
          </button>
          <button
            className="btn outline"
            disabled={busy}
            onClick={() => void mutate("reset", { walkthrough: true }, () => go("home"))}
          >
            Start Friday walkthrough
          </button>
          {reset}
          <small>
            Starting the walkthrough or resetting clears both students’ carts
            and orders in this browser.
          </small>
        </Modal>
      )}
      {modal === "help" && (
        <Modal title="How it works" close={close}>
          <p>
            Choose food from one restaurant, then pick a day, time and delivery
            option at checkout. Campus pickups run every two hours from 10 am to
            10 pm, then at 2 am and 6 am. Collect your labelled bag at the
            proposed hostel-area pickup.
          </p>
          <p>
            Both fees rise linearly with your food subtotal between{" "}
            {money(current.deliveryPricing.baseThroughPaise)} and{" "}
            {money(current.deliveryPricing.capAtPaise)}. We round to the nearest
            rupee and keep the fee flat outside that range.
          </p>
          <h3 className="row">
            <Users />
            Pooled delivery
          </h3>
          <p>
            {deliveryPriceLabel(current.deliveryPricing, "pooled")}. A trip
            confirms as soon as pooled food orders reach{" "}
            {money(current.pooledMinimumPaise)}, even from one student. Delivery
            fees and guaranteed orders are excluded. If the pool falls short two
            hours before pickup, your order is cancelled at no charge.
          </p>
          <h3 className="row">
            <ShieldCheck />
            Guaranteed delivery
          </h3>
          <p>
            {deliveryPriceLabel(current.deliveryPricing, "guaranteed")}. Booking closes 90 minutes before pickup or when capacity runs out.
            Once confirmed, your pickup is secure regardless of the pool.
          </p>
          <h3>Try the demo</h3>
          <p>For three Friday pickups, choose Start Friday walkthrough in Demo controls.</p>
          <p>
            For {stamp(slot(state.walkthrough.first)!)}, order pizza as A and
            biryani as B, both pooled. Open Run fulfilment to advance to cutoff
            and pickup.
          </p>
          <p>
            For {stamp(slot(state.walkthrough.second)!)}, pool as A and guarantee
            as B. At cutoff, open A’s receipt and try a replacement for{" "}
            {stamp(slot(state.walkthrough.replacement)!)}.
          </p>
          <small>
            Seed orders, pricing and capacity are simulated. IIT Jodhpur · Food
            for Thought 2.0
          </small>
          <button className="btn primary" onClick={close}>
            Got it
          </button>
        </Modal>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
