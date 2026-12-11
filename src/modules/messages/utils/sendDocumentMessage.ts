import castArray from 'lodash/castArray';

import type { ServiceConfig } from '../../configs';
import { getMessagesService } from '../api/Messages.api';
import type {
	MessageSendDocumentParams,
	MessageSendDocumentRawResponse,
	MessageUploadOptions,
} from '../types/Message.types';
import { resolveUploadKey } from './resolveUploadKey';

const sendDocumentMessage = async (
	config: ServiceConfig,
	params: MessageSendDocumentParams,
): Promise<MessageSendDocumentRawResponse> => {
	const { files, uploaded, body, onProgress, signal, ...rest } = params;
	const messagesService = getMessagesService(config);
	// passed on only when given, so a plain send calls exactly as before
	const uploadOptions:
		| [
				MessageUploadOptions,
		  ]
		| [] =
		onProgress || signal
			? [
					{
						onProgress,
						signal,
					},
				]
			: [];
	const sendOptions:
		| [
				Pick<MessageUploadOptions, 'signal'>,
		  ]
		| [] = signal
		? [
				{
					signal,
				},
			]
		: [];

	// files already in storage go by reference: nothing to upload
	if (uploaded) {
		if (uploaded.length === 0) {
			throw new Error(
				'At least one file is required to send a document message',
			);
		}
		return messagesService.sendDocumentMessage(
			{
				...rest,
				body,
				documents: [
					...uploaded,
				],
			},
			...sendOptions,
		);
	}

	const filesArr = castArray(files);

	if (filesArr.length === 0) {
		throw new Error('At least one file is required to send a document message');
	}

	// the IM media endpoint when configured (takes a guest's token), else storage
	const uploadedDocuments = config.mediaUrl
		? (
				await messagesService.uploadMediaFiles(
					config.mediaUrl,
					filesArr,
					...uploadOptions,
				)
			).map((file) => ({
				fileName: file.name,
				id: file.fileId,
				mimeType: file.mimeType,
				sizeBytes: `${file.size}`,
			}))
		: (
				await messagesService.uploadFiles(
					resolveUploadKey(rest.to),
					filesArr,
					...uploadOptions,
				)
			).map((file) => ({
				fileName: file.name,
				id: `${file.id}`,
				mimeType: file.mime,
				sizeBytes: `${file.size}`,
			}));

	return messagesService.sendDocumentMessage(
		{
			...rest,
			body,
			documents: uploadedDocuments,
		},
		...sendOptions,
	);
};

export { sendDocumentMessage };
