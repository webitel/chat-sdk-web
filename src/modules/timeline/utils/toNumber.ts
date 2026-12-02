/**
 * int64 strings (REST) and numbers (socket) alike; missing or garbage →
 * `undefined`. Not lodash's `toNumber`, which reads `null` and `''` as `0`:
 * a missing `seq` or `version` must stay missing, not become the oldest.
 */
export const toNumber = (value: unknown): number | undefined => {
	if (value === undefined || value === null || value === '') return undefined;
	const n = Number(value);
	return Number.isFinite(n) ? n : undefined;
};
