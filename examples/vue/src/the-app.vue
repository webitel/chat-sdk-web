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
        :connection="connection"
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
          :has-older="hasOlder"
          :send-error="sendError"
          :typing="typing"
          :action-error="actionError"
          @send="sendMessage"
          @typing="notifyTyping"
          @load-older="loadOlder"
          @edit="editMessage"
          @delete="deleteMessage"
          @react="toggleReaction"
          @press="pressButton"
          @discard="discardMessage"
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
import { ChatsSocketConnectionStatus } from '@webitel/chat-web-sdk';
import { computed, onBeforeUnmount, ref } from 'vue';

import AppHeader from './components/app-header.vue';
import ChatSidebar from './components/chat-sidebar.vue';
import ChatWindow from './components/chat-window.vue';
import ConnectForm from './components/connect-form.vue';
import MyMembershipEvents from './components/my-membership-events.vue';
import { useActiveChat } from './composables/use-active-chat';
import { useSocket } from './composables/use-socket';

const { connection, connect, disconnect, onMemberLeft } = useSocket();
// messages, edits, deletes, reactions, typing and catch-up are kept by the
// SDK's thread timeline: the app only renders them and passes actions on
const {
	activeChat,
	messages,
	messagesLoading,
	messagesError,
	hasOlder,
	sendError,
	actionError,
	typing,
	selectThread,
	selectContact,
	closeActiveChat,
	clearActiveThread,
	loadOlder,
	sendMessage,
	notifyTyping,
	editMessage,
	deleteMessage,
	toggleReaction,
	pressButton,
	discardMessage,
} = useActiveChat();

const connectError = ref<string | null>(null);

// a drop keeps the chat on screen: the header shows the reconnect
const showConnectForm = computed(
	() => !connection.value.authenticated && !connection.value.reconnecting,
);

const isConnecting = computed(
	() =>
		connection.value.status === ChatsSocketConnectionStatus.Connecting ||
		connection.value.status === ChatsSocketConnectionStatus.Connected,
);

const stopMemberLeftListener = onMemberLeft((payload) => {
	clearActiveThread(payload.threadId);
});

async function handleConnect(wsUrl: string, httpUrl: string, token: string) {
	connectError.value = null;
	try {
		await connect(wsUrl, httpUrl, token);
	} catch (err) {
		connectError.value = err instanceof Error ? err.message : String(err);
	}
}

async function handleDisconnect() {
	// the open thread follows this client: stop before it goes
	closeActiveChat();
	await disconnect();
}

onBeforeUnmount(() => {
	stopMemberLeftListener();
	closeActiveChat();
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
