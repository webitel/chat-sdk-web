import { describe, expect, it, vi } from 'vitest';
import { testServiceConfig } from '../../../../shared/__tests__/helpers/restTestUtils';
import { findLeftThread } from '../utils/findLeftThread';
import { searchLeft } from '../utils/searchLeft';

const mockPages = (
	serviceConfig: ReturnType<typeof testServiceConfig>,
	pages: {
		ids: string[];
		next: boolean;
	}[],
) => {
	const get = vi.spyOn(serviceConfig.axiosInstance, 'get');
	for (const page of pages) {
		get.mockResolvedValueOnce({
			data: {
				items: page.ids.map((id) => ({
					id,
				})),
				next: page.next,
			},
		});
	}
	return get;
};

describe('searchLeft', () => {
	it('reads GET /v1/threads/left and returns next and the threads', async () => {
		const serviceConfig = testServiceConfig();
		const get = mockPages(serviceConfig, [
			{
				ids: [
					't-1',
					't-2',
				],
				next: true,
			},
		]);

		const result = await searchLeft(serviceConfig)({
			page: 2,
			size: 50,
		});

		expect(get).toHaveBeenCalledWith('/v1/threads/left', {
			params: {
				page: 2,
				size: 50,
			},
		});
		expect(result.next).toBe(true);
		expect(result.items.map((thread) => thread.id)).toEqual([
			't-1',
			't-2',
		]);
	});

	it('searches by the other participants and sorts by their name', async () => {
		const serviceConfig = testServiceConfig();
		const get = mockPages(serviceConfig, [
			{
				ids: [],
				next: false,
			},
		]);

		await searchLeft(serviceConfig)({
			q: 'Jane',
			qScope: 'THREAD_SEARCH_QUERY_SCOPE_COUNTERPARTS',
			sort: '+name',
		});

		expect(get).toHaveBeenCalledWith('/v1/threads/left', {
			params: {
				q: 'Jane',
				q_scope: 'THREAD_SEARCH_QUERY_SCOPE_COUNTERPARTS',
				sort: '+name',
			},
		});
	});

	it('keeps the queue the caller received the thread through', async () => {
		const serviceConfig = testServiceConfig();
		vi.spyOn(serviceConfig.axiosInstance, 'get').mockResolvedValueOnce({
			data: {
				items: [
					{
						id: 't-1',
						queue: {
							id: '12',
							name: 'Sales',
						},
					},
				],
				next: false,
			},
		});

		const [thread] = (await searchLeft(serviceConfig)()).items;

		expect(thread.queue).toEqual({
			id: '12',
			name: 'Sales',
		});
	});

	it('returns threads that can read history but cannot act', async () => {
		const serviceConfig = testServiceConfig();
		mockPages(serviceConfig, [
			{
				ids: [
					't-1',
				],
				next: false,
			},
		]);

		const [thread] = (await searchLeft(serviceConfig)()).items;

		expect(thread).toHaveProperty('fetchMessageHistory');
		for (const method of [
			'sendMessage',
			'removeMember',
			'transfer',
			'setVariables',
		]) {
			expect(thread).not.toHaveProperty(method);
		}
	});
	it('reads the thread from thread_id when the backend lists membership periods', async () => {
		const serviceConfig = testServiceConfig();
		vi.spyOn(serviceConfig.axiosInstance, 'get').mockResolvedValueOnce({
			data: {
				items: [
					{
						id: 'period-1',
						thread_id: 't-1',
					},
				],
				next: false,
			},
		});

		const [thread] = (await searchLeft(serviceConfig)()).items;

		expect(thread?.id).toBe('t-1');
		expect(thread?.membershipId).toBe('period-1');
		expect(thread).not.toHaveProperty('threadId');
	});

	it('reads its history by the thread, not the membership period', async () => {
		const serviceConfig = testServiceConfig();
		const get = vi
			.spyOn(serviceConfig.axiosInstance, 'get')
			.mockResolvedValueOnce({
				data: {
					items: [
						{
							id: 'period-1',
							thread_id: 't-1',
						},
					],
					next: false,
				},
			})
			.mockResolvedValueOnce({
				data: {},
			});

		const [thread] = (await searchLeft(serviceConfig)()).items;
		await thread?.fetchMessageHistory();

		expect(get.mock.calls[1]?.[0]).toBe(
			'/v1/threads/t-1/left_threads/messages',
		);
	});
});

describe('findLeftThread', () => {
	it('finds a thread listed by its membership period', async () => {
		const serviceConfig = testServiceConfig();
		vi.spyOn(serviceConfig.axiosInstance, 'get').mockResolvedValueOnce({
			data: {
				items: [
					{
						id: 'period-1',
						thread_id: 't-1',
					},
				],
				next: false,
			},
		});

		const thread = await findLeftThread(serviceConfig)('t-1');

		expect(thread?.membershipId).toBe('period-1');
	});

	it('asks the backend for the thread alone', async () => {
		const serviceConfig = testServiceConfig();
		const get = mockPages(serviceConfig, [
			{
				ids: [
					't-3',
				],
				next: false,
			},
		]);

		const thread = await findLeftThread(serviceConfig)('t-3');

		expect(thread?.id).toBe('t-3');
		expect(get).toHaveBeenCalledTimes(1);
		expect(get.mock.calls[0]?.[1]?.params).toEqual({
			ids: [
				't-3',
			],
			size: 1,
		});
	});

	it('returns null when the caller never left the thread', async () => {
		const serviceConfig = testServiceConfig();
		mockPages(serviceConfig, [
			{
				ids: [],
				next: false,
			},
		]);

		expect(await findLeftThread(serviceConfig)('t-9')).toBeNull();
	});

	it('returns null when the backend answers with another thread', async () => {
		const serviceConfig = testServiceConfig();
		mockPages(serviceConfig, [
			{
				ids: [
					't-1',
				],
				next: true,
			},
		]);

		expect(await findLeftThread(serviceConfig)('t-9')).toBeNull();
	});
});
