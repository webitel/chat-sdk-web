/**
 * Why a message is `failed` (`ChatMessage.failure.code`). The list is fixed
 * and the same for every channel; a code the SDK does not know reads as
 * `SendFailed` (ADR 12). The values are the backend's codes.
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
	/** any other rejection */
	SendFailed: 'send_failed',
} as const;

export type ChatMessageFailureCode =
	(typeof ChatMessageFailureCode)[keyof typeof ChatMessageFailureCode];
