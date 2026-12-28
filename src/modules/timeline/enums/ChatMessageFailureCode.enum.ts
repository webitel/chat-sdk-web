/**
 * Why a message is `failed` (`ChatMessage.failure.code`). The list is fixed
 * and the same for every channel; a code the SDK does not know reads as
 * `SendFailed` (ADR 12). The values are the backend's codes, except
 * `FileRejected` and `UploadFailed`: the SDK's own, for the files it uploads
 * before a send.
 */
export const ChatMessageFailureCode = {
	/** an attachment exceeds the size limit */
	FileTooLarge: 'file_too_large',
	/** the channel could not fetch or read an attachment */
	FileUnavailable: 'file_unavailable',
	/** the channel does not accept this content or file type */
	UnsupportedMedia: 'unsupported_media',
	/** the recipient blocked the bot, left, or is unreachable */
	RecipientUnavailable: 'recipient_unavailable',
	/** the channel could not be reached */
	ChannelUnavailable: 'channel_unavailable',
	/**
	 * the server refused a file: its type or size (the domain's file policy),
	 * the antivirus, or the storage's rights. Set by the SDK
	 */
	FileRejected: 'file_rejected',
	/** a file did not upload (network, server error): a retry may work. Set by the SDK */
	UploadFailed: 'upload_failed',
	/** any other rejection */
	SendFailed: 'send_failed',
} as const;

export type ChatMessageFailureCode =
	(typeof ChatMessageFailureCode)[keyof typeof ChatMessageFailureCode];
