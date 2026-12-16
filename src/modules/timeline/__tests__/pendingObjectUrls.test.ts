import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ChatMessage } from '../types/ChatMessage.types';
import {
	createPendingObjectUrl,
	createPendingObjectUrls,
	objectUrlsOf,
} from '../utils/pendingObjectUrls';

const message = (urls: {
	images?: string[];
	documents?: string[];
}): ChatMessage =>
	({
		id: 'local-1',
		threadId: 't-1',
		type: 'document',
		body: '',
		createdAt: 0,
		images: urls.images?.map((url) => ({
			url,
		})),
		documents: urls.documents?.map((url) => ({
			url,
		})),
	}) as ChatMessage;

describe('pendingObjectUrls', () => {
	const createObjectURL = URL.createObjectURL;

	afterEach(() => {
		URL.createObjectURL = createObjectURL;
	});

	it('makes no url where the runtime has no URL.createObjectURL', () => {
		URL.createObjectURL = undefined as unknown as typeof URL.createObjectURL;

		expect(createPendingObjectUrl(new Blob())).toBeUndefined();
	});

	it('makes no url when URL.createObjectURL throws', () => {
		// Node's throws for anything but a Blob, as a fake file in a test
		vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
			throw new TypeError('The "obj" argument must be an instance of Blob');
		});

		expect(createPendingObjectUrl(new Blob())).toBeUndefined();
	});

	it('reads only the blob urls of images and documents', () => {
		expect(
			objectUrlsOf(
				message({
					images: [
						'blob:test/1',
						'https://host/f-1',
					],
					documents: [
						'blob:test/2',
					],
				}),
			),
		).toEqual([
			'blob:test/1',
			'blob:test/2',
		]);
	});

	it('revokes each url it owns once: those no longer shown, then the rest', () => {
		const revokeObjectURL = vi
			.spyOn(URL, 'revokeObjectURL')
			.mockImplementation(() => {});
		const urls = createPendingObjectUrls();
		const first = message({
			images: [
				'blob:test/1',
			],
		});
		const second = message({
			documents: [
				'blob:test/2',
			],
		});
		urls.track(first);
		urls.track(second);

		urls.release([
			first,
			second,
		]);
		expect(revokeObjectURL).not.toHaveBeenCalled();
		urls.release([
			second,
		]);
		urls.release([
			second,
		]);
		urls.releaseAll();
		urls.releaseAll();

		expect(revokeObjectURL.mock.calls).toEqual([
			[
				'blob:test/1',
			],
			[
				'blob:test/2',
			],
		]);
	});
});
