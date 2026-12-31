import { applyTransform } from '@webitel/api-services/api/transformers';
import axios from 'axios';

import type { ServiceConfig } from '../../configs';
import {
	camelToSnakeKeys,
	snakeToCamelKeys,
	userDataKeys,
} from '../../shared/utils/keysOnlyTransforms';
import type {
	AccountModel,
	AccountTokenOptions,
	AccountTokenParams,
} from '../types/Account.types';

const toAccount = (data: unknown): AccountModel =>
	applyTransform(data, [
		snakeToCamelKeys({
			skipKeys: userDataKeys,
		}),
	]);

/**
 * Current authorization / user context: `GET /v1/auth/token`
 * Uses credentials on the configured `axiosInstance` (e.g. Bearer token).
 */
export const getAccountService = ({
	axiosInstance,
	baseUrl,
}: ServiceConfig) => {
	return {
		getAccount: async (): Promise<AccountModel> => {
			const response = await axiosInstance.get('/v1/auth/token');
			return toAccount(response.data);
		},

		/**
		 * `POST /v1/auth/token`: a new token, e.g. a guest's from the app's
		 * `clientId` and the end-user's `identity`, or a fresh one from a
		 * `refreshToken`.
		 *
		 * Sent with plain axios, not the config's instance: its token getter
		 * must not run (it may be waiting for this very token), and no
		 * `X-Webitel-Access` goes out.
		 */
		issueToken: async (
			params: AccountTokenParams,
			{ headers }: AccountTokenOptions = {},
		): Promise<AccountModel> => {
			const response = await axios
				.post(
					'/v1/auth/token',
					applyTransform(params, [
						camelToSnakeKeys({
							skipKeys: userDataKeys,
						}),
					]),
					{
						baseURL: baseUrl,
						headers,
					},
				)
				.catch((error) => {
					if (error?.config) delete error.config.data;
					return Promise.reject(error);
				});
			return toAccount(response.data);
		},
	};
};
