import type { ServiceConfig } from '../../configs';
import { getThreadManagementService } from '../api/ThreadManagement.api';
import type {
	ThreadCountersParams,
	ThreadCountersResult,
	ThreadSetCrmContactResponse,
	ThreadUnreadSummary,
} from '../types/ThreadManagement.types';

/** `GET /v1/threads/counters` */
const fetchCounters = async (
	config: ServiceConfig,
	params?: ThreadCountersParams,
): Promise<ThreadCountersResult> =>
	getThreadManagementService(config).getCounters(params);

/** `GET /v1/threads/unread` */
const fetchUnreadSummary = async (
	config: ServiceConfig,
): Promise<ThreadUnreadSummary> =>
	getThreadManagementService(config).getUnreadSummary();

/** `PUT /v1/threads/{threadId}/crm_contact` */
const setCrmContact = async (
	config: ServiceConfig,
	threadId: string,
	crmContactId: string,
): Promise<ThreadSetCrmContactResponse> =>
	getThreadManagementService(config).setCrmContact(threadId, crmContactId);

/** `POST /v1/threads/{threadId}/bot/takeover` */
const takeOverFromBot = async (
	config: ServiceConfig,
	threadId: string,
): Promise<void> =>
	getThreadManagementService(config).takeOverFromBot(threadId);

/** `POST /v1/threads/{threadId}/bot/handback` */
const handBackToBot = async (
	config: ServiceConfig,
	threadId: string,
): Promise<void> => getThreadManagementService(config).handBackToBot(threadId);

export {
	fetchCounters,
	fetchUnreadSummary,
	handBackToBot,
	setCrmContact,
	takeOverFromBot,
};
