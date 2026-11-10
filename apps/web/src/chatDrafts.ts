import { useSyncExternalStore } from 'react';

/**
 * What someone has typed in a chat composer and not sent yet, per chat ("new" is the composer of a chat not started yet).
 * It lives outside the screens, so going to another section or chat and coming back finds the text where it was, and the
 * chat list can mark the chats that have one. Kept for the tab's session only, and cleared when the person signs out.
 */
export const NEW_CHAT_DRAFT = 'new';
const STORAGE = 'zorg.chat-drafts';

function stored(): Record<string, string> {
  try {
    const value = JSON.parse(sessionStorage.getItem(STORAGE) ?? '{}') as unknown;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].trim() !== ''));
  } catch { return {}; }
}

let drafts: Record<string, string> = stored();
const listeners = new Set<() => void>();

function commit(next: Record<string, string>) {
  drafts = next;
  try { sessionStorage.setItem(STORAGE, JSON.stringify(next)); } catch { /* Drafts still work for this page without storage. */ }
  listeners.forEach(listener => listener());
}

export const getChatDraft = (key: string) => drafts[key] ?? '';

/** Saves the text; empty or blank text removes the draft. */
export function setChatDraft(key: string, text: string) {
  if (!text.trim()) {
    if (!(key in drafts)) return;
    const { [key]: _removed, ...rest } = drafts;
    commit(rest);
  } else if (drafts[key] !== text) commit({ ...drafts, [key]: text });
}

export function clearChatDrafts() {
  if (Object.keys(drafts).length) commit({});
}

/** The chats that currently have an unsent message, re-rendering when that changes. */
export function useChatDrafts(): Record<string, string> {
  return useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => drafts);
}
