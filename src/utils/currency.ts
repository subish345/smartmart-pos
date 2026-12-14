/** Round a monetary number to 2 decimal places using standard half-up precision. */
export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

/** Format an amount in Indian Rupees (INR) using en-IN digit grouping. */
export function formatINR(
  value: number,
  options: { minimumFractionDigits?: number; maximumFractionDigits?: number } = {},
): string {
  const { minimumFractionDigits = 2, maximumFractionDigits = 2 } = options
  return `₹${value.toLocaleString('en-IN', {
    minimumFractionDigits,
    maximumFractionDigits,
  })}`
}
