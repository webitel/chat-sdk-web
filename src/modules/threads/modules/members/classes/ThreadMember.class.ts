import type { ServiceConfig } from '../../../../configs';
import { createContact } from '../../../../contacts/classes/Contact.class';
import {
	assignModelFields,
	defineHiddenField,
} from '../../../../shared/utils/entityFields';
import type { ThreadModel } from '../../../types/Thread.types';
import type {
	IThreadMember,
	ThreadMemberModel,
	ThreadRemoveMemberResponse,
} from '../types/ThreadMember.types';
import type {
	ThreadMemberPermissions,
	ThreadMemberPermissionsUpdate,
} from '../types/ThreadMemberAccess.types';
import {
	fetchMemberPermissions,
	updateMemberPermissions,
} from '../utils/memberAccess';
import { removeMember } from '../utils/removeMember';

class ThreadMember implements IThreadMember {
	private declare readonly _serviceConfig: ServiceConfig;
	private readonly _threadId: ThreadModel['id'];
	id;
	contact;

	constructor(
		rawMember: ThreadMemberModel,
		{
			serviceConfig,
			threadId,
		}: {
			serviceConfig: ServiceConfig;
			threadId: ThreadModel['id'];
		},
	) {
		defineHiddenField(this, '_serviceConfig', serviceConfig);
		this._threadId = threadId;

		const { id, contact, ...rest } = rawMember;
		assignModelFields(this, rest);
		this.id = id;
		this.contact = createContact(contact, {
			serviceConfig,
		});
	}

	async removeFromThread(): Promise<ThreadRemoveMemberResponse> {
		return removeMember(this._serviceConfig)(this.threadId, {
			id: this.id,
		});
	}

	async fetchPermissions(): Promise<ThreadMemberPermissions> {
		return fetchMemberPermissions(this._serviceConfig)(this.threadId, this.id);
	}

	async updatePermissions(
		update: ThreadMemberPermissionsUpdate,
	): Promise<ThreadMemberPermissions> {
		return updateMemberPermissions(this._serviceConfig)(
			this.threadId,
			this.id,
			update,
		);
	}

	get threadId(): ThreadModel['id'] {
		return this._threadId;
	}
}

export function createThreadMember(
	rawMember: ThreadMemberModel,
	{
		serviceConfig,
		threadId,
	}: {
		serviceConfig: ServiceConfig;
		threadId: ThreadModel['id'];
	},
): IThreadMember {
	return new ThreadMember(rawMember, {
		serviceConfig,
		threadId,
	});
}
