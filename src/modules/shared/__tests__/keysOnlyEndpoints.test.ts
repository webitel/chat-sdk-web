import { describe, expect, it } from 'vitest';
import { getAccountService } from '../../account/api/Account.api';
import { getContactsService } from '../../contacts/api/Contacts.api';
import { getMessagesService } from '../../messages/api/Messages.api';
import { getThreadsService } from '../../threads/api/Threads.api';
import { getLeftThreadsService } from '../../threads/modules/left/api/LeftThreads.api';
import { getThreadMembersService } from '../../threads/modules/members/api/ThreadMembers.api';
import { getThreadVariablesService } from '../../threads/modules/variables/api/ThreadVariables.api';
import { mockAxios, testServiceConfig } from './helpers/restTestUtils';

/** user data as a client wrote it: snake_case and camelCase keys mixed */
const userData = {
	order_id: 'ord_1',
	sourceUrl: 'https://example.test/a_b',
};

const wireMessage = {
	id: 'msg_1',
	thread_id: 'thr_1',
	created_at: '1000',
	metadata: userData,
	system: {
		type: 'member_added',
		metadata: {
			new_member_id: 'mem_2',
		},
	},
	reactions: [
		{
			emoji: '👍',
			reactor_ids: [
				'mem_a_b',
			],
		},
	],
};

describe('older endpoints convert keys only', () => {
	it('fetchThreads / fetchThread keep variables, metadata and tag names as sent', async () => {
		const serviceConfig = testServiceConfig();
		const thread = {
			id: 'thr_1',
			variables: userData,
			tags: {
				items: [
					'vip_customer',
				],
			},
			last_msg: wireMessage,
		};
		mockAxios(serviceConfig, 'get', {
			items: [
				thread,
			],
			updates_cursor: 'c_1',
		});
		const service = getThreadsService(serviceConfig);

		const list = await service.getThreadsList();
		mockAxios(serviceConfig, 'get', thread);
		const one = await service.getThread('thr_1');

		expect(one).toMatchObject({
			variables: userData,
			tags: {
				items: [
					'vip_customer',
				],
			},
			lastMsg: {
				metadata: userData,
			},
		});
		expect(list).toMatchObject({
			updatesCursor: 'c_1',
			items: [
				{
					variables: userData,
					tags: {
						items: [
							'vip_customer',
						],
					},
					lastMsg: {
						threadId: 'thr_1',
						createdAt: '1000',
						metadata: userData,
						system: {
							metadata: {
								new_member_id: 'mem_2',
							},
						},
						reactions: [
							{
								reactorIds: [
									'mem_a_b',
								],
							},
						],
					},
				},
			],
		});
	});

	it('message history keeps metadata and sends ids as given, converting `fields` names', async () => {
		const serviceConfig = testServiceConfig();
		const get = mockAxios(serviceConfig, 'get', {
			messages: [
				wireMessage,
			],
		});
		const service = getMessagesService(serviceConfig);

		const page = await service.getMessageHistory('thr_1', {
			ids: [
				'msgAbC',
			],
			senderIds: [
				'memAbC',
			],
			fields: [
				'createdAt',
			],
		});
		await service.getLeftThreadMessageHistory('thr_1', {
			ids: [
				'msgAbC',
			],
		});

		expect(get).toHaveBeenNthCalledWith(1, '/v1/thr_1/messages', {
			params: {
				ids: [
					'msgAbC',
				],
				sender_ids: [
					'memAbC',
				],
				fields: [
					'created_at',
				],
				'cursor.id': undefined,
				'cursor.before': undefined,
				'cursor.around': undefined,
			},
		});
		expect(get).toHaveBeenNthCalledWith(
			2,
			'/v1/threads/thr_1/left_threads/messages',
			expect.objectContaining({
				params: expect.objectContaining({
					ids: [
						'msgAbC',
					],
				}),
			}),
		);
		expect(page).toMatchObject({
			messages: [
				{
					threadId: 'thr_1',
					metadata: userData,
				},
			],
		});
	});

	it('sendTextMessage sends variables as given', async () => {
		const serviceConfig = testServiceConfig();
		const post = mockAxios(serviceConfig, 'post', {
			id: 'msg_1',
		});

		await getMessagesService(serviceConfig).sendTextMessage({
			to: {
				threadId: 'thr_1',
			},
			body: 'hi',
			variables: userData,
		});

		expect(post).toHaveBeenCalledWith('/v1/messages/text', {
			to: {
				thread_id: 'thr_1',
			},
			body: 'hi',
			variables: userData,
		});
	});

	it('contacts: ids and subjects sent as given, `fields` names converted, metadata kept', async () => {
		const serviceConfig = testServiceConfig();
		const get = mockAxios(serviceConfig, 'get', {
			items: [
				{
					sub: 'sub_1',
					metadata: userData,
				},
			],
		});

		const result = await getContactsService(serviceConfig).getContactsList({
			ids: [
				'cntAbC',
			],
			subjects: [
				'subAbC',
			],
			fields: [
				'displayName',
			],
		});

		expect(get).toHaveBeenCalledWith('/v1/contacts', {
			params: {
				ids: [
					'cntAbC',
				],
				subjects: [
					'subAbC',
				],
				fields: [
					'display_name',
				],
			},
		});
		expect(result.items?.[0]?.metadata).toEqual(userData);
	});

	it('left threads: ids sent as given, variables kept', async () => {
		const serviceConfig = testServiceConfig();
		const get = mockAxios(serviceConfig, 'get', {
			items: [
				{
					id: 'thr_1',
					variables: userData,
				},
			],
		});

		const result = await getLeftThreadsService(
			serviceConfig,
		).getLeftThreadsList({
			ids: [
				'thrAbC',
			],
		});

		expect(get).toHaveBeenCalledWith('/v1/threads/left', {
			params: {
				ids: [
					'thrAbC',
				],
			},
		});
		expect(result).toMatchObject({
			items: [
				{
					variables: userData,
				},
			],
		});
	});

	it('account, members and variables keep metadata and variables as sent', async () => {
		const serviceConfig = testServiceConfig();
		mockAxios(serviceConfig, 'get', {
			contact: {
				display_name: 'Ann',
				metadata: userData,
			},
			variables: userData,
		});
		mockAxios(serviceConfig, 'post', {
			member: {
				contact: {
					metadata: userData,
				},
			},
		});

		const account = await getAccountService(serviceConfig).getAccount();
		const variables =
			await getThreadVariablesService(serviceConfig).locateVariables('thr_1');
		const added = await getThreadMembersService(serviceConfig).addMember(
			'thr_1',
			{
				contact: {
					sub: 's',
					iss: 'i',
				},
				role: 'ROLE_MEMBER',
			},
		);

		expect(account).toMatchObject({
			contact: {
				displayName: 'Ann',
				metadata: userData,
			},
		});
		expect(variables).toMatchObject({
			variables: userData,
		});
		expect(added).toMatchObject({
			member: {
				contact: {
					metadata: userData,
				},
			},
		});
	});
});
