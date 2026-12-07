import {
	camelToSnake,
	snakeToCamel,
} from '@webitel/api-services/api/transformers';

/**
 * Case transforms for every REST endpoint: keys only. String items of arrays
 * (ids, tag names, anything a user typed) stay as sent, which the
 * api-services defaults do not guarantee. See ADR 0004.
 */
const keysOnly = {
	convertArrayValues: false,
};

/**
 * Keys whose value is user data wherever they appear: a message's or a
 * contact's `metadata`, a thread's `variables`. Copied as sent, keys included.
 */
export const userDataKeys = [
	'metadata',
	'variables',
];

interface KeysOnlyOptions {
	/** Keys whose value is copied as-is at any depth, e.g. `userDataKeys`. */
	skipKeys?: string[];
	/**
	 * Dot paths of keys whose value is user data (e.g. `metadata`): the key is
	 * converted, its value is copied as-is.
	 */
	stopPaths?: string[];
}

interface CamelToSnakeKeysOptions extends KeysOnlyOptions {
	/**
	 * Keys whose array values are field names to convert as well, e.g.
	 * `['fields']` for a projection the caller writes in camelCase.
	 */
	convertArrayValues?: string[];
}

/** Request body / params: camelCase keys → snake_case keys. */
export const camelToSnakeKeys = ({
	skipKeys,
	stopPaths,
	convertArrayValues,
}: CamelToSnakeKeysOptions = {}) =>
	camelToSnake({
		...keysOnly,
		...(convertArrayValues && {
			convertArrayValues,
		}),
		skipKeys,
		stopPaths,
	});

/** Response body: snake_case keys → camelCase keys. */
export const snakeToCamelKeys = ({
	skipKeys,
	stopPaths,
}: KeysOnlyOptions = {}) =>
	snakeToCamel({
		...keysOnly,
		skipKeys,
		stopPaths,
	});
