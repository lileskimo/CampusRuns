import { useLayoutEffect, useRef, type ReactNode } from "react";
import {
  MapPin,
  Info,
  TrendingUp,
  Users,
  CalendarDays,
  ChevronLeft,
  X,
  Store,
  GraduationCap,
  ShoppingBag,
} from "lucide-react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import type { Summary, State, Trip, Order, Mode } from "../shared/types";
gsap.registerPlugin(useGSAP);
export const motion = () =>
  !matchMedia("(prefers-reduced-motion: reduce)").matches;
export const money = (p: number) =>
  "₹" +
  (p / 100).toLocaleString("en-IN", {
    minimumFractionDigits: p % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });
export function deliveryPriceLabel(
  rule: Summary["deliveryPricing"],
  mode: Mode,
) {
  return `${money(rule[mode])} for ${rule.distanceKm} km · No order minimum`;
}
export function remainingTime(now: string, end: string) {
  const mins = Math.ceil((Date.parse(end) - Date.parse(now)) / 60000);
  if (mins <= 0) return "Closed";
  if (mins < 60)
    return mins + (mins === 1 ? " minute" : " minutes") + " remaining";
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);
  return (
    [
      days && days + (days === 1 ? " day" : " days"),
      hours % 24 && (hours % 24) + "h",
      mins % 60 && (mins % 60) + "m",
    ]
      .filter(Boolean)
      .join(" ") + " remaining"
  );
}
const formats = new Map<string, Intl.DateTimeFormat>();
function format(v: string, opts: Intl.DateTimeFormatOptions) {
  const key = JSON.stringify(opts);
  if (!formats.has(key))
    formats.set(
      key,
      new Intl.DateTimeFormat("en-IN", { ...opts, timeZone: "Asia/Kolkata" }),
    );
  return formats.get(key)!.format(new Date(v));
}
export const time = (v: string) =>
  format(v, { hour: "numeric", minute: "2-digit", hour12: true })
    .toLowerCase()
    .replace(/\s+/g, " ");
export const day = (v: string) => format(v, { day: "numeric", month: "short" });
export const weekday = (v: string) => format(v, { weekday: "long" });
export const date = (s: Summary) =>
  weekday(s.pickupAt) +
  ", " +
  day(s.pickupAt) +
  " " +
  format(s.pickupAt, { year: "numeric" });
export const stamp = (s: Summary) => day(s.pickupAt) + " · " + time(s.pickupAt);
export const modeLabel = (m: Mode) =>
  m === "pooled" ? "Pooled delivery" : "Guaranteed delivery";
export const status = (o: Order, s: Summary) =>
  o.status === "Ready for pickup"
    ? "Your food is ready for pickup"
    : o.status === "Cancelled"
      ? "Pool cancelled · You weren’t charged."
      : o.deliveryMode === "guaranteed"
        ? "Guaranteed for " + weekday(s.pickupAt) + " at " + time(s.pickupAt)
        : o.status;
export function go(path: string) {
  location.hash = path;
}
export function Back({
  to,
  label = "Campus Runs",
}: {
  to: string;
  label?: string;
}) {
  return (
    <a className="back" href={"#" + to}>
      <ChevronLeft size={17} />
      {label}
    </a>
  );
}
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const opener = document.activeElement;
    const el = ref.current!;
    el.showModal();
    return () => {
      el.close();
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      aria-labelledby="dialogtitle"
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="stack pad">
        <div className="between">
          <h2 id="dialogtitle">{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Progress({
  now,
  s,
  previous,
  receipt = false,
  checkout = false,
}: {
  s: Summary;
  now: string;
  previous?: number;
  receipt?: boolean;
  checkout?: boolean;
}) {
  const amount = s.pooledSubtotalPaise;
  const target = s.pooledMinimumPaise;
  const gap = target - amount;
  const ref = useRef<HTMLDivElement>(null);
  const old = useRef(previous ?? amount);
  useGSAP(
    () => {
      const from = old.current;
      old.current = amount;
      if (!motion() || from === amount) return;
      gsap.fromTo(
        ".fill",
        { scaleX: Math.min(from / target, 1) },
        {
          scaleX: Math.min(amount / target, 1),
          duration: 0.34,
          ease: "power2.out",
        },
      );
      if (from < target && s.pooledStatus === "Confirmed")
        gsap.fromTo(
          ".badge",
          { scale: 1.13 },
          { scale: 1, duration: 0.28, delay: 0.15 },
        );
    },
    {
      scope: ref,
      dependencies: [amount, target, s.pooledStatus],
      revertOnUpdate: true,
    },
  );
  const closed = s.pooledStatus === "Cancelled";
  return (
    <div ref={ref} className="progress">
      <div className="between wrap">
        {checkout ? (
          <h2>Delivery options</h2>
        ) : receipt ? (
          <h3>Pooled food</h3>
        ) : (
          <strong className="time">{time(s.pickupAt)}</strong>
        )}
        <span
          className={
            "badge " +
            (closed ? "red" : s.pooledStatus === "Pooling" ? "" : "green")
          }
        >
          <i />
          {closed ? "Pool cancelled" : s.pooledStatus}
        </span>
      </div>
      <div className="between wrap progressline" aria-live="polite">
        <span>
          <b>
            {money(amount)} / {money(target)}
          </b>{" "}
          pooled
        </span>
        <span className="row muted">
          <Users size={16} aria-hidden />
          {s.studentCount} {s.studentCount === 1 ? "student" : "students"}{" "}
          joined
        </span>
      </div>
      <div
        className="track"
        role="progressbar"
        aria-label="Pooled food value"
        aria-valuemin={0}
        aria-valuenow={Math.min(target, amount) / 100}
        aria-valuemax={target / 100}
        aria-valuetext={money(amount) + " pooled toward " + money(target)}
      >
        <div
          className={
            "fill " + (closed ? "failed" : amount >= target ? "success" : "")
          }
          style={{
            transform: "scaleX(" + Math.min(1, amount / target) + ")",
          }}
        />
      </div>
      <small className="pool-gap">
        {closed
          ? money(gap) + " short at cutoff"
          : gap > 0
            ? money(gap) + " more to confirm"
            : "Threshold reached"}{" "}
        ·{" "}
        {now < s.pooledCutoffAt
          ? remainingTime(now, s.pooledCutoffAt)
          : "Booking closed"}
      </small>
      {s.confidence && (
        <details className={"confidence " + s.confidence}>
          <summary
            aria-label={
              "Pool Confidence · " +
              s.confidence +
              " likelihood of confirmation · Simulated"
            }
          >
            <TrendingUp size={18} />
            <b>{s.confidence} likelihood of confirmation</b>
            <span>Simulated</span>
            <Info size={16} />
          </summary>
          <p role="tooltip">
            <b>Pool Confidence</b> uses simulated fulfilment and demand for
            similar days and pickup times at {s.campusName} and {s.cluster},
            plus pooled food, time left and orders in the last 15 minutes. Only
            reaching {money(target)} in pooled food confirms this pool.
          </p>
        </details>
      )}
    </div>
  );
}
export function Pickup({ s }: { s: Summary }) {
  return (
    <div className="row muted point">
      <MapPin size={16} />
      {s.pickupPoint}
    </div>
  );
}
export function SlotHead({ s }: { s: Summary }) {
  return (
    <div className="stack small">
      <h2 className="row">
        <CalendarDays size={22} className="accent" />
        {date(s)} · {time(s.pickupAt)}
      </h2>
      <Pickup s={s} />
    </div>
  );
}
export function Route({
  trip,
  state,
  s,
}: {
  trip: Trip;
  state: State;
  s: Summary;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      if (motion())
        gsap.from(".stop", {
          opacity: 0,
          y: 7,
          duration: 0.23,
          stagger: 0.14,
          clearProps: "all",
        });
    },
    {
      scope: ref,
      dependencies: [trip.id, trip.orderIds.join()],
      revertOnUpdate: true,
    },
  );
  return (
    <article className="panel pad stack" ref={ref}>
      <div className="between">
        <h3>
          {trip.type} trip · {trip.orderIds.length}{" "}
          {trip.orderIds.length === 1 ? "bag" : "bags"}
        </h3>
        <span className="badge green">{trip.status}</span>
      </div>
      <div>
        {trip.stops.map((stop) => (
          <div key={stop.restaurantId} className="stop">
            <span className="spot">
              <Store size={20} />
            </span>
            <div>
              <b>
                {
                  state.restaurants.find((r) => r.id === stop.restaurantId)
                    ?.name
                }
              </b>
              <small>
                Simulated prep · {s.kitchens[stop.restaurantId].prepMinutes} min
              </small>
              <div className="row wrap">
                {stop.orderIds.map((id) => (
                  <span key={id} className="bag">
                    <ShoppingBag size={13} />
                    {id}
                    {s.bags.find((b) => b.id === id)?.deliveryMode ===
                    "guaranteed"
                      ? " · Guaranteed"
                      : ""}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ))}
        <div className="stop">
          <span className="spot">
            <GraduationCap size={22} />
          </span>
          <div>
            <b>
              {s.campusName} · {time(s.pickupAt)}
            </b>
            <div className="muted">{trip.handoff}</div>
          </div>
        </div>
      </div>
    </article>
  );
}
