import { describe, expect, it } from 'vitest';
import { camelizeSocketPayload } from '../utils/camelizeSocketPayload';

describe('camelizeSocketPayload', () => {
	it('camelCases keys at every depth, through arrays', () => {
		expect(
			camelizeSocketPayload({
				message_event: {
					thread_id: 't-1',
					reply_to: {
						sender_id: 's-1',
					},
					images: [
						{
							mime_type: 'image/png',
						},
					],
				},
			}),
		).toEqual({
			messageEvent: {
				threadId: 't-1',
				replyTo: {
					senderId: 's-1',
				},
				images: [
					{
						mimeType: 'image/png',
					},
				],
			},
		});
	});

	it('leaves string values alone, also inside arrays', () => {
		expect(
			camelizeSocketPayload({
				thread_tags_changed_event: {
					thread_id: 't-1',
					tags: [
						'vip_customer',
					],
				},
			}),
		).toEqual({
			threadTagsChangedEvent: {
				threadId: 't-1',
				tags: [
					'vip_customer',
				],
			},
		});
	});

	it('keeps variable names in variable events, and only there', () => {
		const variables = {
			customer_name: {
				value: {
					order_id: 1,
				},
				set_by: 'u-1',
				set_at: '1',
			},
		};

		expect(
			camelizeSocketPayload({
				variable_flush_event: {
					action: 'flush',
					variables,
				},
			}),
		).toEqual({
			variableFlushEvent: {
				action: 'flush',
				variables,
			},
		});
		expect(
			camelizeSocketPayload({
				message_event: {
					metadata: {
						variables: {
							order_id: 1,
						},
					},
				},
			}),
		).toEqual({
			messageEvent: {
				metadata: {
					variables: {
						orderId: 1,
					},
				},
			},
		});
	});

	it('camelCases every segment of a key', () => {
		expect(
			camelizeSocketPayload({
				a_b_c: 1,
			}),
		).toEqual({
			aBC: 1,
		});
	});
});
