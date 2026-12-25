import { describe, expect, it } from 'vitest';

import { encodePathSegment } from '../utils/encodePathSegment';

describe('encodePathSegment', () => {
	it('leaves a plain id as it is', () => {
		expect(encodePathSegment('t-1')).toBe('t-1');
		expect(encodePathSegment('0f8e2c1a-5b7d-4e8f-9a3b-1c2d3e4f5a6b')).toBe(
			'0f8e2c1a-5b7d-4e8f-9a3b-1c2d3e4f5a6b',
		);
		expect(encodePathSegment(42)).toBe('42');
	});

	it('encodes what would add a segment, a query or a fragment', () => {
		expect(encodePathSegment('a/b#')).toBe('a%2Fb%23');
		expect(encodePathSegment('a?b=1')).toBe('a%3Fb=1');
		expect(encodePathSegment('50%2F')).toBe('50%252F');
		expect(encodePathSegment('call back')).toBe('call%20back');
	});

	it('keeps the characters a path segment allows as they are', () => {
		expect(encodePathSegment('sub-1:iss-1')).toBe('sub-1:iss-1');
		expect(encodePathSegment('+380501234567')).toBe('+380501234567');
		expect(encodePathSegment('user@host')).toBe('user@host');
		expect(encodePathSegment("a!$&'()*+,;=b")).toBe("a!$&'()*+,;=b");
	});

	it('rejects an empty value and dot segments', () => {
		expect(() => encodePathSegment('')).toThrow('Invalid URL path segment');
		expect(() => encodePathSegment('.')).toThrow('Invalid URL path segment');
		expect(() => encodePathSegment('..')).toThrow('Invalid URL path segment');
	});

	it.each([
		'../../x',
		'abc/../left',
		'abc/./left',
		'abc/..',
		'./abc',
		'abc\\..\\left',
	])('rejects a dot segment inside %j', (value) => {
		expect(() => encodePathSegment(value)).toThrow('Invalid URL path segment');
	});

	it.each([
		[
			'a..b',
			'a..b',
		],
		[
			'...',
			'...',
		],
		[
			'.hidden',
			'.hidden',
		],
		[
			'sub:https://example.test/iss',
			'sub:https:%2F%2Fexample.test%2Fiss',
		],
	])('keeps dots that are not a segment of their own in %j', (value, encoded) => {
		expect(encodePathSegment(value)).toBe(encoded);
	});

	it('keeps the value inside one segment once the URL is resolved', () => {
		const url = new URL(
			`/api/v1/threads/${encodePathSegment('storage/file_policies/1#')}/snooze`,
			'https://example.test',
		);

		expect(url.pathname).toBe(
			'/api/v1/threads/storage%2Ffile_policies%2F1%23/snooze',
		);
		expect(url.hash).toBe('');
	});
});
