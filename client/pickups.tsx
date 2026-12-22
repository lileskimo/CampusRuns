import { campusDate } from "../shared/calendar";
import { CalendarDays, Clock3, ChevronDown } from "lucide-react";
import type { Summary, State, Mode, Draft, Order } from "../shared/types";
import { day, date, time, weekday, Pickup, money } from "./bits";

export function PickupPicker({
  state,
  s,
  onPick,
  draft,
  original,
  mode,
}: {
  state: State;
  s: Summary;
  onPick: (slot: Summary) => void;
  draft?: Draft;
  original?: Order;
  mode?: Mode;
}) {
  const { slots, now } = state;
  const today = campusDate(now);
  const selectedDay = campusDate(s.pickupAt);
  const days = new Map<string, Summary[]>();
  for (const slot of slots) {
    const key = campusDate(slot.pickupAt);
    if (draft && key < today && key !== selectedDay) continue;
    if (!days.has(key)) days.set(key, []);
    days.get(key)!.push(slot);
  }
  const times = days.get(selectedDay)!;
  const eligible = (x: Summary) => {
    if (!draft) return true;
    const booking = x.booking[draft.cart.restaurantId];
    if (original)
      return x.id === original.slotId
        ? !booking.guaranteed
        : x.pickupAt > slots.find((t) => t.id === original.slotId)!.pickupAt &&
            !booking.pooled;
    return Object.values(booking).includes("");
  };
  const selectDay = (key: string) => {
    const options = days.get(key)!.filter(eligible);
    const sameTime = options.find((t) => time(t.pickupAt) === time(s.pickupAt));
    const preferred = options.find(
      (t) => !draft || !mode || !t.booking[draft.cart.restaurantId][mode],
    );
    onPick(sameTime ?? preferred ?? options[0]);
  };
  const daySelect = (
    <label className="selectbox">
      <CalendarDays size={17} />
      <select
        aria-label="Pickup day"
        value={selectedDay}
        onChange={(e) => selectDay(e.target.value)}
      >
        {[...days].map(([key, group]) => (
          <option key={key} value={key} disabled={!group.some(eligible)}>
            {key === today ? "Today" : weekday(group[0].pickupAt)},{" "}
            {day(group[0].pickupAt)}
          </option>
        ))}
      </select>
      <ChevronDown size={16} />
    </label>
  );
  if (!draft)
    return (
      <div className="row wrap filters">
        {daySelect}
        <label className="selectbox">
          <Clock3 size={17} />
          <select
            aria-label="Pickup time"
            value={s.id}
            onChange={(e) =>
              onPick(slots.find((x) => x.id === e.target.value)!)
            }
          >
            {times.map((t) => (
              <option key={t.id} value={t.id}>
                {time(t.pickupAt)}
                {t.bags.some((o) =>
                  state.students.some((st) => st.id === o.studentId),
                )
                  ? " · Orders"
                  : ""}
              </option>
            ))}
          </select>
          <ChevronDown size={16} />
        </label>
      </div>
    );
  const quotes = new Map(draft.quotes.map((q) => [q.slotId, q]));
  const available = times.filter((x) => x.guaranteedCutoffAt > now || x === s);
  return (
    <section className="panel pad stack pickup-picker">
      <div className="between wrap">
        <h3>Pickup slot</h3>
        {daySelect}
      </div>
      <div className="slots" role="group" aria-label="Pickup times">
        {available.map((x) => {
          const q = quotes.get(x.id)!;
          const booking = x.booking[draft.cart.restaurantId];
          const label =
            booking.pooled && booking.guaranteed
              ? booking.pooled.includes("already")
                ? "Booked"
                : "Closed"
              : !q.items.length
                ? "Empty cart"
                : q.items.some((item) => !item.available)
                  ? "Edit items"
                  : booking.pooled
                    ? "Guaranteed"
                    : booking.guaranteed || original
                      ? "Pooled only"
                      : mode === "guaranteed"
                        ? "Available"
                        : x.pooledStatus === "Confirmed"
                          ? "Confirmed"
                          : money(x.pooledSubtotalPaise) + " pooled";
          return (
            <button
              type="button"
              key={x.id}
              aria-pressed={s === x}
              disabled={!eligible(x)}
              onClick={() => onPick(x)}
            >
              <b>{time(x.pickupAt)}</b>
              <small>{label}</small>
            </button>
          );
        })}
      </div>
      <div className="stack tiny">
        <b className="row">
          <Clock3 size={16} />
          {date(s)} · {time(s.pickupAt)}
        </b>
        <Pickup s={s} />
      </div>
    </section>
  );
}
