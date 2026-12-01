import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { IChatsSocketClientEventSubscriber } from '../../socket/classes/ChatsSocketClient';
import { ChatsSocketMessage } from '../../socket/enums/ChatsSocketMessage.enum';
import {
	createThreadTyping,
	type ThreadTypingOptions,
} from '../createThreadTyping';

const peer = (id: string) => ({
	id,
	contact: {
		name: id,
	},
	role: 'ROLE_MEMBER' as const,
});

const setup = () => {
	const handlers = new Map<string, Set<IChatsSocketClientEventSubscriber>>();
	const socket = {
		onMessage: (
			name: ChatsSocketMessage,
			cb: IChatsSocketClientEventSubscriber,
		) => {
			const set = handlers.get(name) ?? new Set();
			handlers.set(name, set);
			set.add(cb);
			return () => {
				set.delete(cb);
			};
		},
	};
	const emit = (name: ChatsSocketMessage, payload: unknown) => {
		for (const cb of handlers.get(name) ?? []) cb(payload);
	};
	const sendTyping = vi.fn(async () => {});
	const typing = createThreadTyping({
		thread: {
			id: 't-1',
			sendTyping,
		} as unknown as ThreadTypingOptions['thread'],
		socket,
		timeoutMs: 6000,
		resendMs: 4000,
	});
	const typingEvent = (from: string, timeoutMs = 5000, threadId = 't-1') =>
		emit(ChatsSocketMessage.Typing, {
			threadId,
			from: peer(from),
			timeoutMs,
		});
	const names = () =>
		typing.getSnapshot().typing.map(({ member }) => member.id);
	return {
		typing,
		emit,
		typingEvent,
		names,
		sendTyping,
		handlers,
	};
};

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

describe('createThreadTyping', () => {
	it('shows who is typing until their timeout, refreshed by a new event', () => {
		const { typingEvent, names } = setup();

		typingEvent('ann');
		typingEvent('bob', 2000);
		expect(names()).toEqual([
			'ann',
			'bob',
		]);

		vi.advanceTimersByTime(2000);
		expect(names()).toEqual([
			'ann',
		]);

		typingEvent('ann');
		vi.advanceTimersByTime(4000);
		expect(names()).toEqual([
			'ann',
		]);
		vi.advanceTimersByTime(1000);
		expect(names()).toEqual([]);
	});

	it("ends a member's typing when their message arrives, and ignores other threads", () => {
		const { typingEvent, emit, names } = setup();

		typingEvent('ann');
		typingEvent('bob', 5000, 't-2');
		emit(ChatsSocketMessage.ThreadMessage, {
			id: 'm-1',
			threadId: 't-1',
			sender: peer('ann'),
		});

		expect(names()).toEqual([]);
	});

	it('sends typing at most once per window, and again right after stopTyping', () => {
		const { typing, sendTyping } = setup();

		typing.notifyTyping();
		typing.notifyTyping();
		vi.advanceTimersByTime(3999);
		typing.notifyTyping();
		expect(sendTyping).toHaveBeenCalledOnce();
		expect(sendTyping).toHaveBeenCalledWith({
			timeoutMs: 6000,
		});

		vi.advanceTimersByTime(1);
		typing.notifyTyping('Hel');
		expect(sendTyping).toHaveBeenLastCalledWith({
			timeoutMs: 6000,
			previewText: 'Hel',
		});

		typing.stopTyping();
		typing.notifyTyping();
		expect(sendTyping).toHaveBeenCalledTimes(3);
	});

	it('dispose unsubscribes and drops pending expiries', () => {
		const { typing, typingEvent, handlers } = setup();
		const listener = vi.fn();
		typing.subscribe(listener);
		typingEvent('ann');
		listener.mockClear();

		typing.dispose();
		vi.advanceTimersByTime(10_000);
		typingEvent('bob');

		expect(
			[
				...handlers.values(),
			].every((set) => set.size === 0),
		).toBe(true);
		expect(listener).not.toHaveBeenCalled();
	});
});
