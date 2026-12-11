import type { ThreadModel } from '../../threads/types/Thread.types';
import {
	applyReadStates,
	createTimelineState,
} from '../state/threadTimelineState';
import type { ThreadTimelineState } from '../types/ThreadTimelineState.types';

/**
 * A thread's read positions by member id, as a timeline snapshot's
 * `readStates` holds them: for a history shown without a timeline (a closed
 * chat), to pass to `getMessageDelivery`. Read states without a member id are
 * left out.
 */
export const toReadStates = (
	thread: Pick<ThreadModel, 'readStates'>,
): ThreadTimelineState['readStates'] =>
	applyReadStates(createTimelineState(''), thread.readStates ?? []).readStates;
