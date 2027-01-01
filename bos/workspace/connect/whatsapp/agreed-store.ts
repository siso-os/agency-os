// origin: siso build. Owner-only opt-in store for WhatsApp agreed items.
// Strict privacy invariants:
// 1. Default picked chat list is EMPTY — zero messages are opened, fetched, or stored until picked.
// 2. Raw message text lives ONLY in the server's scoped KV (`own-whatsapp/agreed/state`), never broadcast to clients.
// 3. `outsideAi` is OFF by default; no message text leaves the server unless the owner explicitly flips it on.
// 4. Unpicking a chat immediately deletes all stored messages, pending/dismissed items, and synced Inbox rows for that JID.
import type { Box } from '../../src/base/box.ts'
import { dayIn, zoneOf } from '../../src/base/clock.ts'
import { newId } from '../../src/base/model.ts'
import { fold } from '../../src/base/words.ts'
import { write as writeDoc } from '../../src/docs/write.ts'
import { jot, tasksTable, whoOf } from '../../src/mine/api.ts'
import type { ScopedKv } from '../../src/own/sdk.ts'
import {
  DEFAULT_AGREED_STATE,
  extractAgreements,
  toAgreedView,
  type AgreedItem,
  type AgreedMsg,
  type AgreedState,
  type AgreedSummaryView,
  type ExternalAiFn,
} from './agreed.ts'
import { jidFor, type LinkChat, type LinkMessage, type WhatsappLinkConfig } from './wire.ts'

const STATE_KEY = 'agreed/state'
const MAX_MSGS_PER_CHAT = 200
const MAX_ITEMS = 120
const BASE_TIMEOUT = 15_000

const authHeaders = (token: string) => ({ authorization: `Bearer ${token}` })

export interface AgreedChatOption extends LinkChat {
  picked: boolean
  messageCount: number
}

export interface AgreedStoreOptions {
  box: Box
  inTurn: <T>(run: () => Promise<T>) => Promise<T>
  getConfig: () => Promise<WhatsappLinkConfig | null>
  kv?: ScopedKv
  fetch?: typeof fetch
  askAi?: ExternalAiFn
}

function purgeInboxForJid(box: Box, jid: string): number {
  let dropped = 0
  for (const thread of box.all('thread')) {
    if (thread.wire !== 'whatsapp') continue
    if (thread.who.user !== jid && jidFor(thread) !== jid) continue
    for (const turn of box.all('turn')) {
      if (turn.thread === thread.id) {
        box.drop('turn', turn.id)
        dropped += 1
      }
    }
    box.drop('thread', thread.id)
  }
  return dropped
}

export function createAgreedStore({
  box,
  inTurn,
  getConfig,
  kv,
  fetch: fetchFn = fetch,
  askAi,
}: AgreedStoreOptions) {
  let memState: AgreedState | null = null
  let chain: Promise<unknown> = Promise.resolve()

  const serialize = <T>(run: () => Promise<T>): Promise<T> => {
    const next = chain.then(run, run)
    chain = next.catch(() => {})
    return next
  }

  async function load(): Promise<AgreedState> {
    if (kv) {
      const raw = await kv.get(STATE_KEY)
      if (!raw) return DEFAULT_AGREED_STATE()
      try {
        const parsed = JSON.parse(raw) as Partial<AgreedState>
        return {
          picked: Array.isArray(parsed.picked) ? [...new Set(parsed.picked.filter((x) => typeof x === 'string' && x.includes('@')))] : [],
          pickedNames: parsed.pickedNames && typeof parsed.pickedNames === 'object' ? { ...parsed.pickedNames } : {},
          outsideAi: parsed.outsideAi === true,
          restrictInbox: parsed.restrictInbox === true,
          messages: parsed.messages && typeof parsed.messages === 'object' ? { ...parsed.messages } : {},
          items: Array.isArray(parsed.items) ? parsed.items : [],
          dismissedIds: Array.isArray(parsed.dismissedIds) ? parsed.dismissedIds : [],
          ...(typeof parsed.lastScanAt === 'number' ? { lastScanAt: parsed.lastScanAt } : {}),
          ...(typeof parsed.lastError === 'string' ? { lastError: parsed.lastError } : {}),
        }
      } catch {
        return DEFAULT_AGREED_STATE()
      }
    }
    return memState ? structuredClone(memState) : DEFAULT_AGREED_STATE()
  }

  async function save(state: AgreedState): Promise<void> {
    const raw = JSON.stringify(state)
    if (kv) await kv.put(STATE_KEY, raw)
    else memState = structuredClone(state)
  }

  /** Used by the Inbox bridge when `restrictInbox` is turned on by the owner picker. Returns null when picker was never activated. */
  async function inboxAllowlist(): Promise<string[] | null> {
    const state = await load()
    return state.restrictInbox ? [...state.picked] : null
  }

  async function summary(): Promise<AgreedSummaryView> {
    return toAgreedView(await load())
  }

  /** Lists chat titles/JIDs ONLY. Never opens or fetches any message body. */
  async function listChats(): Promise<{ ok: boolean; chats: AgreedChatOption[]; error?: string }> {
    const config = await getConfig()
    if (!config) return { ok: false, chats: [], error: 'Chưa thiết lập kết nối WhatsApp.' }
    const state = await load()
    const picked = new Set(state.picked)
    try {
      const res = await fetchFn(`${config.url.replace(/\/+$/, '')}/chats?limit=200`, {
        headers: authHeaders(config.token),
        signal: AbortSignal.timeout(BASE_TIMEOUT),
      })
      if (!res.ok) return { ok: false, chats: [], error: `Không đọc được danh sách cuộc trò chuyện (HTTP ${res.status}).` }
      const data = (await res.json()) as { chats?: LinkChat[] }
      const chats = (data.chats ?? [])
        .filter((c) => c.jid && c.jid !== 'status@broadcast' && !c.jid.endsWith('@broadcast'))
        .map((c) => ({
          ...c,
          picked: picked.has(c.jid),
          messageCount: state.messages[c.jid]?.length ?? 0,
        }))
        .sort((a, b) => Number(b.picked) - Number(a.picked) || (b.lastTs ?? 0) - (a.lastTs ?? 0))
      return { ok: true, chats }
    } catch {
      return { ok: false, chats: [], error: 'Hiện chưa kết nối được với WhatsApp.' }
    }
  }

  /** Pick or unpick a chat. Unpicking IMMEDIATELY wipes everything read from that chat. */
  const setPicked = (jid: string, picked: boolean, name?: string) =>
    serialize(async (): Promise<{ ok: boolean; state: AgreedSummaryView; error?: string }> => {
      const cleanJid = jid.trim()
      if (!cleanJid || !cleanJid.includes('@') || cleanJid === 'status@broadcast' || cleanJid.endsWith('@broadcast')) {
        return { ok: false, state: toAgreedView(await load()), error: 'Mã cuộc trò chuyện không hợp lệ.' }
      }
      const state = await load()
      state.restrictInbox = true
      if (picked) {
        if (!state.picked.includes(cleanJid)) state.picked.push(cleanJid)
        if (name?.trim()) state.pickedNames[cleanJid] = name.trim()
      } else {
        state.picked = state.picked.filter((one) => one !== cleanJid)
        delete state.pickedNames[cleanJid]
        delete state.messages[cleanJid]
        state.items = state.items.filter((one) => one.chat !== cleanJid)
        state.dismissedIds = state.dismissedIds.filter((id) => !id.startsWith(`${cleanJid}:`))
        await inTurn(async () => {
          purgeInboxForJid(box, cleanJid)
          await box.settled()
        })
      }
      await save(state)
      return { ok: true, state: toAgreedView(state) }
    })

  /** Owner-only switch controlling whether masked text may be sent to an outside AI. */
  const setOutsideAi = (outsideAi: boolean) =>
    serialize(async (): Promise<{ ok: boolean; state: AgreedSummaryView }> => {
      const state = await load()
      state.outsideAi = outsideAi === true
      await save(state)
      return { ok: true, state: toAgreedView(state) }
    })

  /** Fetch & extract commitments strictly for explicitly picked chats ONLY. */
  const scanPicked = (onlyJid?: string, ownerName?: string) =>
    serialize(async (): Promise<{ ok: boolean; status: number; scanned: number; added: number; state: AgreedSummaryView; error?: string }> => {
      const state = await load()
      if (onlyJid && !state.picked.includes(onlyJid)) {
        return { ok: false, status: 403, scanned: 0, added: 0, state: toAgreedView(state), error: 'Cuộc trò chuyện này chưa được chọn để đọc.' }
      }
      const targets = onlyJid ? [onlyJid] : [...state.picked]
      if (!targets.length) {
        return { ok: true, status: 200, scanned: 0, added: 0, state: toAgreedView(state) }
      }
      const config = await getConfig()
      if (!config) {
        return { ok: false, status: 503, scanned: 0, added: 0, state: toAgreedView(state), error: 'Chưa thiết lập kết nối WhatsApp.' }
      }

      const base = config.url.replace(/\/+$/, '')
      const todayIso = dayIn(Date.now(), zoneOf(box))
      const dismissed = new Set(state.dismissedIds)
      const existingById = new Map(state.items.map((one) => [one.id, one]))
      let scanned = 0
      let added = 0
      let failed = 0

      for (const jid of targets) {
        try {
          const res = await fetchFn(`${base}/chats/${encodeURIComponent(jid)}/messages?limit=80`, {
            headers: authHeaders(config.token),
            signal: AbortSignal.timeout(BASE_TIMEOUT),
          })
          if (!res.ok) {
            failed += 1
            continue
          }
          const data = (await res.json()) as { chat?: LinkChat; messages?: LinkMessage[] }
          const chatName = data.chat?.name?.trim() || state.pickedNames[jid] || jid
          state.pickedNames[jid] = chatName

          const prevMsgs = state.messages[jid] ?? []
          const msgMap = new Map(prevMsgs.map((m) => [m.id, m]))
          for (const raw of data.messages ?? []) {
            if (!raw.id || raw.deleted || raw.agent) continue
            const text = (raw.text ?? '').trim()
            if (!text) continue
            const ts = raw.ts > 0 ? (raw.ts < 1e12 ? raw.ts * 1000 : raw.ts) : Date.now()
            msgMap.set(raw.id, {
              id: raw.id,
              chat: jid,
              chatName,
              sender: raw.senderName?.trim() || (raw.fromMe ? (ownerName || 'Tôi') : chatName),
              fromMe: !!raw.fromMe,
              ts,
              text,
            })
          }
          const mergedMsgs = [...msgMap.values()].sort((a, b) => a.ts - b.ts).slice(-MAX_MSGS_PER_CHAT)
          state.messages[jid] = mergedMsgs
          scanned += 1

          const extracted = await extractAgreements(mergedMsgs, todayIso, {
            outsideAi: state.outsideAi,
            ownerName,
            dismissedIds: dismissed,
            askAi,
          })
          for (const one of extracted) {
            if (existingById.has(one.id) || dismissed.has(one.id)) continue
            existingById.set(one.id, one)
            added += 1
          }
        } catch {
          failed += 1
        }
      }

      state.items = [...existingById.values()].sort((a, b) => b.ts - a.ts).slice(0, MAX_ITEMS)
      state.lastScanAt = Date.now()
      state.lastError = failed > 0 ? 'Một số cuộc trò chuyện chưa phản hồi.' : undefined
      await save(state)
      return { ok: true, status: 200, scanned, added, state: toAgreedView(state) }
    })

  /** One-tap confirmation: saves into Knowledge as a private note OR creates a Task OR dismisses. */
  const confirmItem = (
    ownerId: string,
    input: { id: string; as: 'note' | 'task' | 'dismiss'; who?: string; what?: string; byWhen?: string },
  ) =>
    serialize(async (): Promise<{ ok: boolean; status: number; item?: AgreedItem; docId?: string; rowId?: string; state: AgreedSummaryView; error?: string }> => {
      const state = await load()
      const idx = state.items.findIndex((one) => one.id === input.id)
      if (idx < 0) return { ok: false, status: 404, state: toAgreedView(state), error: 'Không tìm thấy mục thỏa thuận này.' }
      const item = state.items[idx]!
      const whoLabel = input.who?.trim() || item.who
      const whatText = input.what?.trim() || item.what
      const byWhen = input.byWhen?.trim() ?? item.byWhen

      if (input.as === 'dismiss') {
        item.state = 'dismissed'
        if (!state.dismissedIds.includes(item.id)) state.dismissedIds.push(item.id)
        await save(state)
        return { ok: true, status: 200, item, state: toAgreedView(state) }
      }

      if (input.as === 'note') {
        const now = Date.now()
        const docId = item.docId || `wa-${newId()}`
        const title = `Thỏa thuận (${item.chatName}): ${whatText.slice(0, 64)}`
        const lines = [
          `Cuộc trò chuyện: ${item.chatName}`,
          `Người liên quan: ${whoLabel}`,
          `Nội dung: ${whatText}`,
          ...(byWhen ? [`Hạn: ${byWhen}`] : []),
        ]
        await inTurn(async () => {
          if (!box.one('doc', docId)) {
            box.put('doc', {
              id: docId,
              parent: null,
              order: box.all('doc').length,
              title,
              body: writeDoc(lines.join('\n')),
              only: [ownerId],
              // Keep private note closed to outside AI unless owner explicitly enabled outside AI for WhatsApp.
              noAi: !state.outsideAi,
              by: ownerId,
              at: now,
              made: now,
            })
          }
          await box.settled()
        })
        item.who = whoLabel
        item.what = whatText
        if (byWhen) item.byWhen = byWhen
        item.state = 'saved_note'
        item.docId = docId
        await save(state)
        return { ok: true, status: 200, item, docId, state: toAgreedView(state) }
      }

      // input.as === 'task'
      const table = tasksTable(box.all('table'))
      if (!table || !whoOf(table)) {
        return { ok: false, status: 412, state: toAgreedView(state), error: 'Cửa hàng chưa có bảng Công việc. Bạn có thể lưu thành ghi chú riêng.' }
      }
      const foldedWho = fold(whoLabel)
      const matched = box.all('person').find((p) => !p.left && p.access !== 'guest' && fold(p.name) === foldedWho)
      const title = matched ? whatText : `${whoLabel}: ${whatText}`
      const targetWho = matched ? [matched.id] : [ownerId]
      let rowId = item.rowId
      await inTurn(async () => {
        if (!rowId || !box.one('row', rowId)) {
          const prevMe = box.me
          box.me = ownerId
          try {
            const row = jot(box, {
              title: title.slice(0, 200),
              who: targetWho,
              ...(item.dueDay ? { day: item.dueDay } : {}),
              table: table.id,
              values: {},
              marks: [],
            })
            rowId = row?.id
          } finally {
            box.me = prevMe
          }
        }
        await box.settled()
      })
      if (!rowId) return { ok: false, status: 500, state: toAgreedView(state), error: 'Chưa tạo được việc mới.' }
      item.who = whoLabel
      item.what = whatText
      if (byWhen) item.byWhen = byWhen
      item.state = 'saved_task'
      item.rowId = rowId
      await save(state)
      return { ok: true, status: 200, item, rowId, state: toAgreedView(state) }
    })

  /** Test/read helper to confirm raw stored messages for a JID are strictly empty after unpick. */
  async function storedCount(jid: string): Promise<number> {
    const state = await load()
    return state.messages[jid]?.length ?? 0
  }

  return { summary, listChats, setPicked, setOutsideAi, scanPicked, confirmItem, inboxAllowlist, storedCount }
}

export type AgreedStore = ReturnType<typeof createAgreedStore>
