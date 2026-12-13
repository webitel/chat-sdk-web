import { describe, expect, it } from 'vitest';

import { toReadStates } from '../utils/toReadStates';

describe('toReadStates', () => {
	it('reads a thread’s read positions by member id, as numbers, as a timeline keeps them (read implies delivered)', () => {
		expect(
			toReadStates({
				readStates: [
					{
						memberId: 'ann',
						readUpToSeq: '5',
						deliveredUpToSeq: '7',
					},
					{
						member: {
							id: 'bob',
						},
						readUpToSeq: '3',
					},
				],
			}),
		).toEqual({
			ann: {
				readUpToSeq: 5,
				deliveredUpToSeq: 7,
			},
			bob: {
				readUpToSeq: 3,
				deliveredUpToSeq: 3,
			},
		});
	});

	it('raises a delivered position that lags behind the read one', () => {
		expect(
			toReadStates({
				readStates: [
					{
						memberId: 'ann',
						readUpToSeq: '5',
						deliveredUpToSeq: '4',
					},
				],
			}),
		).toEqual({
			ann: {
				readUpToSeq: 5,
				deliveredUpToSeq: 5,
			},
		});
	});

	it('leaves out read states without a member id, and reads none as empty', () => {
		expect(
			toReadStates({
				readStates: [
					{
						readUpToSeq: '5',
					},
				],
			}),
		).toEqual({});
		expect(toReadStates({})).toEqual({});
	});
});
