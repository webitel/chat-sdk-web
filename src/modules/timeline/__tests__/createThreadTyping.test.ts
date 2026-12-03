import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeSocketClient } from '../../socket/__tests__/helpers/fakeSocketClient';
import { ChatsSocketMessage } from '../../socket/enums/ChatsSocketMessage.enum';
import {
	createThreadTyping,
	type ThreadTypingOptions,
} from '../createThreadTyping';
import { peer } from './helpers/fixtures';

const setup = () => {
	const socket = createFakeSocketClient();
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
		socket.emit(ChatsSocketMessage.Typing, {
			threadId,
			from: peer(from),
			timeoutMs,
		});
	const names = () =>
		typing.getSnapshot().typing.map(({ member }) => member.id);
	return {
		typing,
		emit: socket.emit,
		typingEvent,
		names,
		sendTyping,
		socket,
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
		const { typing, typingEvent, socket } = setup();
		const listener = vi.fn();
		typing.subscribe(listener);
		typingEvent('ann');
		listener.mockClear();

		typing.dispose();
		vi.advanceTimersByTime(10_000);
		typingEvent('bob');

		expect(socket.listenerCount()).toBe(0);
		expect(listener).not.toHaveBeenCalled();
	});
});
