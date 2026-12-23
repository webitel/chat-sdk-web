import { applyTransform } from '@webitel/api-services/api/transformers';

import type { ServiceConfig } from '../../configs';
import {
	camelToSnakeKeys,
	snakeToCamelKeys,
	userDataKeys,
} from '../../shared/utils/keysOnlyTransforms';
import type {
	ContactSearchParams,
	ContactSearchRawResult,
} from '../types/Contact.types';

interface IContactsApiService {
	getContactsList: (
		params?: ContactSearchParams,
	) => Promise<ContactSearchRawResult>;
}

export const getContactsService = ({
	axiosInstance,
}: ServiceConfig): IContactsApiService => {
	return {
		getContactsList: async (
			params: ContactSearchParams = {},
		): Promise<ContactSearchRawResult> => {
			const transformedParams = applyTransform(params, [
				camelToSnakeKeys({
					// `fields` names response fields, written in camelCase like the rest of the SDK
					convertArrayValues: [
						'fields',
					],
				}),
			]);

			const response = await axiosInstance.get('/v1/contacts', {
				params: transformedParams,
			});
			return applyTransform(response.data, [
				snakeToCamelKeys({
					skipKeys: userDataKeys,
				}),
			]);
		},
	};
};
