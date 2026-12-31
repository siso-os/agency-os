/// <reference types="vite/client" />
// origin: siso build. Self-declared server door for this business's Task OS panel.
import { isOn } from '../../src/own/block.ts'
import { door, type OwnDoor } from '../../src/server/own.ts'
import { fetchTaskOsStatus, resolveTaskOsConfig } from './client.ts'
import { CONFIG, type TaskOsDefaults } from './config.ts'

let ownConfig: TaskOsDefaults | undefined
try {
  ownConfig = Object.values(import.meta.glob<{ CONFIG?: TaskOsDefaults }>('../../own/task-os/config.ts', { eager: true }))[0]?.CONFIG
} catch { /* plain Node without Vite */ }
const DEFAULTS: TaskOsDefaults = { ...CONFIG, ...ownConfig }

export const keys: NonNullable<OwnDoor['keys']> = {
  name: 'Task OS',
  line: ['Show this business’s Task OS board and link right inside the workspace', 'Hiển thị bảng Task OS và liên kết ngay trong không gian làm việc'],
  fields: [
    { id: 'url', label: ['Task OS address', 'Địa chỉ Task OS'], shape: /^https?:\/\/[^\s"'<>]{4,500}$/i, like: 'http://127.0.0.1:5495', env: 'TASK_OS_URL' },
    { id: 'house', label: ['House ID', 'Mã nhà'], like: 'quay', env: 'TASK_OS_HOUSE' },
    { id: 'token', label: ['API token (optional)', 'Mã API (tuỳ chọn)'], secret: true, optional: true, env: 'TASK_OS_TOKEN' },
    { id: 'pageUrl', label: ['Page URL (optional)', 'Liên kết trang (tuỳ chọn)'], shape: /^https?:\/\/[^\s"'<>]{4,500}$/i, optional: true, env: 'TASK_OS_PAGE_URL' },
  ],
}

export default door(async (request, _who, box, getKeys) => {
  const { pathname } = new URL(request.url)
  if (request.method !== 'GET' || pathname !== '/status') {
    return Response.json({ why: 'Not found.' }, { status: 404 })
  }
  const enabled = isOn(box.one('house', 'house')!, 'task-os')
  const config = resolveTaskOsConfig((name) => process.env[name], await getKeys(), DEFAULTS)
  return Response.json(await fetchTaskOsStatus(config, enabled))
})
