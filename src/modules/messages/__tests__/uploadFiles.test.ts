import { describe, expect, it } from 'vitest';

import {
	mockAxios,
	testServiceConfig,
} from '../../shared/__tests__/helpers/restTestUtils';
import { getMessagesService } from '../api/Messages.api';
import { resolveUploadKey } from '../utils/resolveUploadKey';

const file = () =>
	new File([], 'a.pdf', {
		type: 'application/pdf',
	});

describe('getMessagesService().uploadFiles', () => {
	it('posts to /storage/file/{key}/upload with a `sub:iss` key unchanged', async () => {
		const serviceConfig = testServiceConfig();
		const post = mockAxios(serviceConfig, 'post', []);
		const key = resolveUploadKey({
			contact: {
				sub: '+380501234567',
				iss: 'iss-1',
			},
		});

		await getMessagesService(serviceConfig).uploadFiles(key, file());

		expect(post.mock.calls[0][0]).toBe(
			'/storage/file/+380501234567:iss-1/upload',
		);
	});

	it('keeps a contact sub with path characters inside the key segment', async () => {
		const serviceConfig = testServiceConfig();
		const post = mockAxios(serviceConfig, 'post', []);
		const key = resolveUploadKey({
			contact: {
				sub: '../../v1/x?',
				iss: 'iss-1',
			},
		});

		await getMessagesService(serviceConfig).uploadFiles(key, file());

		expect(post.mock.calls[0][0]).toBe(
			'/storage/file/..%2F..%2Fv1%2Fx%3F:iss-1/upload',
		);
	});
});
