/** What a run of the queue re-fetches. */
export interface RefetchBatch {
	/** these threads */
	readonly ids: readonly string[];
	/** every held thread, `ids` included */
	readonly all: boolean;
	/** the counters */
	readonly counters: boolean;
}

export interface RefetchRequest {
	ids?: readonly string[];
	all?: boolean;
	counters?: boolean;
}

/**
 * Gathers re-fetch requests for `delayMs` and runs them as one batch, so a
 * burst of live events costs one request. A failure is left to the next
 * request to retry; `run` reports nothing back.
 */
export function createRefetchQueue({
	delayMs,
	run,
}: {
	delayMs: number;
	run: (batch: RefetchBatch) => Promise<unknown>;
}) {
	const ids = new Set<string>();
	let all = false;
	let counters = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let running: Promise<void> | undefined;
	let disposed = false;

	const runPending = async () => {
		timer = undefined;
		const batch: RefetchBatch = {
			ids: [
				...ids,
			],
			all,
			counters,
		};
		ids.clear();
		all = false;
		counters = false;
		try {
			await run(batch);
		} catch {
			// the next request retries
		}
	};

	const add = (request: RefetchRequest) => {
		for (const id of request.ids ?? []) ids.add(id);
		all ||= !!request.all;
		counters ||= !!request.counters;
	};

	return {
		/** Adds to the next batch, which runs `delayMs` after the first request. */
		schedule: (request: RefetchRequest) => {
			if (disposed) return;
			add(request);
			if (!ids.size && !all && !counters) return;
			if (timer) return;
			timer = setTimeout(() => {
				running = runPending();
			}, delayMs);
		},
		/** Runs `request` and whatever is pending now, after a run in progress. */
		flush: async (request: RefetchRequest) => {
			if (disposed) return;
			if (timer) clearTimeout(timer);
			timer = undefined;
			add(request);
			await running;
			running = runPending();
			await running;
		},
		dispose: () => {
			disposed = true;
			if (timer) clearTimeout(timer);
			timer = undefined;
		},
	};
}
