import castArray from 'lodash/castArray';

import type { ServiceConfig } from '../../configs';
import { getMessagesService } from '../api/Messages.api';
import { MessageUploadError } from '../classes/MessageUploadError.class';
import type {
	MessageMediaUploadedFile,
	MessageSendDocumentParams,
	MessageSendDocumentRawResponse,
	MessageStorageUploadedFile,
	MessageUploadedFile,
	MessageUploadOptions,
} from '../types/Message.types';
import { resolveUploadKey } from './resolveUploadKey';

/** rejects like axios does for an aborted request */
const throwIfAborted = (signal: AbortSignal | undefined) => {
	if (signal?.aborted) {
		throw signal.reason ?? new DOMException('Aborted', 'AbortError');
	}
};

const fromMediaFile = (
	file: MessageMediaUploadedFile,
): MessageUploadedFile => ({
	fileName: file.name,
	id: file.fileId,
	mimeType: file.mimeType,
	sizeBytes: `${file.size}`,
});

const fromStorageFile = (
	file: MessageStorageUploadedFile,
): MessageUploadedFile => ({
	fileName: file.name,
	id: `${file.id}`,
	mimeType: file.mime,
	sizeBytes: `${file.size}`,
});

const sendDocumentMessage = async (
	config: ServiceConfig,
	params: MessageSendDocumentParams,
): Promise<MessageSendDocumentRawResponse> => {
	const { files, uploaded, body, onProgress, onUploaded, signal, ...rest } =
		params;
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

	// files already in storage go by reference: nothing to upload
	if (uploaded) {
		if (uploaded.length === 0) {
			throw new Error(
				'At least one file is required to send a document message',
			);
		}
		throwIfAborted(signal);
		return messagesService.sendDocumentMessage({
			...rest,
			body,
			documents: [
				...uploaded,
			],
		});
	}

	const filesArr = castArray(files);

	if (filesArr.length === 0) {
		throw new Error('At least one file is required to send a document message');
	}

	const rethrowUpload = (err: unknown): never => {
		if (signal?.aborted) throw err;
		throw new MessageUploadError(err);
	};

	// the IM media endpoint when configured (takes a guest's token), else storage
	let uploadedDocuments: MessageUploadedFile[];
	if (config.mediaUrl) {
		const mediaFiles = await messagesService
			.uploadMediaFiles(config.mediaUrl, filesArr, ...uploadOptions)
			.catch(rethrowUpload);
		uploadedDocuments = mediaFiles.map(fromMediaFile);
	} else {
		const storageFiles = await messagesService
			.uploadFiles(resolveUploadKey(rest.to), filesArr, ...uploadOptions)
			.catch(rethrowUpload);
		uploadedDocuments = storageFiles.map(fromStorageFile);
	}

	// the caller keeps the ids to send the same files again by reference; a
	// callback that throws must not fail a send whose files are uploaded
	try {
		onUploaded?.(uploadedDocuments);
	} catch (err) {
		console.error('[@webitel/chat-web-sdk] onUploaded threw', err);
	}

	// an abort stops a send that has not gone out; one already going out is
	// not cancelled: the server may have it, and the outcome would be unknown
	throwIfAborted(signal);
	return messagesService.sendDocumentMessage({
		...rest,
		body,
		documents: uploadedDocuments,
	});
};

export { sendDocumentMessage };
