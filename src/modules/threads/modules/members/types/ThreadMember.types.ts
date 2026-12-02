import type {
	WebitelImApiGatewayV1AddMemberResponse as ThreadAddMemberResponse,
	WebitelImApiGatewayV1ThreadMember as ThreadMemberRawModel,
	WebitelImApiGatewayV1RemoveMemberResponse as ThreadRemoveMemberResponse,
	WebitelImApiGatewayV1TransferResponse as ThreadTransferResponse,
} from '@webitel/api-services/gen/models';
import type {
	ContactModel,
	IContact,
} from '../../../../contacts/types/Contact.types';
import type {
	ThreadMemberPermissions,
	ThreadMemberPermissionsUpdate,
} from './ThreadMemberAccess.types';

type ThreadMemberModel = ThreadMemberRawModel & {
	id: NonNullable<ThreadMemberRawModel['id']>;
	contact: ContactModel;
};

interface IThreadMember extends Omit<ThreadMemberModel, 'contact'> {
	contact: IContact;
	removeFromThread: () => Promise<ThreadRemoveMemberResponse>;
	/** What this member may do in the thread (`canSendMessages`, …). */
	fetchPermissions: () => Promise<ThreadMemberPermissions>;
	/** Changes only the flags given; returns the member's permissions after it. */
	updatePermissions: (
		update: ThreadMemberPermissionsUpdate,
	) => Promise<ThreadMemberPermissions>;
}

type ThreadAddMemberParams = Required<
	Pick<ThreadMemberModel, 'contact' | 'role'>
>;

/** `DELETE /v1/threads/{threadId}/members/{memberId}` */
type ThreadRemoveMemberParams = Required<Pick<ThreadMemberModel, 'id'>>;

/** `POST /v1/threads/{threadId}/transfer` */
type ThreadTransferParams = Required<
	Pick<ThreadMemberModel, 'contact' | 'role'>
>;

export type {
	IThreadMember,
	ThreadAddMemberParams,
	ThreadAddMemberResponse,
	ThreadMemberModel,
	ThreadRemoveMemberParams,
	ThreadRemoveMemberResponse,
	ThreadTransferParams,
	ThreadTransferResponse,
};
