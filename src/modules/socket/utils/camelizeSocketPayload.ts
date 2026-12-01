import type { EventPayload } from '../types/WsEventPayload.types';

/** Payload keys whose `variables` are named and filled by users. */
const variableEvents = new Set([
	'variable_set_event',
	'variable_flush_event',
]);

const toCamelCase = (key: string) =>
	key.replace(/(?<=[a-z0-9])_([a-z])/g, (_match, letter: string) =>
		letter.toUpperCase(),
	);

const isRecord = (value: unknown): value is Record<string, unknown> =>
	value !== null && typeof value === 'object' && !Array.isArray(value);

/** camelCases object keys only: string values, in arrays too, stay as sent. */
function camelizeKeys(value: unknown): unknown {
	if (Array.isArray(value)) {
		return value.map(camelizeKeys);
	}
	if (!isRecord(value)) {
		return value;
	}
	return Object.fromEntries(
		Object.entries(value).map(([key, item]) => [
			toCamelCase(key),
			camelizeKeys(item),
		]),
	);
}

/** A variable entry's own fields are camelCased; its `value` is the user's. */
function camelizeVariable(entry: unknown): unknown {
	if (!isRecord(entry)) {
		return entry;
	}
	const { value, ...fields } = entry;
	return {
		...(camelizeKeys(fields) as Record<string, unknown>),
		value,
	};
}

/**
 * The server frame's `payload`, camelCased. Tags and ids in arrays are values,
 * not keys, so they are left alone. In variable events, variable names and
 * values stay as sent; each entry's own fields (`set_by`, `set_at`) are
 * camelCased.
 */
export function camelizeSocketPayload(
	payload: Record<string, unknown>,
): EventPayload {
	return Object.fromEntries(
		Object.entries(payload).map(([key, body]) => {
			if (variableEvents.has(key) && isRecord(body)) {
				const { variables, ...rest } = body;
				return [
					toCamelCase(key),
					{
						...(camelizeKeys(rest) as Record<string, unknown>),
						variables: isRecord(variables)
							? Object.fromEntries(
									Object.entries(variables).map(([name, entry]) => [
										name,
										camelizeVariable(entry),
									]),
								)
							: variables,
					},
				];
			}
			return [
				toCamelCase(key),
				camelizeKeys(body),
			];
		}),
	) as EventPayload;
}
