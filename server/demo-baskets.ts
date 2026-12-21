import type { Cart, Item } from "../shared/types";

// Synthetic group meals use real menu lines. Match the walkthrough to the
// current catalogue without inventing an amount or changing a dish price.
function baskets(menu: Item[]) {
  const [first, second, third] = menu;
  const options = [];
  for (let a = 1; a <= 5; a++) {
    for (let b = 0; b <= 4; b++) {
      for (let c = 0; c <= 4; c++) {
        options.push({
          subtotal:
            a * first.pricePaise + b * second.pricePaise + c * third.pricePaise,
          quantities: [a, b, c],
        });
      }
    }
  }
  return options;
}

export function demoBaskets(menus: Item[][], minimum: number): Cart["items"][] {
  // Leave the first dish at each restaurant for the two demo students.
  // Prefer an exact finish, then similar-sized background orders.
  const target = minimum - menus[0][0].pricePaise - menus[1][0].pricePaise;
  const [left, right] = menus.map(baskets);
  let pair = [left[0], right[0]];
  let best = Infinity;
  let imbalance = Infinity;
  for (const a of left) {
    for (const b of right) {
      const excess = a.subtotal + b.subtotal - target;
      if (excess < 0 || excess >= menus[1][0].pricePaise) continue;
      const difference = Math.abs(a.subtotal - b.subtotal);
      if (excess < best || (excess === best && difference < imbalance)) {
        pair = [a, b];
        best = excess;
        imbalance = difference;
      }
    }
  }
  return pair.map(({ quantities }, index) =>
    quantities.flatMap((quantity, i) =>
      quantity ? [{ id: menus[index][i].id, quantity }] : [],
    ),
  );
}
