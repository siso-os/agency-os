// The chat screen's calls to /api/b/chat/* (same origin, the host's session cookie). Every answer is one of four
// truthful states, so the screen never draws what it did not get.
import { chatT } from './i18n'

export type Result<T> =
  | { kind: 'ok'; data: T }
  | { kind: 'signedOut'; message: string }
  | { kind: 'offline'; message: string }
  | { kind: 'error'; status: number; message: string }

export type Author = { pubkey: string; name: string; kind: 'person' | 'bot' | 'system' }
export type Reaction = { emoji: string; count: number; mine: boolean }
export type Message = {
  id: string; room: string; author: Author; text: string; created_at: string; ts: number
  reply_to: string | null; reactions: Reaction[]
  /** 0.2.0: pubkeys @mentioned, a bot's quiet notice, replies to it (history pages only). Optional: an older server omits them. */
  mentions?: string[]; notice?: boolean; reply_count?: number
}
export type RoomCategory = 'general' | 'store' | 'team' | 'automated'
export type RoomRow = { slug: string; name: string; about: string; unread: number; mentions?: number; open_to: string[] | null; category?: RoomCategory }
export type Bot = { name: string; display_name: string; about: string; rooms: string[]; active: boolean }
export type Person = { pubkey: string; name: string; username: string | null; kind: 'person' | 'bot'; last_seen: string | null }
export type Thread = { root: Message; replies: Message[] }
export type SearchResult = { messages: Message[]; searched: number; window: number }
export type Identity = { last_room?: string | null; pubkey: string; name: string; username: string; can_manage: boolean }
export type Page = { messages: Message[]; next: string | null }

export const BASE = '/api/b/chat'

export async function call<T>(path: string, init?: RequestInit): Promise<Result<T>> {
  let res: Response
  try {
    res = await fetch(BASE + path, {
      credentials: 'include',
      ...init,
      headers: { Accept: 'application/json', ...(init?.body ? { 'Content-Type': 'application/json' } : {}) },
    })
  } catch {
    return { kind: 'offline', message: chatT('offline') }
  }
  const text = await res.text()
  let body: unknown = null
  try { body = text ? JSON.parse(text) : null } catch { /* not JSON */ }
  const detail = (body as { detail?: unknown } | null)?.detail
  const message = typeof detail === 'string' ? detail : `${res.status} ${res.statusText}`.trim()
  if (res.ok) return { kind: 'ok', data: body as T }
  if (res.status === 401) return { kind: 'signedOut', message: chatT('sessionEnded') }
  // No chat routes at all: this host has not configured the chat block (CHAT_IDENTITY_SECRET).
  if (res.status === 404 && path === '/bridge/identity') return { kind: 'error', status: 404, message: chatT('chatOff') }
  if ([502, 504].includes(res.status) || (res.status === 500 && !text.trim())) return { kind: 'offline', message: chatT('offline') }
  return { kind: 'error', status: res.status, message }
}

export const post = <T>(path: string, body?: unknown) => call<T>(path, { method: 'POST', body: JSON.stringify(body ?? {}) })
export const del = <T>(path: string) => call<T>(path, { method: 'DELETE' })
