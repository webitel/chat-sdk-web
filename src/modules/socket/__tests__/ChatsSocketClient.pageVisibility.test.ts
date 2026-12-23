import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
	connectedClient,
	drop,
	latestSocket,
	MockWebSocket,
	setupSocketTestEnvironment,
} from './helpers/socketTestUtils';

setupSocketTestEnvironment();

/** a `document` whose visibility the test sets */
class FakeDocument extends EventTarget {
	visibilityState: 'visible' | 'hidden' = 'visible';
}

describe('createChatsSocketClient followPageVisibility', () => {
	let page: FakeDocument;

	beforeEach(() => {
		page = new FakeDocument();
		vi.stubGlobal('document', page);
	});

	const setVisibility = (state: 'visible' | 'hidden') => {
		page.visibilityState = state;
		page.dispatchEvent(new Event('visibilitychange'));
	};

	const slowRetries = {
		reconnect: {
			initialDelay: 20_000,
		},
	};

	it('runs a pending retry as soon as the page is visible again', async () => {
		await connectedClient(slowRetries);
		setVisibility('hidden');
		drop(latestSocket());
		expect(MockWebSocket.instances).toHaveLength(1);

		setVisibility('visible');

		expect(MockWebSocket.instances).toHaveLength(2);
	});

	it('leaves a connected socket alone, and waits while the page is hidden', async () => {
		await connectedClient(slowRetries);
		setVisibility('hidden');
		setVisibility('visible');
		expect(MockWebSocket.instances).toHaveLength(1);

		drop(latestSocket());
		setVisibility('hidden');
		expect(MockWebSocket.instances).toHaveLength(1);
	});

	it('does nothing with followPageVisibility: false, or after disconnect()', async () => {
		await connectedClient({
			...slowRetries,
			followPageVisibility: false,
		});
		drop(latestSocket());
		setVisibility('visible');
		expect(MockWebSocket.instances).toHaveLength(1);

		const client = await connectedClient(slowRetries);
		const count = MockWebSocket.instances.length;
		await client.disconnect();
		setVisibility('visible');
		expect(MockWebSocket.instances).toHaveLength(count);
	});
});
