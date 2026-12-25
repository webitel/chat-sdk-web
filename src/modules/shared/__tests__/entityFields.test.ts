import { describe, expect, it } from 'vitest';
import { reactive, toRaw } from 'vue';

import { createContact } from '../../contacts/classes/Contact.class';
import { createMessage } from '../../messages/classes/Message.class';
import { createThread } from '../../threads/classes/Thread.class';
import { createLeftThread } from '../../threads/modules/left/classes/LeftThread.class';
import { createThreadMember } from '../../threads/modules/members/classes/ThreadMember.class';
import { assignModelFields } from '../utils/entityFields';
import { mockAxios, testServiceConfig } from './helpers/restTestUtils';

const TOKEN = 'token';

const entities = () => {
	const serviceConfig = testServiceConfig();
	const options = {
		serviceConfig,
	};
	return {
		serviceConfig,
		message: createMessage(
			{
				id: 'm-1',
				threadId: 't-1',
				text: 'hi',
			} as never,
			options,
		),
		thread: createThread(
			{
				id: 't-1',
				members: [
					{
						id: 'mem-1',
						contact: {
							sub: 's',
							iss: 'i',
						},
					},
				],
			} as never,
			options,
		),
		leftThread: createLeftThread(
			{
				id: 't-2',
			} as never,
			options,
		),
		contact: createContact(
			{
				sub: 's',
				iss: 'i',
				name: 'Ann',
			} as never,
			options,
		),
		member: createThreadMember(
			{
				id: 'mem-2',
				contact: {
					sub: 's',
					iss: 'i',
				},
			} as never,
			{
				...options,
				threadId: 't-1',
			},
		),
	};
};

describe('entities keep their service config out of their data', () => {
	it('JSON.stringify of an entity does not include the access token', () => {
		const { serviceConfig, ...all } = entities();

		for (const [name, entity] of Object.entries(all)) {
			expect(JSON.stringify(entity), name).not.toContain(TOKEN);
			expect(Object.keys(entity), name).not.toContain('_serviceConfig');
			expect(Object.keys(entity), name).not.toContain('_messagesService');
		}
		expect(JSON.stringify(all.message)).toContain('"text":"hi"');
	});

	it('still exposes the config through the serviceConfig getter', () => {
		const { serviceConfig, message, thread, contact } = entities();

		expect(message.serviceConfig).toBe(serviceConfig);
		expect(thread.serviceConfig).toBe(serviceConfig);
		expect(contact.serviceConfig).toBe(serviceConfig);
	});

	it('works through a Vue reactive proxy', async () => {
		const { serviceConfig, message } = entities();
		const patch = mockAxios(serviceConfig, 'patch');

		const proxied = reactive(message);
		await proxied.edit('edited');

		expect(toRaw(proxied.serviceConfig)).toBe(serviceConfig);
		expect(patch.mock.calls[0][0]).toBe('/v1/messages/m-1');
	});
});

describe('entities copy model fields without changing themselves', () => {
	it('ignores a __proto__ key from parsed JSON', () => {
		const serviceConfig = testServiceConfig();
		const raw = JSON.parse('{"id":"m-1","__proto__":{"edit":"x"}}');

		const message = createMessage(raw, {
			serviceConfig,
		});

		expect(Object.getPrototypeOf(message)).toBe(
			Object.getPrototypeOf(
				createMessage(
					{
						id: 'm-2',
					} as never,
					{
						serviceConfig,
					},
				),
			),
		);
		expect(typeof message.edit).toBe('function');
	});

	it('does not let a field shadow a method or a getter', () => {
		const thread = createThread(
			{
				id: 't-1',
				snooze: 'x',
				serviceConfig: 'y',
				constructor: 'z',
			} as never,
			{
				serviceConfig: testServiceConfig(),
			},
		);

		expect(typeof thread.snooze).toBe('function');
		expect(typeof thread.serviceConfig).toBe('object');
		expect(Object.hasOwn(thread, 'constructor')).toBe(false);
	});

	it('copies every other field as it is', () => {
		const target = {};

		assignModelFields(target, {
			a: 1,
			nested: {
				b: 2,
			},
		});

		expect(target).toEqual({
			a: 1,
			nested: {
				b: 2,
			},
		});
	});
});
