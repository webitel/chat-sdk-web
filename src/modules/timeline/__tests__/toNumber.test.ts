import { describe, expect, it } from 'vitest';

import { toNumber } from '../utils/toNumber';

describe('toNumber', () => {
	it('reads int64 strings and numbers', () => {
		expect(toNumber('42')).toBe(42);
		expect(toNumber(42)).toBe(42);
		expect(toNumber('0')).toBe(0);
	});

	it('keeps missing values missing instead of 0', () => {
		expect(toNumber(undefined)).toBeUndefined();
		expect(toNumber(null)).toBeUndefined();
		expect(toNumber('')).toBeUndefined();
	});

	it('reads garbage as undefined', () => {
		expect(toNumber('abc')).toBeUndefined();
		expect(toNumber(Number.NaN)).toBeUndefined();
		expect(toNumber(Number.POSITIVE_INFINITY)).toBeUndefined();
	});
});
