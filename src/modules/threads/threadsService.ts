import type { ServiceConfig } from '../configs';
import {
	findLeftThread,
	type ILeftThread,
	type LeftThreadSearchParams,
	type LeftThreadSearchResult,
	searchLeft,
} from './modules/left';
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
import { fetchThread, fetchThreads } from './utils/fetchThreads';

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
	};
}
