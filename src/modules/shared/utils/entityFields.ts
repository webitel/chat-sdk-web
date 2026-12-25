/**
 * Stores an entity's internal value (its service config, its services) as a
 * non-enumerable, read-only own property.
 *
 * It stays readable as `this._key`, also through a Vue `reactive()` proxy,
 * which `#private` fields are not. It is left out of `JSON.stringify`,
 * `Object.keys` and object spread, so logging or copying an entity does not
 * carry the config and its access token along.
 */
const defineHiddenField = <T extends object, K extends string>(
	target: T,
	key: K,
	value: unknown,
): void => {
	Object.defineProperty(target, key, {
		value,
		enumerable: false,
		writable: false,
		// configurable: a Vue proxy returns a reactive wrapper of the value,
		// which a non-configurable read-only property would not allow
		configurable: true,
	});
};

const SKIPPED_KEYS = new Set([
	'__proto__',
	'constructor',
	'prototype',
]);

/**
 * Copies a model's fields onto an entity, like `Object.assign(target, source)`,
 * minus the keys that would change the entity itself rather than add data:
 * `__proto__`, `constructor`, `prototype`, and names the entity's class already
 * defines (its methods and getters).
 */
const assignModelFields = <T extends object>(
	target: T,
	source: object,
): void => {
	for (const key of Object.keys(source)) {
		if (SKIPPED_KEYS.has(key) || key in Object.getPrototypeOf(target)) {
			continue;
		}
		(target as Record<string, unknown>)[key] = (
			source as Record<string, unknown>
		)[key];
	}
};

export { assignModelFields, defineHiddenField };
