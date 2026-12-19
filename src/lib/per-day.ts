/**
 * A plan's price as a daily cost: 499 -> "under ₹17/day". Rounded up, so the claim is never lower than the real
 * price. Always shown next to the full amount that is charged.
 */
export function underPerDay(rupees: number, days: 7 | 30 | 365 | number = 30): string {
  return `under ₹${Math.floor(rupees / days) + 1}/day`;
}
