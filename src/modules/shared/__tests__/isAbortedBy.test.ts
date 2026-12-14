import { AxiosError, CanceledError } from 'axios';
import { describe, expect, it } from 'vitest';

import { isAbortedBy } from '../utils/isAbortedBy';

const aborted = () => {
	const controller = new AbortController();
	controller.abort();
	return controller.signal;
};

describe('isAbortedBy', () => {
	it("is the aborted signal's reason or axios' cancel error", () => {
		const signal = aborted();

		expect(isAbortedBy(signal.reason, signal)).toBe(true);
		expect(isAbortedBy(new CanceledError(), signal)).toBe(true);
	});

	it('is not another failure, even after an abort', () => {
		const signal = aborted();

		expect(isAbortedBy(new AxiosError('Request failed'), signal)).toBe(false);
		expect(isAbortedBy(new DOMException('Aborted', 'AbortError'), signal)).toBe(
			false,
		);
	});

	it('is not a cancel without an aborted signal', () => {
		expect(isAbortedBy(new CanceledError(), undefined)).toBe(false);
		expect(isAbortedBy(new CanceledError(), new AbortController().signal)).toBe(
			false,
		);
	});
});
