import { useContext, createContext, useEffect, useRef } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { Users, ShieldCheck, Minus, Plus, ArrowRight } from "lucide-react";
import type { State, Item, Mode, Order, Quote, Summary } from "../shared/types";
import {
  Back,
  modeLabel,
  stamp,
  time,
  money,
  motion,
  pooledPriceLabel,
} from "./bits";
import { PickupPicker } from "./pickups";
export type Edit = (item: Item, amount: number) => void;
export const CartBusy = createContext(false);
export function Qty({ item, n, edit }: { item: Item; n: number; edit: Edit }) {
  const busy = useContext(CartBusy);
  return n ? (
    <div className="qty">
      <button
        aria-label={"Remove one " + item.name}
        disabled={busy}
        onClick={() => edit(item, -1)}
      >
        <Minus size={16} />
      </button>
      {n}
      <button
        aria-label={"Add one " + item.name}
        disabled={busy || !item.available || n >= 99}
        onClick={() => edit(item, 1)}
      >
        <Plus size={16} />
      </button>
    </div>
  ) : (
    <button
      disabled={busy || !item.available}
      aria-label={"Add " + item.name}
      className="add"
      onClick={() => edit(item, 1)}
    >
      {item.available ? (
        <>
          Add <Plus size={15} />
        </>
      ) : (
        "Unavailable"
      )}
    </button>
  );
}
export function Bill({
  order,
  edit,
  original,
}: {
  order: Order | Quote;
  edit?: Edit;
  original?: Order;
}) {
  return (
    <div className="stack">
      {order.items.map((i) => {
        const old = original?.items.find((x) => x.id === i.id);
        return (
          <div className="between" key={i.id}>
            <div>
              <b>{i.name}</b>
              <div className="muted">
                {old && old.pricePaise !== i.pricePaise && (
                  <>
                    <del>{money(old.pricePaise)}</del> →{" "}
                  </>
                )}
                {money(i.pricePaise)} {edit ? "each" : "× " + i.quantity}
                {!i.available && (
                  <strong className="warn"> · Unavailable</strong>
                )}
              </div>
            </div>
            {edit && <Qty item={i} n={i.quantity} edit={edit} />}
            <b>{money(i.pricePaise * i.quantity)}</b>
          </div>
        );
      })}
      <div className="between ruled">
        <span>Subtotal</span>
        <b>{money(order.subtotal)}</b>
      </div>
      {"fee" in order && (
        <>
          <div className="between">
            <span>{modeLabel(order.deliveryMode)}</span>
            <b>{money(order.fee)}</b>
          </div>
          <div className="between ruled">
            <h3>Order total</h3>
            <h3>{money(order.total)}</h3>
          </div>
        </>
      )}
    </div>
  );
}
// Remember navigation only. Never cache prices, capacity or order data here.
// A reset or a different cart version invalidates the saved selection.
export function resumeChoice(state: State) {
  const { cart, quotes, version } = state.drafts.cart;
  const [generation, savedVersion, slotId, mode] = (
    sessionStorage.getItem("checkout-" + state.studentId) ?? ""
  ).split("/");
  if (
    generation === state.generation &&
    savedVersion === String(version) &&
    (mode === "pooled" || mode === "guaranteed")
  ) {
    const quote = quotes.find((x) => x.slotId === slotId);
    // Reopen even a closed selection so the student sees why it changed
    // and explicitly picks a different time or fee.
    if (quote) return { quote, mode };
  }
  const quote =
    quotes.find(
      (x) =>
        x.slotId === cart.slotId && (!x.pooled.reason || !x.guaranteed.reason),
    ) ?? quotes.find((x) => !x.pooled.reason || !x.guaranteed.reason);
  return { quote, mode: quote?.pooled.reason ? "guaranteed" : "pooled" };
}
export function Checkout({
  state,
  s,
  draft,
  mode,
  edit,
  submit,
  busy,
  choose,
}: {
  state: State;
  s: Summary;
  draft: string;
  mode: Mode;
  edit: Edit;
  submit: (q: Quote) => void;
  busy: boolean;
  choose: (mode: Mode, slot?: Summary) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const before = useRef(mode);
  useGSAP(
    () => {
      if (before.current !== mode && motion())
        gsap.from(".chosen, .total", {
          scale: 0.98,
          opacity: 0.75,
          duration: 0.2,
          clearProps: "all",
        });
      before.current = mode;
    },
    { scope: ref, dependencies: [mode], revertOnUpdate: true },
  );
  const { quotes, cart, version } = state.drafts[draft];
  useEffect(() => {
    if (draft === "cart" && cart.items.length) {
      sessionStorage.setItem(
        "checkout-" + state.studentId,
        [state.generation, version, s.id, mode].join("/"),
      );
    }
  }, [
    draft,
    cart.items.length,
    state.studentId,
    state.generation,
    version,
    s.id,
    mode,
  ]);
  const original = state.orders.find((o) => o.id === draft);
  const restaurant = state.restaurants.find((r) => r.id === cart.restaurantId)!;
  const q = quotes.find((x) => x.slotId === s.id)!;
  const option = q[mode];
  const menu = "menu/" + s.id + "/" + restaurant.id + "/" + draft + "/" + mode;
  function pick(t: Summary) {
    const quote = quotes.find((x) => x.slotId === t.id)!;
    const other = mode === "pooled" ? "guaranteed" : "pooled";
    choose(quote[mode].reason && !quote[other].reason ? other : mode, t);
  }
  const nextFor = (m: Mode) =>
    quotes.slice(quotes.indexOf(q) + 1).find((x) => !x[m].reason);
  const changed = q.items.some((i) =>
    (original?.items ?? state.catalogue).some(
      (x) => x.id === i.id && x.pricePaise !== i.pricePaise,
    ),
  );
  return (
    <div className="stack" ref={ref}>
      {original ? (
        <Back to={"receipt/" + draft} label={"Order " + draft} />
      ) : (
        <Back to={menu} label="Menu" />
      )}
      <h1>{original ? "Review replacement" : "Checkout"}</h1>
      {original && (
        <div className="note">
          Replacing {original.id} · Original order cancelled at no charge.{" "}
          {changed
            ? "Prices changed for this pickup. Review the new quote below."
            : ""}
        </div>
      )}
      <div className="columns">
        <section className="stack">
          <div className="panel pad stack">
            <div className="between">
              <h3>{restaurant.name}</h3>
              <a className="link" href={"#" + menu}>
                Edit items
              </a>
            </div>
            {!original && changed && (
              <small className="warn">
                Prices have changed for this pickup. Review the updated total.
              </small>
            )}
            <Bill order={q} edit={edit} original={original} />
            {q.items.length === 0 && (
              <a className="btn outline" href={"#" + menu}>
                Add items
              </a>
            )}
          </div>
          <PickupPicker
            state={state}
            s={s}
            draft={state.drafts[draft]}
            mode={mode}
            onPick={pick}
          />
        </section>
        <section className="stack">
          <h2>Delivery options</h2>
          <small className="poolinfo">
            {s.count} of {s.pooledMinimumOrders} pooled orders · demo minimum ·{" "}
            {s.pooledStatus === "Cancelled" ? "Pool cancelled" : s.pooledStatus}
          </small>
          <fieldset aria-label="Delivery options" className="stack small">
            {(["pooled", "guaranteed"] as const).map((m) => {
              const pooled = m === "pooled",
                opt = q[m],
                next = nextFor(m);
              return (
                <div key={m} className="stack small">
                  <label
                    className={
                      "panel option " +
                      (m === mode ? "chosen " : "") +
                      (opt.reason ? "inactive" : "")
                    }
                  >
                    <div className="row">
                      <input
                        type="radio"
                        name="delivery"
                        checked={mode === m}
                        value={m}
                        disabled={!!opt.reason}
                        onChange={() => choose(m)}
                      />
                      {pooled ? <Users size={20} /> : <ShieldCheck size={20} />}
                      <h3>{modeLabel(m)}</h3>
                    </div>
                    <p>
                      {pooled
                        ? s.pooledStatus === "Confirmed"
                          ? "This run is confirmed. Order by " +
                            time(s.pooledCutoffAt) +
                            "."
                          : "Confirms at " +
                            s.pooledMinimumOrders +
                            " pooled orders by " +
                            time(s.pooledCutoffAt) +
                            ". If the pool falls short, your order is cancelled at no charge."
                        : "Once confirmed, your " +
                          time(s.pickupAt) +
                          " pickup is secured even if the pool falls short. Book by " +
                          time(s.guaranteedCutoffAt) +
                          "."}
                    </p>
                    {pooled && (
                      <small className="fee-rule">
                        {pooledPriceLabel(s.pooledPricing)}
                      </small>
                    )}
                    <div className="between">
                      <span>{money(opt.fee)} delivery fee</span>
                      <b>{money(opt.total)} total</b>
                    </div>
                    {pooled &&
                      !opt.reason &&
                      !q.guaranteed.reason &&
                      opt.fee < q.guaranteed.fee && (
                        <small className="fee-saving">
                          Save {money(q.guaranteed.fee - opt.fee)} vs guaranteed
                        </small>
                      )}
                    {opt.reason && <div className="warn">{opt.reason}</div>}
                  </label>
                  {opt.reason && next && (
                    <a
                      className="link"
                      href={"#checkout/" + next.slotId + "/" + draft + "/" + m}
                    >
                      Try {m} on{" "}
                      {stamp(state.slots.find((x) => x.id === next.slotId)!)} ·{" "}
                      {money(next[m].total)} <ArrowRight size={15} />
                    </a>
                  )}
                  {opt.reason && !next && m === "guaranteed" && (
                    <small>
                      No later guaranteed pickup available for these items.
                    </small>
                  )}
                </div>
              );
            })}
          </fieldset>
          <div className="dock">
            <button
              className="btn primary wide total"
              disabled={busy || !!option.reason}
              onClick={() => submit(q)}
            >
              {original ? "Confirm replacement" : "Place order"} ·{" "}
              {money(option.total)} <ArrowRight size={17} />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
