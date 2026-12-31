/// <reference types="vite/client" />
// origin: siso build. Self-declared server door for this business's whatsapp-link connection.
// Answers under /api/own/whatsapp/* and hooks into Agency OS's Inbox postRoom through OwnDoor.bridge.
// All live state lives inside the per-server bridge closure so multiple businesses in one process stay strictly isolated.
import { isOn } from '../../src/own/block.ts'
import { door, type Door, type OwnBridge, type OwnDoor } from '../../src/server/own.ts'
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

function handleWith(link: WhatsappBridge): Door {
  return async (request, who) => {
    const { pathname } = new URL(request.url)
    if (request.method === 'GET' && pathname === '/status') return Response.json(await link.status())
    if (request.method === 'POST' && pathname === '/sync') return Response.json({ synced: await link.sync() })
    if (who.access !== 'owner') return Response.json({ why: 'An owner sets up WhatsApp Link.' }, { status: 403 })
    if (request.method === 'GET' && pathname === '/qr') return Response.json(await link.qr())
    if (request.method === 'POST' && pathname === '/pair') return Response.json(await link.pair())
    return Response.json({ why: 'Not found.' }, { status: 404 })
  }
}

export const bridge: OwnBridge = ({ box, inTurn, getKeys, env, fetch: way }) => {
  const link = openWhatsappLink({
    box,
    inTurn,
    getConfig: async () => resolveWhatsappConfig(env, await getKeys(), DEFAULTS),
    isEnabled: () => isOn(box.one('house', 'house')!, 'whatsapp'),
    fetch: way,
    // A server that sleeps between touches (`siso online`) holds no line: it asks for what is new each time it looks.
    sse: !env('BOS_SLEEPS'),
  })
  link.start()
  return {
    whatsapp: () => link.wire(),
    open: handleWith(link),
    stop: () => link.stop(),
  }
}

/** Fallback door when invoked without a live server bridge (e.g., direct unit call). */
export default door(async (request, who, box, getKeys) => {
  const link = openWhatsappLink({
    box,
    inTurn: async (run) => run(),
    getConfig: async () => resolveWhatsappConfig((name) => process.env[name], await getKeys(), DEFAULTS),
    isEnabled: () => isOn(box.one('house', 'house')!, 'whatsapp'),
    sse: false,
    pollMs: 0,
  })
  return handleWith(link)(request, who, box, getKeys)
})
