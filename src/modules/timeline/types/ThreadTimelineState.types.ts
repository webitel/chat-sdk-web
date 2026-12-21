import type {
	MessageDeleteResponse,
	MessageEditResponse,
	MessageInteractiveCallbackResponse,
	MessageSetReactionResponse,
	MessageUploadedFile,
} from '../../messages/types/Message.types';
import type { ChatsSocketMessage } from '../../socket/enums/ChatsSocketMessage.enum';
import type {
	ISocketMessage,
	SocketInteractiveCallbackEventPayload,
	SocketMessageDeletedEventPayload,
	SocketMessageEditedEventPayload,
	SocketMessageReactionEventPayload,
	SocketMessageStatusEventPayload,
} from '../../socket/types/ChatsSocketClientEventsPayload.types';
import type { SocketMessageModel } from '../../socket/types/models/SocketMessageModel.types';
import type { TimelineAction } from '../enums/TimelineAction.enum';
import type { ChatMessage, ChatMessageFailure } from './ChatMessage.types';

/** How far one member has read and received the thread, by `seq`. */
export interface ThreadMemberReadState {
	readonly readUpToSeq?: number;
	readonly deliveredUpToSeq?: number;
}

/**
 * One thread's messages and read state, as the timeline update functions keep
 * it. Never changed in place: each update returns a new state, and keeps the
 * identity of every message it did not change.
 */
export interface ThreadTimelineState {
	readonly threadId: string;
	/** oldest first, by `seq`; a failed one without a `seq` by `createdAt` among them; ones on their way come last */
	readonly messages: readonly ChatMessage[];
	/** by member id */
	readonly readStates: Readonly<Record<string, ThreadMemberReadState>>;
	/** whether older history may exist beyond the first message */
	readonly hasOlder: boolean;
}

/** The socket events a timeline applies; events for other threads are ignored. */
export type TimelineSocketEvent =
	| {
			name: typeof ChatsSocketMessage.ThreadMessage;
			payload: ISocketMessage | SocketMessageModel;
	  }
	| {
			name: typeof ChatsSocketMessage.MessageEdited;
			payload: SocketMessageEditedEventPayload;
	  }
	| {
			name: typeof ChatsSocketMessage.MessageDeleted;
			payload: SocketMessageDeletedEventPayload;
	  }
	| {
			name: typeof ChatsSocketMessage.MessageReaction;
			payload: SocketMessageReactionEventPayload;
	  }
	| {
			name: typeof ChatsSocketMessage.MessageStatus;
			payload: SocketMessageStatusEventPayload;
	  }
	| {
			name: typeof ChatsSocketMessage.InteractiveCallback;
			payload: SocketInteractiveCallbackEventPayload;
	  };

/**
 * The caller's own actions, applied from their response, so the sender sees
 * the result whether or not the socket echoes it back.
 */
export type TimelineActionResult =
	| {
			action: typeof TimelineAction.Edit;
			messageId: string;
			body: string;
			response: MessageEditResponse;
	  }
	| {
			action: typeof TimelineAction.Delete;
			messageId: string;
			response: MessageDeleteResponse;
	  }
	| {
			action: typeof TimelineAction.React;
			messageId: string;
			response: MessageSetReactionResponse;
	  }
	/** the caller pressed a button of an interactive message */
	| {
			action: typeof TimelineAction.AnswerInteractive;
			messageId: string;
			response: MessageInteractiveCallbackResponse;
	  }
	/** shown at once, as `sending`; its `id` is the `sendId` until confirmed */
	| {
			action: typeof TimelineAction.Send;
			message: ChatMessage & {
				sendId: string;
			};
	  }
	/**
	 * the send's files are in storage: its unsent message keeps their ids, so
	 * a retry sends the same files by reference even when the server's copy
	 * never came
	 */
	| {
			action: typeof TimelineAction.Uploaded;
			sendId: string;
			files: readonly MessageUploadedFile[];
	  }
	| {
			action: typeof TimelineAction.Sent;
			sendId: string;
			messageId: string;
	  }
	/** the send was rejected: the unsent message becomes `failed` */
	| {
			action: typeof TimelineAction.SendFailed;
			sendId: string;
			/** why; `send_failed` when not given */
			failure?: ChatMessageFailure;
	  }
	/** the caller aborted the send: the unsent message is removed */
	| {
			action: typeof TimelineAction.SendAborted;
			sendId: string;
	  };
