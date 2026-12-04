/**
 * Money helpers. The server and DB deal in INTEGER PAISE only; rupees exist
 * solely at the API boundary and on screen (CLAUDE.md rule 1).
 */

/** Convert a rupee amount (≤ 2 decimals) to integer paise. Throws on anything else. */
export function toPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) {
    throw new RangeError(`Invalid rupee amount: ${rupees}`);
  }
  const paise = Math.round(rupees * 100);
  // An amount with more than two decimals cannot be represented exactly.
  if (Math.abs(paise / 100 - rupees) > 1e-9) {
    throw new RangeError(`Amount has more than 2 decimal places: ${rupees}`);
  }
  if (!Number.isSafeInteger(paise)) {
    throw new RangeError(`Amount out of range: ${rupees}`);
  }
  // Normalise -0 to 0.
  return paise === 0 ? 0 : paise;
}

/** Convert integer paise to a rupee number (for API responses). */
export function toRupees(paise: number): number {
  if (!Number.isInteger(paise)) {
    throw new RangeError(`Paise must be an integer: ${paise}`);
  }
  return paise / 100;
}

/** Indian digit grouping (3,2,2,…) of a non-negative integer string. */
function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${rest},${last3}`;
}

/**
 * Format paise as Indian rupees: 12048100 → "₹1,20,481", 123456 → "₹1,234.56".
 * Decimals are shown only when the amount has a paise part. Negatives: "-₹1,200".
 */
export function formatINR(paise: number): string {
  if (!Number.isInteger(paise)) {
    throw new RangeError(`Paise must be an integer: ${paise}`);
  }
  const negative = paise < 0;
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100);
  const fraction = abs % 100;
  const body =
    groupIndian(String(rupees)) + (fraction ? `.${String(fraction).padStart(2, '0')}` : '');
  return `${negative ? '-' : ''}₹${body}`;
}
