import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeSocketClient } from '../../socket/__tests__/helpers/fakeSocketClient';
import { ChatsSocketMessage } from '../../socket/enums/ChatsSocketMessage.enum';
import { createThreadTyping } from '../createThreadTyping';
import { createTypingTracker } from '../createTypingTracker';
import { peer } from './helpers/fixtures';

const setup = () => {
	const socket = createFakeSocketClient();
	const tracker = createTypingTracker({
		socket,
	});
	const typingEvent = (threadId: string, from: string, timeoutMs = 5000) =>
		socket.emit(ChatsSocketMessage.Typing, {
			threadId,
			from: peer(from),
			timeoutMs,
		});
	const names = (threadId: string) =>
		tracker.getThread(threadId).map(({ member }) => member.id);
	return {
		socket,
		tracker,
		typingEvent,
		names,
	};
};

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

describe('createTypingTracker', () => {
	it('tracks who is typing in every thread, each with its own expiry', () => {
		const { tracker, typingEvent, names } = setup();

		typingEvent('t-1', 'ann');
		typingEvent('t-2', 'bob', 2000);
		typingEvent('t-2', 'cat');

		expect(tracker.getSnapshot().byThread).toEqual({
			't-1': [
				{
					member: peer('ann'),
				},
			],
			't-2': [
				{
					member: peer('bob'),
				},
				{
					member: peer('cat'),
				},
			],
		});

		vi.advanceTimersByTime(2000);
		expect(names('t-2')).toEqual([
			'cat',
		]);
		vi.advanceTimersByTime(3000);
		expect(tracker.getSnapshot().byThread).toEqual({});
		expect(names('t-1')).toEqual([]);
	});

	it("ends a member's typing when their message arrives in that thread only", () => {
		const { socket, typingEvent, names } = setup();
		typingEvent('t-1', 'ann');
		typingEvent('t-2', 'ann');

		socket.emit(ChatsSocketMessage.ThreadMessage, {
			id: 'm-1',
			threadId: 't-1',
			sender: peer('ann'),
		});

		expect(names('t-1')).toEqual([]);
		expect(names('t-2')).toEqual([
			'ann',
		]);
	});

	it("keeps a thread's array while only other threads change", () => {
		const { tracker, typingEvent } = setup();
		typingEvent('t-1', 'ann');
		const before = tracker.getThread('t-1');
		const empty = tracker.getThread('t-9');

		typingEvent('t-2', 'bob');

		expect(tracker.getThread('t-1')).toBe(before);
		expect(tracker.getThread('t-9')).toBe(empty);
	});

	it('feeds a thread typing store without a socket subscription of its own', () => {
		const { socket, tracker, typingEvent } = setup();
		const listenersBefore = socket.listenerCount();
		const typing = createThreadTyping({
			thread: {
				id: 't-1',
				sendTyping: vi.fn(async () => {}),
			},
			tracker,
		});
		const listener = vi.fn();
		typing.subscribe(listener);

		typingEvent('t-2', 'bob');
		expect(listener).not.toHaveBeenCalled();
		typingEvent('t-1', 'ann');
		expect(listener).toHaveBeenCalledOnce();
		expect(typing.getSnapshot().typing).toBe(tracker.getThread('t-1'));
		expect(socket.listenerCount()).toBe(listenersBefore);

		// disposing the thread leaves the app's tracker running
		typing.dispose();
		typingEvent('t-2', 'cat');
		expect(tracker.getThread('t-2')).toHaveLength(2);
	});

	it('dispose unsubscribes and drops pending expiries', () => {
		const { socket, tracker, typingEvent } = setup();
		typingEvent('t-1', 'ann');
		const listener = vi.fn();
		tracker.subscribe(listener);

		tracker.dispose();
		vi.advanceTimersByTime(10_000);
		typingEvent('t-1', 'bob');

		expect(socket.listenerCount()).toBe(0);
		expect(listener).not.toHaveBeenCalled();
	});
});
