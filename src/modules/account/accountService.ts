import type { ServiceConfig } from '../configs';
import { getAccountService } from './api/Account.api';
import type {
	AccountTokenOptions,
	AccountTokenParams,
} from './types/Account.types';
import { fetchAccount } from './utils/fetchAccount';

export function createAccountService(config: ServiceConfig) {
	return {
		getAccount: () => fetchAccount(config),
		/** A new token: a guest's (`clientId` + `identity`) or a refresh. */
		issueToken: (params: AccountTokenParams, options?: AccountTokenOptions) =>
			getAccountService(config).issueToken(params, options),
	};
}
