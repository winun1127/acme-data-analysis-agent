import type { UIMessage } from "ai";
import { useSyncExternalStore } from "react";

export type Meta = { model?: string; seconds?: number; tokens?: number };
export type Message = UIMessage<Meta>;
export type SavedChat = { id: string; title: string; updatedAt: number; messages: Message[] };
type State = { chats: SavedChat[]; running: string | null; left: number | null };

/** 대화는 방문자의 브라우저에만 저장한다. 서버로 보내지 않는다. */
const STORE = "acme-chats-v2";
const LIMIT = 20;
const EMPTY: State = { chats: [], running: null, left: null };
let state: State | undefined;
const listeners = new Set<() => void>();

const load = (): SavedChat[] => { try { const v = JSON.parse(localStorage.getItem(STORE) ?? "[]") as SavedChat[]; return Array.isArray(v) ? v : []; } catch { return []; } };
const get = () => (state ??= { ...EMPTY, chats: load() });
function set(patch: Partial<State>) {
  state = { ...get(), ...patch };
  if (patch.chats) {
    // 저장 공간이 모자라면 오래된 대화부터 버린다.
    for (let n = patch.chats.length; n >= 0; n--) { try { localStorage.setItem(STORE, JSON.stringify(patch.chats.slice(0, n))); break; } catch { /* 하나 줄여 다시 시도 */ } }
  }
  for (const l of listeners) l();
}
function subscribe(listener: () => void) {
  const sync = (e: StorageEvent) => { if (e.key === STORE) { state = { ...get(), chats: load() }; listener(); } };
  listeners.add(listener); window.addEventListener("storage", sync);
  return () => { listeners.delete(listener); window.removeEventListener("storage", sync); };
}

export const useChats = () => useSyncExternalStore(subscribe, get, () => EMPTY);
export const findChat = (id: string) => get().chats.find((c) => c.id === id);
export function saveChat(id: string, messages: Message[], title?: string) {
  const old = findChat(id);
  if (old && !title && old.messages.length === messages.length && JSON.stringify(old.messages.at(-1)) === JSON.stringify(messages.at(-1))) return;
  // 답변을 받는 동안 지운 대화를 되살리지 않는다.
  if (!old && !title) return;
  set({ chats: [{ id, title: title ?? old!.title, updatedAt: Date.now(), messages }, ...get().chats.filter((c) => c.id !== id)].slice(0, LIMIT) });
}
export const renameChat = (id: string, title: string) => set({ chats: get().chats.map((c) => (c.id === id ? { ...c, title } : c)) });
export const deleteChat = (id: string) => set({ chats: get().chats.filter((c) => c.id !== id) });
export const setRunning = (running: string | null) => { if (get().running !== running) set({ running }); };
export const setLeft = (left: number) => set({ left });
