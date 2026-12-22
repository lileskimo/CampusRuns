import { campusDate } from "../shared/calendar";
import type { Order, Slot, Scenario } from "../shared/types";

// Qualitative, synthetic scenarios only. Profiles stand in for the
// campus/cluster's similar-slot history. No real observations or odds.
export const profiles = {
  launch: null,
  busy: { fulfilment: "strong", demand: "strong" },
  typical: { fulfilment: "mixed", demand: "moderate" },
  quiet: { fulfilment: "weak", demand: "light" },
} as const;

export function confidence(
  s: Slot,
  now: string,
  pool: Order[],
  amount: number,
  scenario: Scenario,
) {
  const history = profiles[scenario];
  if (!history || s.pooledStatus !== "Pooling" || now >= s.pooledCutoffAt)
    return null;
  const minutes = (Date.parse(s.pooledCutoffAt) - Date.parse(now)) / 60000;
  const recent = pool.reduce(
    (sum, o) =>
      !o.studentId.startsWith("seed") &&
      Date.parse(now) - Date.parse(o.createdAt) < 15 * 60000
        ? sum + o.subtotal
        : sum,
    0,
  );
  const friday = new Date(campusDate(s.pickupAt)).getUTCDay() === 5;
  const dinner = [18, 20].includes(
    new Date(Date.parse(s.pickupAt) + 330 * 60000).getUTCHours(),
  );
  const progress = amount / s.pooledMinimumPaise;
  const pace = recent / 15;
  const score =
    (history.fulfilment === "strong"
      ? 2
      : history.fulfilment === "weak"
        ? -2
        : 0) +
    (history.demand === "strong" ? 1 : history.demand === "light" ? -1 : 0) +
    Number(friday) +
    Number(dinner) +
    (progress >= 0.8 ? 2 : progress >= 0.5 ? 0 : -2) +
    (minutes < 10 ? -3 : minutes >= 30 ? 1 : 0) +
    Number(pace * Math.min(minutes, 30) >= s.pooledMinimumPaise - amount);
  return score >= 7 ? "High" : score >= 3 ? "Medium" : "Low";
}
