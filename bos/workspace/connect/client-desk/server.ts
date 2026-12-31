/// <reference types="vite/client" />
// origin: siso build. Self-declared server door for this business's client-desk page panel.
import { isOn } from '../../src/own/block.ts'
import { door, type OwnDoor } from '../../src/server/own.ts'
import { fetchClientDeskStatus, resolveClientDeskConfig } from './client.ts'
import { CONFIG, type ClientDeskDefaults } from './config.ts'

let ownConfig: ClientDeskDefaults | undefined
try {
  ownConfig = Object.values(import.meta.glob<{ CONFIG?: ClientDeskDefaults }>('../../own/client-desk/config.ts', { eager: true }))[0]?.CONFIG
} catch { /* plain Node without Vite */ }
const DEFAULTS: ClientDeskDefaults = { ...CONFIG, ...ownConfig }

export const keys: NonNullable<OwnDoor['keys']> = {
  name: 'Client Desk page',
  line: ['Link this business’s client-desk status page inside the workspace', 'Liên kết trang tiến độ client-desk ngay trong không gian làm việc'],
  fields: [
    { id: 'url', label: ['Client page URL', 'Địa chỉ trang khách'], shape: /^https?:\/\/[^\s"'<>]{4,500}$/i, like: 'https://status.example.com', env: 'CLIENT_DESK_URL' },
    { id: 'key', label: ['Look or desk key (optional)', 'Khoá xem trang (tuỳ chọn)'], secret: true, optional: true, env: 'CLIENT_DESK_KEY' },
  ],
}

export default door(async (request, _who, box, getKeys) => {
  const { pathname } = new URL(request.url)
  if (request.method !== 'GET' || pathname !== '/status') {
    return Response.json({ why: 'Not found.' }, { status: 404 })
  }
  const enabled = isOn(box.one('house', 'house')!, 'client-desk')
  const config = resolveClientDeskConfig((name) => process.env[name], await getKeys(), DEFAULTS)
  return Response.json(await fetchClientDeskStatus(config, enabled))
})
