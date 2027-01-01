/// <reference types="vite/client" />
// origin: siso build. Self-declared server door for this business's whatsapp-link connection.
// Answers under /api/own/whatsapp/* and hooks into Agency OS's Inbox postRoom through OwnDoor.bridge.
// All live state lives inside the per-server bridge closure so multiple businesses in one process stay strictly isolated.
import { isOn } from '../../src/own/block.ts'
import { door, type Door, type OwnBridge, type OwnDoor } from '../../src/server/own.ts'
import { createAgreedStore, type AgreedStore } from './agreed-store.ts'
import { CONFIG, type WhatsappDefaults } from './config.ts'
import { openWhatsappLink, resolveWhatsappConfig, type WhatsappBridge } from './wire.ts'

let ownConfig: WhatsappDefaults | undefined
try {
  ownConfig = Object.values(import.meta.glob<{ CONFIG?: WhatsappDefaults }>('../../own/whatsapp/config.ts', { eager: true }))[0]?.CONFIG
} catch { /* plain Node without Vite */ }
const DEFAULTS: WhatsappDefaults = { ...CONFIG, ...ownConfig }

export const keys: NonNullable<OwnDoor['keys']> = {
  name: 'WhatsApp Link',
  line: ['Connect this business’s WhatsApp number through WhatsApp Link', 'Kết nối số WhatsApp của doanh nghiệp qua WhatsApp Link'],
  fields: [
    { id: 'url', label: ['Link address', 'Địa chỉ máy chủ'], shape: /^https?:\/\/[^\s"'<>]{4,500}$/i, like: 'http://127.0.0.1:5480', env: 'WA_LINK_URL' },
    { id: 'token', label: ['API token', 'Mã API'], secret: true, env: 'WA_LINK_TOKEN' },
    { id: 'chats', label: ['Allowed chats (optional)', 'Đoạn chat cho phép (tuỳ chọn)'], optional: true, env: 'WA_LINK_CHATS' },
  ],
}

async function readBody<T extends Record<string, unknown>>(request: Request): Promise<T> {
  try {
    const parsed = await request.json()
    return parsed && typeof parsed === 'object' ? (parsed as T) : ({} as T)
  } catch {
    return {} as T
  }
}

function handleWith(link: WhatsappBridge, agreed: AgreedStore): Door {
  return async (request, who) => {
    const { pathname } = new URL(request.url)
    if (request.method === 'GET' && pathname === '/status') return Response.json(await link.status())
    if (request.method === 'POST' && pathname === '/sync') return Response.json({ synced: await link.sync() })
    if (who.access !== 'owner') return Response.json({ why: 'An owner sets up WhatsApp Link.' }, { status: 403 })
    if (request.method === 'GET' && pathname === '/qr') return Response.json(await link.qr())
    if (request.method === 'POST' && pathname === '/pair') return Response.json(await link.pair())
    // Owner-only opt-in agreed-items assistant routes.
    if (request.method === 'GET' && pathname === '/agreed') return Response.json(await agreed.summary())
    if (request.method === 'GET' && pathname === '/agreed/chats') return Response.json(await agreed.listChats())
    if (request.method === 'POST' && pathname === '/agreed/pick') {
      const body = await readBody<{ jid?: string; name?: string; picked?: boolean }>(request)
      const res = await agreed.setPicked(String(body.jid ?? ''), body.picked === true, typeof body.name === 'string' ? body.name : undefined)
      return Response.json(res, { status: res.ok ? 200 : 400 })
    }
    if (request.method === 'POST' && pathname === '/agreed/scan') {
      const body = await readBody<{ jid?: string }>(request)
      const res = await agreed.scanPicked(typeof body.jid === 'string' && body.jid.trim() ? body.jid.trim() : undefined, who.name)
      return Response.json(res, { status: res.status })
    }
    if (request.method === 'POST' && pathname === '/agreed/ai') {
      const body = await readBody<{ outsideAi?: boolean }>(request)
      return Response.json(await agreed.setOutsideAi(body.outsideAi === true))
    }
    if (request.method === 'POST' && pathname === '/agreed/confirm') {
      const body = await readBody<{ id?: string; as?: string; who?: string; what?: string; byWhen?: string }>(request)
      const kind = body.as === 'note' || body.as === 'task' || body.as === 'dismiss' ? body.as : null
      if (!body.id || !kind) return Response.json({ ok: false, error: 'Thiếu thông tin xác nhận.' }, { status: 400 })
      const res = await agreed.confirmItem(who.id, {
        id: String(body.id),
        as: kind,
        ...(typeof body.who === 'string' ? { who: body.who } : {}),
        ...(typeof body.what === 'string' ? { what: body.what } : {}),
        ...(typeof body.byWhen === 'string' ? { byWhen: body.byWhen } : {}),
      })
      return Response.json(res, { status: res.status })
    }
    return Response.json({ why: 'Not found.' }, { status: 404 })
  }
}

export const bridge: OwnBridge = ({ box, inTurn, getKeys, env, fetch: way, kv }) => {
  const getConfig = async () => resolveWhatsappConfig(env, await getKeys(), DEFAULTS)
  const agreed = createAgreedStore({ box, inTurn, getConfig, kv, fetch: way })
  const link = openWhatsappLink({
    box,
    inTurn,
    getConfig,
    isEnabled: () => isOn(box.one('house', 'house')!, 'whatsapp'),
    allowlist: () => agreed.inboxAllowlist(),
    fetch: way,
    // A server that sleeps between touches (`siso online`) holds no line: it asks for what is new each time it looks.
    sse: !env('BOS_SLEEPS'),
  })
  link.start()
  return {
    whatsapp: () => link.wire(),
    open: handleWith(link, agreed),
    stop: () => link.stop(),
  }
}

/** Fallback door when invoked without a live server bridge (e.g., direct unit call). */
export default door(async (request, who, box, getKeys) => {
  const getConfig = async () => resolveWhatsappConfig((name) => process.env[name], await getKeys(), DEFAULTS)
  const agreed = createAgreedStore({ box, inTurn: async (run) => run(), getConfig })
  const link = openWhatsappLink({
    box,
    inTurn: async (run) => run(),
    getConfig,
    isEnabled: () => isOn(box.one('house', 'house')!, 'whatsapp'),
    allowlist: () => agreed.inboxAllowlist(),
    sse: false,
    pollMs: 0,
  })
  return handleWith(link, agreed)(request, who, box, getKeys)
})
