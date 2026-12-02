/** A copy without the keys whose value is `undefined`. */
export const omitUndefined = <T extends object>(value: T): T =>
	Object.fromEntries(
		Object.entries(value).filter(([, entry]) => entry !== undefined),
	) as T;
