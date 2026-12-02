import type { ServiceConfig } from '../configs';
import {
	findLeftThread,
	type ILeftThread,
	type LeftThreadSearchParams,
	type LeftThreadSearchResult,
	searchLeft,
} from './modules/left';
import {
	fetchMemberPermissions,
	givePreview,
	type IThreadMember,
	removeFromPreview,
	type ThreadGivePreviewParams,
	type ThreadGivePreviewResponse,
	type ThreadMemberPermissions,
	type ThreadMemberPermissionsUpdate,
	type ThreadRemoveFromPreviewParams,
	type ThreadUpgradePreviewParams,
	updateMemberPermissions,
	upgradePreviewToFullMember,
} from './modules/members';
import { addMember } from './modules/members/utils/addMember';
import { removeMember } from './modules/members/utils/removeMember';
import { transfer } from './modules/members/utils/transfer';
import {
	addTag,
	removeTag,
	removeTagById,
	searchTags,
	snooze,
	type ThreadTagModel,
	type ThreadTagSearchParams,
	type ThreadTagSearchResult,
	unsnooze,
} from './modules/tags';
import { flushVariables } from './modules/variables/utils/flushVariables';
import { locateVariables } from './modules/variables/utils/locateVariables';
import { searchVariables } from './modules/variables/utils/searchVariables';
import { setVariables } from './modules/variables/utils/setVariables';
import type {
	IThread,
	ThreadAddMemberParams,
	ThreadAddMemberResponse,
	ThreadFlushVariablesParams,
	ThreadRemoveMemberParams,
	ThreadRemoveMemberResponse,
	ThreadSearchParams,
	ThreadSearchResult,
	ThreadSearchVariablesParams,
	ThreadSearchVariablesResponse,
	ThreadSetVariablesParams,
	ThreadTransferParams,
	ThreadTransferResponse,
	ThreadVariablesResponse,
} from './types/Thread.types';
import type {
	ThreadCountersParams,
	ThreadCountersResult,
	ThreadCreateParams,
	ThreadSetCrmContactResponse,
	ThreadUnreadSummary,
} from './types/ThreadManagement.types';
import { createNewThread } from './utils/createNewThread';
import { fetchThread, fetchThreads } from './utils/fetchThreads';
import {
	fetchCounters,
	fetchUnreadSummary,
	handBackToBot,
	setCrmContact,
	takeOverFromBot,
} from './utils/threadManagement';

interface IThreadsService {
	fetchThread: (threadId: string) => Promise<IThread>;
	fetchThreads: (params?: ThreadSearchParams) => Promise<ThreadSearchResult>;
	addMember: (
		threadId: string,
		params: ThreadAddMemberParams,
	) => Promise<ThreadAddMemberResponse>;
	removeMember: (
		threadId: string,
		params: ThreadRemoveMemberParams,
	) => Promise<ThreadRemoveMemberResponse>;
	transfer: (
		threadId: string,
		params: ThreadTransferParams,
	) => Promise<ThreadTransferResponse>;
	locateVariables: (threadId: string) => Promise<ThreadVariablesResponse>;
	setVariables: (
		threadId: string,
		params: ThreadSetVariablesParams,
	) => Promise<ThreadVariablesResponse>;
	flushVariables: (
		threadId: string,
		params: ThreadFlushVariablesParams,
	) => Promise<ThreadVariablesResponse>;
	searchVariables: (
		params?: ThreadSearchVariablesParams,
	) => Promise<ThreadSearchVariablesResponse>;
	searchLeft: (
		params?: LeftThreadSearchParams,
	) => Promise<LeftThreadSearchResult>;
	findLeftThread: (threadId: string) => Promise<ILeftThread | null>;
	snooze: (threadId: string) => Promise<void>;
	unsnooze: (threadId: string) => Promise<void>;
	addTag: (threadId: string, tag: string) => Promise<ThreadTagModel>;
	removeTag: (threadId: string, tag: string) => Promise<void>;
	removeTagById: (tagId: string) => Promise<void>;
	searchTags: (
		params?: ThreadTagSearchParams,
	) => Promise<ThreadTagSearchResult>;
	/** A direct thread with `direct.member`; returns it as an `IThread`. */
	createThread: (params: ThreadCreateParams) => Promise<IThread>;
	/** Chat panel tab totals: `all`, `active`, `snoozed`. */
	fetchCounters: (
		params?: ThreadCountersParams,
	) => Promise<ThreadCountersResult>;
	fetchUnreadSummary: () => Promise<ThreadUnreadSummary>;
	setCrmContact: (
		threadId: string,
		crmContactId: string,
	) => Promise<ThreadSetCrmContactResponse>;
	takeOverFromBot: (threadId: string) => Promise<void>;
	handBackToBot: (threadId: string) => Promise<void>;
	givePreview: (
		threadId: string,
		params: ThreadGivePreviewParams,
	) => Promise<ThreadGivePreviewResponse>;
	removeFromPreview: (
		threadId: string,
		params: ThreadRemoveFromPreviewParams,
	) => Promise<void>;
	upgradePreviewToFullMember: (
		threadId: string,
		params: ThreadUpgradePreviewParams,
	) => Promise<IThreadMember>;
	fetchMemberPermissions: (
		threadId: string,
		memberId: string,
	) => Promise<ThreadMemberPermissions>;
	updateMemberPermissions: (
		threadId: string,
		memberId: string,
		update: ThreadMemberPermissionsUpdate,
	) => Promise<ThreadMemberPermissions>;
}

export function createThreadsService(config: ServiceConfig): IThreadsService {
	return {
		fetchThread: (threadId: string) => fetchThread(config, threadId),
		fetchThreads: (params?: ThreadSearchParams) => fetchThreads(config, params),
		addMember: (threadId: string, params: ThreadAddMemberParams) =>
			addMember(config)(threadId, params),
		removeMember: (threadId: string, params: ThreadRemoveMemberParams) =>
			removeMember(config)(threadId, params),
		transfer: (threadId: string, params: ThreadTransferParams) =>
			transfer(config)(threadId, params),
		locateVariables: (threadId: string) => locateVariables(config)(threadId),
		setVariables: (threadId: string, params: ThreadSetVariablesParams) =>
			setVariables(config)(threadId, params),
		flushVariables: (threadId: string, params: ThreadFlushVariablesParams) =>
			flushVariables(config)(threadId, params),
		searchVariables: (params?: ThreadSearchVariablesParams) =>
			searchVariables(config)(params),
		searchLeft: (params?: LeftThreadSearchParams) => searchLeft(config)(params),
		findLeftThread: (threadId: string) => findLeftThread(config)(threadId),
		snooze: (threadId: string) => snooze(config)(threadId),
		unsnooze: (threadId: string) => unsnooze(config)(threadId),
		addTag: (threadId: string, tag: string) => addTag(config)(threadId, tag),
		removeTag: (threadId: string, tag: string) =>
			removeTag(config)(threadId, tag),
		removeTagById: (tagId: string) => removeTagById(config)(tagId),
		searchTags: (params?: ThreadTagSearchParams) => searchTags(config)(params),
		createThread: (params: ThreadCreateParams) =>
			createNewThread(config, params),
		fetchCounters: (params?: ThreadCountersParams) =>
			fetchCounters(config, params),
		fetchUnreadSummary: () => fetchUnreadSummary(config),
		setCrmContact: (threadId: string, crmContactId: string) =>
			setCrmContact(config, threadId, crmContactId),
		takeOverFromBot: (threadId: string) => takeOverFromBot(config, threadId),
		handBackToBot: (threadId: string) => handBackToBot(config, threadId),
		givePreview: (threadId: string, params: ThreadGivePreviewParams) =>
			givePreview(config)(threadId, params),
		removeFromPreview: (
			threadId: string,
			params: ThreadRemoveFromPreviewParams,
		) => removeFromPreview(config)(threadId, params),
		upgradePreviewToFullMember: (
			threadId: string,
			params: ThreadUpgradePreviewParams,
		) => upgradePreviewToFullMember(config)(threadId, params),
		fetchMemberPermissions: (threadId: string, memberId: string) =>
			fetchMemberPermissions(config)(threadId, memberId),
		updateMemberPermissions: (
			threadId: string,
			memberId: string,
			update: ThreadMemberPermissionsUpdate,
		) => updateMemberPermissions(config)(threadId, memberId, update),
	};
}
