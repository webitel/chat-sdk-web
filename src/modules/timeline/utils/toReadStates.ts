import type { ThreadModel } from '../../threads/types/Thread.types';
import type {
	ThreadMemberReadState,
	ThreadTimelineState,
} from '../types/ThreadTimelineState.types';
import { omitUndefined } from './omitUndefined';
import { toNumber } from './toNumber';

/**
 * A REST thread's read positions in the shape `getMessageDelivery` takes.
 *
 * A timeline snapshot already has them, so this is for a history shown
 * without a timeline (a closed chat, messages fetched once): REST sends
 * `thread.readStates` as a list with int64 string seqs, `getMessageDelivery`
 * reads a record by member id with numbers.
 *
 * `[{ memberId: 'ann', readUpToSeq: '5', deliveredUpToSeq: '4' }]`
 * → `{ ann: { readUpToSeq: 5, deliveredUpToSeq: 5 } }`
 *
 * A member who read up to a seq received it, so `deliveredUpToSeq` is never
 * below `readUpToSeq`, as in a timeline snapshot. Read states without a member
 * id are left out.
 */
export const toReadStates = ({
	readStates = [],
}: Pick<ThreadModel, 'readStates'>): ThreadTimelineState['readStates'] => {
	const byMember: Record<string, ThreadMemberReadState> = {};
	for (const readState of readStates) {
		const memberId = readState.memberId ?? readState.member?.id;
		if (!memberId) continue;
		const readUpToSeq = toNumber(readState.readUpToSeq);
		const deliveredUpToSeq = toNumber(readState.deliveredUpToSeq);
		byMember[memberId] = omitUndefined({
			readUpToSeq,
			deliveredUpToSeq:
				readUpToSeq === undefined || deliveredUpToSeq === undefined
					? (deliveredUpToSeq ?? readUpToSeq)
					: Math.max(readUpToSeq, deliveredUpToSeq),
		});
	}
	return byMember;
};
