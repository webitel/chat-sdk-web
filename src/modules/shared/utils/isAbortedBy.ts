import { isCancel } from 'axios';

/**
 * The request failed because `signal` aborted it: the abort's own reason, or
 * axios' cancel error. Any other failure after an abort is not, so a request
 * that had already gone out keeps its own outcome.
 */
export const isAbortedBy = (
	err: unknown,
	signal: AbortSignal | undefined,
): boolean => !!signal?.aborted && (err === signal.reason || isCancel(err));
