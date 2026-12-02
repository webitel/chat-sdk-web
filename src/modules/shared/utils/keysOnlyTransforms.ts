import {
	camelToSnake,
	snakeToCamel,
} from '@webitel/api-services/api/transformers';

/**
 * Case transforms for REST endpoints added from 0.0.25 on: keys only. String
 * items of arrays (ids, tag names, anything a user typed) stay as sent, which
 * the api-services defaults do not guarantee. See ADR 0004.
 */
const keysOnly = {
	convertArrayValues: false,
};

interface KeysOnlyOptions {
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
	stopPaths,
	convertArrayValues,
}: CamelToSnakeKeysOptions = {}) =>
	camelToSnake({
		...keysOnly,
		...(convertArrayValues && {
			convertArrayValues,
		}),
		stopPaths,
	});

/** Response body: snake_case keys → camelCase keys. */
export const snakeToCamelKeys = ({ stopPaths }: KeysOnlyOptions = {}) =>
	snakeToCamel({
		...keysOnly,
		stopPaths,
	});
