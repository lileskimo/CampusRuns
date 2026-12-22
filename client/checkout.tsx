import { useContext, createContext, useEffect, useRef } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { Users, ShieldCheck, Minus, Plus, ArrowRight } from "lucide-react";
import type { State, Item, Mode, Order, Quote, Summary } from "../shared/types";
import {
  Back,
  Progress,
  modeLabel,
  stamp,
  time,
  money,
  motion,
  remainingTime,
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
            <h3>
              {order.status === "Cancelled" ? "Original quote" : "Order total"}
            </h3>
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
    // Preserve a chosen mode while it is still bookable.
    if (quote && !quote[mode].reason) return { quote, mode };
  }
  const quote =
    quotes.find(
      (x) =>
        x.slotId === cart.slotId && (!x.pooled.reason || !x.guaranteed.reason),
    ) ??
    quotes.find((x) => !x.pooled.reason) ??
    quotes.find((x) => !x.guaranteed.reason);
  return { quote, mode: quote?.pooled.reason ? "guaranteed" : "pooled" };
}
function poolExplanation(s: Summary, q: Quote) {
  const cutoff = time(s.pooledCutoffAt);
  if (s.pooledStatus === "Cancelled")
    return "This pool missed the food minimum at cutoff.";
  if (s.pooledStatus !== "Pooling")
    return q.pooled.reason
      ? "This pool has confirmed."
      : `This run is confirmed. Order by ${cutoff}.`;
  if (
    !q.pooled.reason &&
    s.pooledSubtotalPaise + q.subtotal >= s.pooledMinimumPaise
  )
    return `Your pooled order would confirm this run. Order by ${cutoff}.`;
  return `Confirms when pooled food reaches ${money(s.pooledMinimumPaise)} by ${cutoff}. If the pool falls short, your order is cancelled at no charge.`;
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
  const sameSlot = original?.slotId === s.id;
  const menu = "menu/" + s.id + "/" + restaurant.id + "/" + draft + "/" + mode;
  function pick(t: Summary) {
    const quote = quotes.find((x) => x.slotId === t.id)!;
    if (original)
      return choose(t.id === original.slotId ? "guaranteed" : "pooled", t);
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
    <div className="stack checkout" ref={ref}>
      {original ? (
        <Back to={"receipt/" + draft} label={"Order " + draft} />
      ) : (
        <Back to={menu} label="Menu" />
      )}
      <h1>{original ? "Review replacement" : "Checkout"}</h1>
      {original && (
        <div className="note">
          Replacing {original.id} · Original order cancelled at no charge.{" "}
          {changed && "Item prices changed. "}
          {original.total !== option.total && (
            <b>
              Original quote {money(original.total)} · New total{" "}
              {money(option.total)}
            </b>
          )}
          {sameSlot && !option.reason && (
            <div className="deadline">
              Same pickup · {remainingTime(state.now, s.guaranteedCutoffAt)} ·
              Closes at {time(s.guaranteedCutoffAt)}
            </div>
          )}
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
            <small className="distance">
              {s.cluster} → {s.campusName} · {s.deliveryPricing.distanceKm} km ·
              No order minimum
            </small>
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
            original={original}
            mode={mode}
            onPick={pick}
          />
        </section>
        <section className="stack">
          {mode === "pooled" ? (
            <Progress key={s.id} s={s} now={state.now} checkout />
          ) : (
            <h2>Delivery options</h2>
          )}
          <fieldset aria-label="Delivery options" className="stack small">
            {(["pooled", "guaranteed"] as const).map((m) => {
              const pooled = m === "pooled",
                opt = q[m],
                next = nextFor(m);
              if (original && !sameSlot && !pooled) return null;
              if (original && sameSlot && pooled)
                return next ? (
                  <a
                    key={m}
                    className="link"
                    href={"#checkout/" + next.slotId + "/" + draft + "/pooled"}
                  >
                    Try pooled on{" "}
                    {stamp(state.slots.find((x) => x.id === next.slotId)!)} ·{" "}
                    {money(next.pooled.total)}
                  </a>
                ) : null;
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
                    {pooled ? (
                      mode === "pooled" && <p>{poolExplanation(s, q)}</p>
                    ) : (
                      <p>
                        Pay in full now. Your pickup is secured even if you’re
                        the only order. Book by {time(s.guaranteedCutoffAt)}.
                      </p>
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
                  {!original && opt.reason && !next && m === "guaranteed" && (
                    <small>
                      No later guaranteed pickup available for these items.
                    </small>
                  )}
                </div>
              );
            })}
          </fieldset>
          <div className="dock">
            {!option.reason && (
              <small className="payment">
                {mode === "guaranteed" || s.pooledStatus === "Confirmed"
                  ? "Pay " + money(option.total) + " now"
                  : "Pay only if the pool confirms"}{" "}
                · Simulated payment
              </small>
            )}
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
