<template>
  <div class="bubble">
    <div class="meta">
      <span class="sender">{{ senderName }}</span>
      <span class="time">{{ formattedTime }}</span>
      <span
        v-if="Number(message.editedAt) > 0"
        class="time"
      >edited</span>
      <span
        v-if="message.status === 'sending'"
        class="time"
      >sending…</span>
      <span
        v-else-if="message.status === 'failed'"
        class="failed"
      >
        not sent ·
        <button
          type="button"
          class="action"
          @click="$emit('discard')"
        >discard</button>
      </span>
      <span
        v-if="canAct"
        class="actions"
      >
        <button
          v-for="emoji in quickReactions"
          :key="emoji"
          type="button"
          class="action"
          :title="`React ${emoji}`"
          @click="$emit('react', emoji)"
        >{{ emoji }}</button>
        <button
          type="button"
          class="action"
          title="Edit"
          @click="askEdit"
        >✎</button>
        <button
          type="button"
          class="action"
          title="Delete"
          @click="askDelete"
        >✕</button>
      </span>
    </div>
    <div
      v-if="message.deleted"
      class="body deleted"
    >Message deleted</div>
    <div
      v-else-if="message.body"
      class="body"
    >{{ message.body }}</div>
    <div
      v-if="message.images && message.images.length"
      class="attachments"
    >
      <div class="attach-label">Images</div>
      <div class="image-grid">
        <a
          v-for="(img, i) in message.images"
          :key="i"
          class="image-wrap"
          :href="img.url"
          target="_blank"
          rel="noopener noreferrer"
        >
          <img
            class="image"
            :src="img.url"
            :alt="img.mime || 'image'"
            loading="lazy"
          />
        </a>
      </div>
    </div>
    <div
      v-if="message.documents && message.documents.length"
      class="attachments"
    >
      <div class="attach-label">Files</div>
      <ul class="file-list">
        <li
          v-for="(doc, i) in message.documents"
          :key="i"
        >
          <a
            :href="doc.url"
            target="_blank"
            rel="noopener noreferrer"
            class="file-link"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
            </svg>
            {{ doc.name || 'Unnamed file' }}
          </a>
          <span
            v-if="doc.size"
            class="file-size"
          >{{ formatSize(doc.size) }}</span>
        </li>
      </ul>
    </div>
    <div
      v-if="buttonRows.length"
      class="buttons"
    >
      <div
        v-for="(row, r) in buttonRows"
        :key="r"
        class="button-row"
      >
        <button
          v-for="button in row"
          :key="button.id"
          type="button"
          class="interactive-button"
          @click="$emit('press', button.id, button.data)"
        >{{ button.label }}</button>
      </div>
    </div>
    <div
      v-if="message.reactions?.length"
      class="reactions"
    >
      <span
        v-for="r in message.reactions"
        :key="r.emoji"
        class="reaction"
        :class="{ mine: r.reactedByMe }"
      >{{ r.emoji }} {{ r.count }}</span>
    </div>
  </div>
</template>

<script
  setup
  lang="ts"
>
import { computed } from 'vue';

import type { ChatMessage } from '../composables/use-active-chat';

const props = defineProps<{
	message: ChatMessage;
}>();

const emit = defineEmits<{
	edit: [
		body: string,
	];
	delete: [];
	react: [
		emoji: string,
	];
	press: [
		buttonCode: string,
		callbackData?: string,
	];
	/** drop a message whose send failed */
	discard: [];
}>();

const quickReactions = [
	'👍',
	'❤️',
	'😂',
];

/** the part of `interactive` the demo renders: callback buttons */
type InteractiveMarkup = {
	markup?: {
		rows?: {
			buttons?: {
				id?: string;
				label?: string;
				callback?: {
					data?: string;
				};
			}[];
		}[];
	};
};

const buttonRows = computed(() =>
	(
		(props.message.interactive as InteractiveMarkup | undefined)?.markup
			?.rows ?? []
	)
		.map((row) =>
			(row.buttons ?? [])
				.filter((button) => button.id && button.callback)
				.map((button) => ({
					id: button.id as string,
					label: button.label || button.id,
					data: button.callback?.data,
				})),
		)
		.filter((row) => row.length),
);

function askEdit() {
	const body = window.prompt('Edit message', props.message.body ?? '');
	if (body?.trim() && body !== props.message.body) emit('edit', body);
}

function askDelete() {
	if (window.confirm('Delete this message?')) emit('delete');
}

const senderName = computed(() => {
	const contact = props.message.sender?.contact;
	if (contact) return contact.name || contact.username || 'Unknown';
	// a message this client is still sending has no sender yet
	return props.message.sendId ? 'You' : 'Unknown';
});

/** a message not yet on the server, or deleted, has nothing to act on */
const canAct = computed(
	() =>
		!props.message.deleted &&
		props.message.status !== 'sending' &&
		props.message.status !== 'failed',
);

const formattedTime = computed(() => {
	const raw = props.message.createdAt;
	if (!raw) return '';
	const date = new Date(Number(raw));
	return date.toLocaleTimeString([], {
		hour: '2-digit',
		minute: '2-digit',
	});
});

function formatSize(bytes: number | string) {
	const n = Number(bytes);
	if (n < 1024) return `${n} B`;
	if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
	return `${(n / 1048576).toFixed(1)} MB`;
}
</script>

<style scoped>
.failed {
  font-size: 11px;
  color: #b91c1c;
}

.deleted {
  font-style: italic;
  color: #9ca3af;
}

.actions {
  margin-left: auto;
  display: none;
  gap: 2px;
}

.bubble:hover .actions {
  display: inline-flex;
}

.action {
  border: none;
  background: transparent;
  cursor: pointer;
  font-size: 12px;
  padding: 0 3px;
  color: #6b7280;
}

.action:hover {
  color: #111827;
}

.buttons {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.button-row {
  display: flex;
  gap: 4px;
}

.interactive-button {
  flex: 1;
  padding: 4px 10px;
  border-radius: 8px;
  border: 1px solid #bfdbfe;
  background: #eff6ff;
  color: #1d4ed8;
  font-size: 13px;
  cursor: pointer;
}

.reactions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.reaction {
  padding: 1px 8px;
  border-radius: 999px;
  border: 1px solid #e5e7eb;
  background: #fff;
  font-size: 12px;
}

.reaction.mine {
  border-color: #93c5fd;
  background: #eff6ff;
}

.bubble {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 14px;
  border-radius: 12px;
  background: #f9fafb;
  border: 1px solid #f3f4f6;
  max-width: 80%;
  word-break: break-word;
}

.meta {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.sender {
  font-size: 12px;
  font-weight: 600;
  color: #374151;
}

.time {
  font-size: 11px;
  color: #9ca3af;
}

.body {
  font-size: 14px;
  color: #111827;
  line-height: 1.5;
  white-space: pre-wrap;
}

.attachments {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.attach-label {
  font-size: 11px;
  font-weight: 600;
  color: #9ca3af;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.image-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.image-wrap {
  display: block;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid #e5e7eb;
}

.image {
  display: block;
  width: auto;
  height: auto;
  max-width: 200px;
  max-height: 160px;
  object-fit: cover;
}

.file-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.file-list li {
  display: flex;
  align-items: center;
  gap: 6px;
}

.file-link {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #1f7aff;
  text-decoration: none;
}

.file-link:hover {
  text-decoration: underline;
}

.file-size {
  font-size: 11px;
  color: #9ca3af;
}
</style>
