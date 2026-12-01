<template>
  <div class="app">
    <ConnectForm
      v-if="showConnectForm"
      :loading="isConnecting"
      :error="connectError"
      @connect="handleConnect"
    />
    <template v-else>
      <AppHeader
        :status="socketStatus"
        @disconnect="handleDisconnect"
      />
      <div class="layout">
        <ChatSidebar
          :active-chat="activeChat"
          @select-thread="selectThread"
          @select-contact="selectContact"
        />
        <ChatWindow
          :active-chat="activeChat"
          :messages="messages"
          :messages-loading="messagesLoading"
          :messages-error="messagesError"
          :send-error="sendError"
          :is-sending="isSending"
          :reactions="reactions"
          :typing="Object.values(typing)"
          :action-error="actionError"
          @send="sendMessage"
          @typing="notifyTyping"
          @edit="editMessage"
          @delete="deleteMessage"
          @react="toggleReaction"
          @press="pressButton"
        />
      </div>
      <MyMembershipEvents />
    </template>
  </div>
</template>

<script
  setup
  lang="ts"
>
import {
	ChatsSocketConnectionStatus,
	ChatsSocketMessage,
} from '@webitel/chat-web-sdk';
import { computed, onBeforeUnmount, ref } from 'vue';

import AppHeader from './components/app-header.vue';
import ChatSidebar from './components/chat-sidebar.vue';
import ChatWindow from './components/chat-window.vue';
import ConnectForm from './components/connect-form.vue';
import MyMembershipEvents from './components/my-membership-events.vue';
import {
	resetUpdatesCursor,
	startUpdatesCursor,
	useActiveChat,
} from './composables/use-active-chat';
import { useSocket } from './composables/use-socket';

const {
	socketStatus,
	connect,
	disconnect,
	onThreadMessage,
	onMemberLeft,
	onSocketEvent,
	onReconnected,
} = useSocket();
const {
	activeChat,
	messages,
	messagesLoading,
	messagesError,
	sendError,
	isSending,
	selectThread,
	selectContact,
	clearActiveThread,
	appendSocketMessage,
	reactions,
	typing,
	applyMessageEdited,
	applyMessageDeleted,
	applyReaction,
	applyTyping,
	catchUp,
	sendMessage,
	actionError,
	notifyTyping,
	editMessage,
	deleteMessage,
	toggleReaction,
	pressButton,
} = useActiveChat();

const connectError = ref<string | null>(null);

const showConnectForm = computed(
	() => socketStatus.value !== ChatsSocketConnectionStatus.Connected,
);

const isConnecting = computed(
	() => socketStatus.value === ChatsSocketConnectionStatus.Connecting,
);

const stopMsgListener = onThreadMessage(appendSocketMessage);
const stopMemberLeftListener = onMemberLeft((payload) => {
	clearActiveThread(payload.threadId);
});
const stopLiveListeners = [
	onSocketEvent(ChatsSocketMessage.MessageEdited, applyMessageEdited),
	onSocketEvent(ChatsSocketMessage.MessageDeleted, applyMessageDeleted),
	onSocketEvent(ChatsSocketMessage.MessageReaction, applyReaction),
	onSocketEvent(ChatsSocketMessage.Typing, applyTyping),
	// the first Connected starts the catch-up cursor; messages move it on
	onSocketEvent(ChatsSocketMessage.Connected, ({ updatesCursor }) => {
		startUpdatesCursor(updatesCursor);
	}),
	// missed events: ask what changed instead of re-reading everything
	onSocketEvent(ChatsSocketMessage.Resync, ({ cursor }) => {
		void catchUp(cursor);
	}),
	onReconnected(() => {
		void catchUp();
	}),
];

async function handleConnect(wsUrl: string, httpUrl: string, token: string) {
	connectError.value = null;
	try {
		await connect(wsUrl, httpUrl, token);
	} catch (err) {
		connectError.value = err instanceof Error ? err.message : String(err);
	}
}

async function handleDisconnect() {
	await disconnect();
	resetUpdatesCursor();
}

onBeforeUnmount(() => {
	stopMsgListener();
	stopMemberLeftListener();
	stopLiveListeners.forEach((stop) => {
		stop();
	});
	disconnect();
});
</script>

<style scoped>
.app {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.layout {
  flex: 1;
  display: flex;
  min-height: 0;
}
</style>
