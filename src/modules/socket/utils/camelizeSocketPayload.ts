import { snakeToCamel } from '@webitel/api-services/api/transformers';

import { ChatsSocketMessage } from '../enums/ChatsSocketMessage.enum';
import type { EventPayload } from '../types/WsEventPayload.types';

/** Events whose `variables` are named and filled by users: wire key → SDK key. */
const variableEvents = {
	variable_set_event: ChatsSocketMessage.VariableSet,
	variable_flush_event: ChatsSocketMessage.VariableFlush,
};

/**
 * Keys only: tags and ids in arrays are values, not keys, so they stay as
 * sent. Every segment is camelCased (`a_b_c` → `aBC`).
 */
const keysOnly = {
	convertArrayValues: false,
	strictSegments: true,
};

/** The frame, with each variable event's `variables` copied as sent. */
const camelizeFrame = snakeToCamel({
	...keysOnly,
	stopPaths: Object.keys(variableEvents).map((event) => `${event}.variables`),
});

/** A variable entry's own fields (`set_by`, `set_at`); its `value` is the user's. */
const camelizeVariable = snakeToCamel({
	...keysOnly,
	stopPaths: [
		'value',
	],
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
	value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * The server frame's `payload`, camelCased. In variable events, variable
 * names and values stay as sent; each entry's own fields are camelCased.
 */
export function camelizeSocketPayload(
	payload: Record<string, unknown>,
): EventPayload {
	const camelized: Record<string, unknown> = camelizeFrame(payload);
	for (const event of Object.values(variableEvents)) {
		const body = camelized[event];
		if (isRecord(body) && isRecord(body.variables)) {
			camelized[event] = {
				...body,
				variables: Object.fromEntries(
					Object.entries(body.variables).map(([name, entry]) => [
						name,
						isRecord(entry) ? camelizeVariable(entry) : entry,
					]),
				),
			};
		}
	}
	return camelized as EventPayload;
}
