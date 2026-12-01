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

/** Request body / params: camelCase keys → snake_case keys. */
export const camelToSnakeKeys = () => camelToSnake(keysOnly);

/** Response body: snake_case keys → camelCase keys. */
export const snakeToCamelKeys = () => snakeToCamel(keysOnly);
