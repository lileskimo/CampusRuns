export type Student = { id: string; displayName: string };
export type Restaurant = {
  id: string;
  name: string;
  neighbourhood: string;
  source: string;
  swiggyRestaurantId?: string;
  imported?: boolean;
};
export type Item = {
  id: string;
  restaurantId: string;
  name: string;
  pricePaise: number;
  available: boolean;
  description?: string;
  photo?: string;
  veg?: boolean;
  swiggyItemId?: string;
};
export type Catalogue = { restaurants: Restaurant[]; items: Item[] };
export type Line = { id: string; quantity: number };
export type Cart = { restaurantId: string; items: Line[]; slotId: string };
export type Mode = "pooled" | "guaranteed";
export type Scenario = "launch" | "busy" | "typical" | "quiet";
export type Kitchen = {
  corridor: string;
  positionKm: number;
  prepMinutes: number;
  qualityMinutes: number;
};
export type Assumptions = {
  distanceKm: number;
  bagsPerRider: number;
  foodRate: number;
  payoutPaise: number;
  exceptionPaise: number;
};
export type Slot = {
  id: string;
  campusName: string;
  pickupPoint: string;
  pickupAt: string;
  startAt: string;
  pooledCutoffAt: string;
  pooledMinimumPaise: number;
  cluster: string;
  deliveryPricing: Record<Mode, number> & {
    distanceKm: number;
    threshold: number;
  };
  kitchens: Record<string, Kitchen>;
  exceptionPaise: number;
  scenario: Scenario;
  pooledStatus: "Pooling" | "Confirmed" | "Cancelled" | "Ready for pickup";
  restaurantIds: string[];
  guaranteedCutoffAt: string;
  guaranteedCapacity: number;
  guaranteedRestaurantIds: string[];
  carryingCapacity: number;
};
type Priced = Omit<Cart, "items"> & {
  items: (Item & Line)[];
  subtotal: number;
};
export type Order = Priced & {
  id: string;
  studentId: string;
  deliveryMode: Mode;
  createdAt: string;
  fee: number;
  total: number;
  chargedPaise: number;
  status:
    | "Waiting for slot confirmation"
    | "Confirmed"
    | "Ready for pickup"
    | "Cancelled";
  replacementForOrderId?: string;
  replacedBy?: string;
  key: string;
};
export type Option = {
  fee: number;
  total: number;
  reason: string;
  quoteId: string;
};
export type Quote = Priced & {
  pooled: Option;
  guaranteed: Option;
};
export type Trip = {
  id: string;
  slotId: string;
  type: "Pooled" | "Dedicated" | "Mixed" | "Guaranteed";
  orderIds: string[];
  stops: { restaurantId: string; orderIds: string[] }[];
  handoff: string;
  status: "Planned" | "Assigned" | "Ready for pickup";
};
export type Summary = Slot & {
  confidence: "High" | "Medium" | "Low" | null;
  economics: Pick<
    Assumptions,
    "foodRate" | "payoutPaise" | "exceptionPaise"
  > & {
    food: number;
    fees: number;
    netFood: number;
    payouts: number;
    contribution: number;
  };
  pooledSubtotalPaise: number;
  studentCount: number;
  remaining: number;
  menu: Item[];
  trips: Trip[];
  booking: Record<string, Record<Mode, string>>;
  bags: Pick<Order, "id" | "studentId" | "status" | "deliveryMode">[];
};
export type Draft = { cart: Cart; version: number; quotes: Quote[] };
export type State = {
  generation: string;
  revision: number;
  now: string;
  simulated: boolean;
  walkthrough: { first: string; second: string; replacement: string };
  studentId: string;
  students: Student[];
  catalogue: Item[];
  restaurants: Restaurant[];
  slots: Summary[];
  orders: Order[];
  drafts: Record<string, Draft>;
};
