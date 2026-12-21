import { useLayoutEffect, useRef, type ReactNode } from "react";
import {
  MapPin,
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
  const { basePaise, capPaise } = rule[mode];
  return `${money(basePaise)} up to ${money(rule.baseThroughPaise)}, rising to a ${money(capPaise)} cap at ${money(rule.capAtPaise)}`;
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
      ? "Slot cancelled · You weren’t charged."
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
export function Progress({ s, previous }: { s: Summary; previous?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const old = useRef(previous ?? s.count);
  useGSAP(
    () => {
      const from = old.current;
      old.current = s.count;
      if (!motion() || from === s.count) return;
      gsap.fromTo(
        ".fill",
        { scaleX: Math.min(from / s.pooledMinimumOrders, 1) },
        {
          scaleX: Math.min(s.count / s.pooledMinimumOrders, 1),
          duration: 0.34,
          ease: "power2.out",
        },
      );
      if (from < s.pooledMinimumOrders && s.pooledStatus === "Confirmed")
        gsap.fromTo(
          ".badge",
          { scale: 1.13 },
          { scale: 1, duration: 0.28, delay: 0.15 },
        );
    },
    {
      scope: ref,
      dependencies: [s.count, s.pooledStatus],
      revertOnUpdate: true,
    },
  );
  const closed = s.pooledStatus === "Cancelled";
  return (
    <div ref={ref} className="progress">
      <div className="between">
        <strong className="time">{time(s.pickupAt)}</strong>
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
      <div className="row progressline">
        <Users size={17} />
        <span>
          <b>
            {s.count} of {s.pooledMinimumOrders}
          </b>{" "}
          pooled orders <span className="muted">· demo minimum</span>
        </span>
      </div>
      <div
        className="track"
        role="progressbar"
        aria-label="Pooled orders"
        aria-valuenow={Math.min(s.pooledMinimumOrders, s.count)}
        aria-valuemax={s.pooledMinimumOrders}
      >
        <div
          className={
            "fill " +
            (closed
              ? "failed"
              : s.count >= s.pooledMinimumOrders
                ? "success"
                : "")
          }
          style={{
            transform:
              "scaleX(" + Math.min(1, s.count / s.pooledMinimumOrders) + ")",
          }}
        />
      </div>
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
