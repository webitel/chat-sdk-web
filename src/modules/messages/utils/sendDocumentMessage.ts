import castArray from 'lodash/castArray';

import type { ServiceConfig } from '../../configs';
import { getMessagesService } from '../api/Messages.api';
import type {
	MessageSendDocumentParams,
	MessageSendDocumentRawResponse,
} from '../types/Message.types';
import { resolveUploadKey } from './resolveUploadKey';

const sendDocumentMessage = async (
	config: ServiceConfig,
	params: MessageSendDocumentParams,
): Promise<MessageSendDocumentRawResponse> => {
	const { files, uploaded, body, ...rest } = params;
	const messagesService = getMessagesService(config);

	// files already in storage go by reference: nothing to upload
	if (uploaded) {
		if (uploaded.length === 0) {
			throw new Error(
				'At least one file is required to send a document message',
			);
		}
		return messagesService.sendDocumentMessage({
			...rest,
			body,
			documents: [
				...uploaded,
			],
		});
	}

	const filesArr = castArray(files);
	const uploadKey = resolveUploadKey(rest.to);

	if (filesArr.length === 0) {
		throw new Error('At least one file is required to send a document message');
	}

	const uploadedFiles = await messagesService.uploadFiles(uploadKey, filesArr);

	const uploadedDocuments = uploadedFiles.map((file) => ({
		fileName: file.name,
		id: `${file.id}`,
		mimeType: file.mime,
		sizeBytes: `${file.size}`,
	}));

	return messagesService.sendDocumentMessage({
		...rest,
		body,
		documents: uploadedDocuments,
	});
};

export { sendDocumentMessage };
