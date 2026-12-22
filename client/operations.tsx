import type { Summary, Assumptions } from "../shared/types";
import { money, time } from "./bits";

export function Economics({ s }: { s: Summary }) {
  const e = s.economics;
  return (
    <section className="panel pad stack economics">
      <div className="between wrap">
        <h3>Trip economics</h3>
        <small>Illustrative · All trips</small>
      </div>
      <small>
        {s.cluster} → {s.campusName} · {s.deliveryPricing.distanceKm} km · Up to{" "}
        {s.carryingCapacity} bags per rider
      </small>
      <div className="between">
        <span>Food value</span>
        <b>{money(e.food)}</b>
      </div>
      <div className="between">
        <span>
          Net food contribution ({Number((e.foodRate * 100).toFixed(2))}%)
        </span>
        <b>{money(e.netFood)}</b>
      </div>
      <div className="between">
        <span>Delivery fees retained</span>
        <b>{money(e.fees)}</b>
      </div>
      <div className="between">
        <span>
          Round trips ({s.trips.length} × {money(e.payoutPaise)})
        </span>
        <b>
          {e.payouts > 0 && "−"}
          {money(e.payouts)}
        </b>
      </div>
      <div className="between">
        <span>Exceptions</span>
        <b>
          {e.exceptionPaise > 0 && "−"}
          {money(e.exceptionPaise)}
        </b>
      </div>
      <div className="between ruled">
        <b>Contribution</b>
        <h3 className={e.contribution < 0 ? "warn" : "good"}>
          {e.contribution > 0 ? "+" : e.contribution < 0 ? "−" : ""}
          {money(Math.abs(e.contribution))}
        </h3>
      </div>
      <small>
        Confirmed orders only. Excludes campus staffing and distribution from
        the gate.
      </small>
    </section>
  );
}

export function ScenarioPicker({
  s,
  change,
  busy,
}: {
  s: Summary;
  change: (scenario: string) => void;
  busy: boolean;
}) {
  if (s.pooledStatus !== "Pooling") return null;
  return (
    <label className="scenario between wrap">
      Pool Confidence · {time(s.pickupAt)}
      <select
        aria-label="Simulated history"
        disabled={busy}
        value={s.scenario}
        onChange={(e) => change(e.target.value)}
      >
        <option value="launch">Insufficient history</option>
        <option value="busy">Simulated · Busy</option>
        <option value="typical">Simulated · Typical</option>
        <option value="quiet">Simulated · Quiet</option>
      </select>
    </label>
  );
}

export function CustomDemo({
  s,
  busy,
  start,
}: {
  s: Summary;
  busy: boolean;
  start: (params: Assumptions) => void;
}) {
  const e = s.economics;
  return (
    <details className="panel choice assumptions">
      <summary>Custom run · Adjust assumptions</summary>
      <form
        className="stack small"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          start({
            distanceKm: Number(form.get("km")),
            bagsPerRider: Number(form.get("capacity")),
            foodRate: Number(form.get("rate")) / 100,
            payoutPaise: Math.round(Number(form.get("payout")) * 100),
            exceptionPaise: Math.round(Number(form.get("exceptions")) * 100),
          });
        }}
      >
        <label className="between">
          One-way distance (km)
          <input
            required
            name="km"
            type="number"
            min="0"
            step="0.01"
            defaultValue={s.deliveryPricing.distanceKm}
          />
        </label>
        <label className="between">
          Bags per rider
          <input
            required
            name="capacity"
            type="number"
            min="1"
            defaultValue={s.carryingCapacity}
          />
        </label>
        <label className="between">
          Food contribution (%)
          <input
            required
            name="rate"
            type="number"
            min="0"
            max="100"
            step="0.01"
            defaultValue={Number((e.foodRate * 100).toFixed(2))}
          />
        </label>
        <label className="between">
          Round trip (₹)
          <input
            required
            name="payout"
            type="number"
            min="0"
            step="0.01"
            defaultValue={e.payoutPaise / 100}
          />
        </label>
        <label className="between">
          Exceptions per slot (₹)
          <input
            required
            name="exceptions"
            type="number"
            min="0"
            step="0.01"
            defaultValue={e.exceptionPaise / 100}
          />
        </label>
        <small>
          Starts on 25 Dec and clears both students’ orders and carts. The ₹200
          payout illustrates 25–30 km. Set your own payout for other routes.
        </small>
        <button className="btn outline" disabled={busy}>
          Reset and start custom run
        </button>
      </form>
    </details>
  );
}
