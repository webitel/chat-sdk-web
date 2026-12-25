/**
 * Characters RFC 3986 allows as-is inside a path segment (`pchar`) that
 * `encodeURIComponent` still escapes. They are put back so ids the gateway
 * already receives unescaped (`sub:iss`, `+380…`, `user@host`) go on the wire
 * exactly as before.
 */
const KEPT_PCHAR = /%(24|26|2B|2C|3B|3D|3A|40)/gi;

/**
 * Turns one value (an id, a key) into a single URL path segment.
 *
 * `/`, `?`, `#`, `%` and everything else outside `pchar` is percent-encoded,
 * so the value cannot add segments, a query or a fragment to the request.
 * `''`, `.` and `..` are rejected: URL parsing drops or resolves them as dot
 * segments even when percent-encoded.
 */
const encodePathSegment = (value: string | number): string => {
	const segment = String(value);
	const hasDotSegment = segment
		.split(/[\\/]/)
		.some((part) => part === '.' || part === '..');
	if (segment === '' || hasDotSegment) {
		throw new Error(`Invalid URL path segment: "${segment}"`);
	}
	return encodeURIComponent(segment).replace(KEPT_PCHAR, (escaped) =>
		decodeURIComponent(escaped),
	);
};

export { encodePathSegment };
