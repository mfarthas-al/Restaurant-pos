/**
 * Money in integer minor units (cents). Rs 1,650.00 is 165000.
 * No floating point touches an amount: rates are exact fractions and
 * division goes through bigint with an explicit rounding mode.
 */

export type Minor = number;

/** How a division that does not come out even is settled. */
export type RoundingMode =
  /** Nearest; halves away from zero (Rs 0.005 → Rs 0.01). The default. */
  | 'half_up'
  /** Nearest; halves to the even neighbour (banker's rounding). */
  | 'half_even'
  /** Toward zero (truncate). */
  | 'down'
  /** Away from zero. */
  | 'up';

export function assertMinor(value: number): Minor {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`Amount must be a whole number of minor units (cents), got ${value}`);
  }
  return value;
}

export function sumMinor(values: readonly number[]): Minor {
  let total = 0;
  for (const v of values) total += assertMinor(v);
  return assertMinor(total);
}

/** Integer division n/d with the given rounding mode. */
export function roundDiv(n: bigint, d: bigint, mode: RoundingMode = 'half_up'): bigint {
  if (d === 0n) throw new RangeError('Division by zero');
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const negative = n < 0n;
  const abs = negative ? -n : n;
  let q = abs / d;
  const r = abs % d;
  if (r !== 0n) {
    const twice = r * 2n;
    switch (mode) {
      case 'down':
        break;
      case 'up':
        q += 1n;
        break;
      case 'half_up':
        if (twice >= d) q += 1n;
        break;
      case 'half_even':
        if (twice > d || (twice === d && q % 2n === 1n)) q += 1n;
        break;
    }
  }
  return negative ? -q : q;
}

const toMinor = (b: bigint): Minor => assertMinor(Number(b));

export type Rate = { num: bigint; den: bigint };

/** Parses "0.22", "22%", "0.125" into an exact fraction. Negative rates are refused. */
export function parseRate(text: string): Rate {
  const trimmed = text.trim();
  const percent = trimmed.endsWith('%');
  const body = percent ? trimmed.slice(0, -1).trim() : trimmed;
  if (body.startsWith('-')) throw new RangeError(`Rate cannot be negative: "${text}"`);
  const m = /^(\d+)(?:\.(\d+))?$/.exec(body);
  if (!m) throw new SyntaxError(`Not a rate: "${text}"`);
  const whole = m[1] ?? '0';
  const frac = m[2] ?? '';
  const num = BigInt(whole + frac);
  const den = 10n ** BigInt(frac.length) * (percent ? 100n : 1n);
  return { num, den };
}

/** amount × rate, rounded. `rate` is a fraction or a string such as "0.22" or "18%". */
export function applyRate(
  amount: Minor,
  rate: Rate | string,
  mode: RoundingMode = 'half_up',
): Minor {
  const r = typeof rate === 'string' ? parseRate(rate) : rate;
  return toMinor(roundDiv(BigInt(assertMinor(amount)) * r.num, r.den, mode));
}

/** Rounds to a multiple of `step` minor units, e.g. step 1000 = Rs 10. */
export function roundToStep(amount: Minor, step: number, mode: RoundingMode = 'half_up'): Minor {
  assertMinor(step);
  if (step <= 0) throw new RangeError('Step must be positive');
  return toMinor(roundDiv(BigInt(assertMinor(amount)), BigInt(step), mode) * BigInt(step));
}

/**
 * Splits `total` in proportion to `weights`. Every line except `remainderTo`
 * is rounded to the nearest cent; the `remainderTo` line takes what is left,
 * so the parts always add up to the total exactly (DEC-061 main item,
 * DEC-075 last check).
 */
export function allocate(
  total: Minor,
  weights: readonly number[],
  options: { remainderTo: number; mode?: RoundingMode },
): Minor[] {
  assertMinor(total);
  if (weights.length === 0) throw new RangeError('Nothing to allocate to');
  const { remainderTo, mode = 'half_up' } = options;
  if (!Number.isInteger(remainderTo) || remainderTo < 0 || remainderTo >= weights.length) {
    throw new RangeError(`remainderTo ${remainderTo} is not a line index`);
  }
  let weightSum = 0n;
  for (const w of weights) {
    if (!Number.isSafeInteger(w) || w < 0)
      throw new RangeError(`Bad weight ${w}: weights are whole numbers ≥ 0`);
    weightSum += BigInt(w);
  }
  if (weightSum === 0n) throw new RangeError('At least one weight must be above zero');

  const t = BigInt(total);
  const parts = weights.map((w, i) =>
    i === remainderTo ? 0 : toMinor(roundDiv(t * BigInt(w), weightSum, mode)),
  );
  const others = parts.reduce((a, b) => a + b, 0);
  parts[remainderTo] = assertMinor(total - others);
  return parts;
}

/** Equal parts; the last part takes the rounding remainder (DEC-075). */
export function splitEqual(total: Minor, parts: number): Minor[] {
  if (!Number.isInteger(parts) || parts < 1) throw new RangeError('Parts must be 1 or more');
  return allocate(total, new Array<number>(parts).fill(1), {
    remainderTo: parts - 1,
    mode: 'down',
  });
}

const MINUS = '\u2212';

/** "Rs 1,650.00"; negatives use a true minus sign: "−Rs 120.00". */
export function formatLkr(
  amount: Minor,
  options: { signed?: boolean; decimals?: boolean } = {},
): string {
  assertMinor(amount);
  const { signed = false, decimals = true } = options;
  const abs = Math.abs(amount);
  const rupees = Math.trunc(abs / 100);
  const cents = abs % 100;
  if (!decimals && cents !== 0) throw new RangeError(`Rs ${rupees}.${cents} is not whole rupees`);
  const grouped = rupees.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const body = decimals ? `Rs ${grouped}.${cents.toString().padStart(2, '0')}` : `Rs ${grouped}`;
  if (amount < 0) return MINUS + body;
  if (signed && amount > 0) return '+' + body;
  return body;
}

/** Reads "1,650.00", "Rs 98,350", "-120" into minor units. At most two decimals. */
export function parseLkr(text: string): Minor {
  let s = text.trim().replace(/^rs\.?\s*/i, '');
  let negative = false;
  if (s.startsWith('-') || s.startsWith(MINUS)) {
    negative = true;
    s = s
      .slice(1)
      .trim()
      .replace(/^rs\.?\s*/i, '');
  }
  const m = /^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) throw new SyntaxError(`Not an amount: "${text}"`);
  const rupees = Number((m[1] ?? '0').replace(/,/g, ''));
  const cents = Number((m[2] ?? '').padEnd(2, '0'));
  const value = assertMinor(rupees * 100 + cents);
  return negative ? -value : value;
}
