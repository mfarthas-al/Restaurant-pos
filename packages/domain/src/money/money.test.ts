import { describe, expect, it } from 'vitest';
import {
  allocate,
  applyRate,
  assertMinor,
  formatLkr,
  parseLkr,
  parseRate,
  roundDiv,
  roundToStep,
  splitEqual,
  sumMinor,
} from './index';

// Money is integer minor units (cents) everywhere (doc 05 conventions). Rs 1,650.00 = 165000.

describe('assertMinor', () => {
  it('accepts safe integers and rejects fractions, NaN and unsafe values', () => {
    expect(assertMinor(165000)).toBe(165000);
    expect(assertMinor(-120)).toBe(-120);
    expect(() => assertMinor(1.5)).toThrow(/minor units/);
    expect(() => assertMinor(Number.NaN)).toThrow();
    expect(() => assertMinor(Number.MAX_SAFE_INTEGER + 1)).toThrow();
  });
});

describe('formatLkr', () => {
  it('formats rupees with thousands separators and two decimals', () => {
    expect(formatLkr(165000)).toBe('Rs 1,650.00');
    expect(formatLkr(0)).toBe('Rs 0.00');
    expect(formatLkr(5)).toBe('Rs 0.05');
    expect(formatLkr(14491620)).toBe('Rs 144,916.20');
  });

  it('uses a true minus sign for negatives and an optional plus sign', () => {
    expect(formatLkr(-12000)).toBe('−Rs 120.00');
    expect(formatLkr(20000, { signed: true })).toBe('+Rs 200.00');
    expect(formatLkr(0, { signed: true })).toBe('Rs 0.00');
  });

  it('can drop the decimals for whole-rupee display', () => {
    expect(formatLkr(179870_00, { decimals: false })).toBe('Rs 179,870');
    expect(() => formatLkr(12345, { decimals: false })).toThrow(/whole rupees/);
  });
});

describe('parseLkr', () => {
  it('reads what a person types', () => {
    expect(parseLkr('1,650.00')).toBe(165000);
    expect(parseLkr('1650')).toBe(165000);
    expect(parseLkr('Rs 98,350')).toBe(9835000);
    expect(parseLkr('0.5')).toBe(50);
    expect(parseLkr('-120')).toBe(-12000);
  });

  it('rejects more than two decimals and junk', () => {
    expect(() => parseLkr('1.005')).toThrow();
    expect(() => parseLkr('abc')).toThrow();
    expect(() => parseLkr('')).toThrow();
    expect(() => parseLkr('1,2,3.4.5')).toThrow();
  });
});

describe('roundDiv (integer division with a rounding mode)', () => {
  it('rounds half up (away from zero) by default', () => {
    expect(roundDiv(5n, 2n)).toBe(3n);
    expect(roundDiv(-5n, 2n)).toBe(-3n);
    expect(roundDiv(4n, 3n)).toBe(1n);
  });

  it('supports half even, toward zero (down) and away from zero (up)', () => {
    expect(roundDiv(5n, 2n, 'half_even')).toBe(2n);
    expect(roundDiv(7n, 2n, 'half_even')).toBe(4n);
    expect(roundDiv(7n, 3n, 'down')).toBe(2n);
    expect(roundDiv(-7n, 3n, 'down')).toBe(-2n);
    expect(roundDiv(7n, 3n, 'up')).toBe(3n);
    expect(roundDiv(-7n, 3n, 'up')).toBe(-3n);
  });

  it('refuses to divide by zero', () => {
    expect(() => roundDiv(1n, 0n)).toThrow();
  });
});

describe('rates (no floating point)', () => {
  it('parses decimal and percent strings exactly', () => {
    expect(parseRate('0.22')).toEqual({ num: 22n, den: 100n });
    expect(parseRate('18%')).toEqual({ num: 18n, den: 100n });
    expect(parseRate('0.125')).toEqual({ num: 125n, den: 1000n });
    expect(() => parseRate('abc')).toThrow();
    expect(() => parseRate('-0.1')).toThrow(/negative/);
  });

  it('applies a rate with the chosen rounding', () => {
    // 22% commission on Rs 4,670.00
    expect(applyRate(467000, '0.22')).toBe(102740);
    // 15% on Rs 1,450.00 = 217.50
    expect(applyRate(145000, '15%')).toBe(21750);
    // 18% on Rs 0.03 = 0.0054 → 1 cent half up? no: 0.54 cent → rounds to 1 cent
    expect(applyRate(3, '18%')).toBe(1);
    expect(applyRate(3, '18%', 'down')).toBe(0);
  });

  it('is exact where floating point is not', () => {
    // 0.1 + 0.2 style trap: 10% of Rs 0.35 = 3.5 cents → half up 4, half even 4
    expect(applyRate(35, '0.1')).toBe(4);
    expect(applyRate(25, '0.1', 'half_even')).toBe(2);
  });
});

describe('roundToStep', () => {
  it('rounds a price up to the next Rs 10 (platform price list rule, DEC-086)', () => {
    // Rs 1,450 + 15% = Rs 1,667.50 → Rs 1,670
    expect(roundToStep(166750, 1000, 'up')).toBe(167000);
    expect(roundToStep(167000, 1000, 'up')).toBe(167000);
    expect(roundToStep(166750, 1000, 'down')).toBe(166000);
    expect(roundToStep(166500, 1000, 'half_up')).toBe(167000);
  });
});

describe('allocate (proportional split; one named line takes the remainder)', () => {
  it('matches the DEC-061 meal example exactly', () => {
    // Crispy Chicken Meal Rs 1,650: burger 1,150 (main), fries 450, iced tea 350 standalone
    expect(allocate(165000, [115000, 45000, 35000], { remainderTo: 0 })).toEqual([
      97308, 38077, 29615,
    ]);
  });

  it('always adds up to the total exactly', () => {
    const cases: Array<[number, number[]]> = [
      [100, [1, 1, 1]],
      [185000, [129000, 52000, 39000]],
      [1, [3, 3, 3]],
      [99999, [7, 11, 13, 17, 19]],
      [-165000, [115000, 45000, 35000]],
    ];
    for (const [total, weights] of cases) {
      for (let r = 0; r < weights.length; r++) {
        const parts = allocate(total, weights, { remainderTo: r });
        expect(sumMinor(parts)).toBe(total);
        expect(parts).toHaveLength(weights.length);
      }
    }
  });

  it('gives a zero-weight line nothing unless it takes the remainder', () => {
    expect(allocate(1000, [1, 0, 1], { remainderTo: 0 })).toEqual([500, 0, 500]);
  });

  it('rejects bad input', () => {
    expect(() => allocate(100, [], { remainderTo: 0 })).toThrow();
    expect(() => allocate(100, [0, 0], { remainderTo: 0 })).toThrow(/weight/);
    expect(() => allocate(100, [1, -1], { remainderTo: 0 })).toThrow(/weight/);
    expect(() => allocate(100, [1, 1], { remainderTo: 2 })).toThrow(/remainder/);
  });
});

describe('splitEqual (equal parts; the last part takes the rounding, DEC-075)', () => {
  it('splits Rs 100.00 three ways', () => {
    expect(splitEqual(10000, 3)).toEqual([3333, 3333, 3334]);
  });

  it('adds up for every part count from 2 to 10', () => {
    for (let n = 2; n <= 10; n++) {
      const parts = splitEqual(1234567, n);
      expect(sumMinor(parts)).toBe(1234567);
      expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(n);
    }
  });

  it('rejects fewer than one part', () => {
    expect(() => splitEqual(100, 0)).toThrow();
  });
});

describe('sumMinor', () => {
  it('adds integer amounts and refuses fractions', () => {
    expect(sumMinor([12000000, -2000000, 3138000])).toBe(13138000);
    expect(() => sumMinor([1, 0.5])).toThrow();
  });
});
