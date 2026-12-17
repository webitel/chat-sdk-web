/**
 * `TimelineActionResult.action`: the caller's own actions a timeline
 * applies, as `ChatsSocketMessage` names the socket events it applies.
 */
export const TimelineAction = {
	/** shown at once, as `sending` */
	Send: 'send',
	/** a send's files are in storage: the unsent message gets their ids */
	Uploaded: 'uploaded',
	/** the server confirmed a send */
	Sent: 'sent',
	SendFailed: 'sendFailed',
	/** the caller aborted a send before it went out: it is removed */
	SendAborted: 'sendAborted',
	Edit: 'edit',
	Delete: 'delete',
	React: 'react',
	/** a button of an interactive message was pressed */
	AnswerInteractive: 'answerInteractive',
} as const;

export type TimelineAction =
	(typeof TimelineAction)[keyof typeof TimelineAction];
