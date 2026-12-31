// origin: siso build. What a phone needs to put the business on its home screen: what it is called, the colour of its first moment,
// its icon in every size, and the script that stays awake. All of it is asked for without a sign-in, and says no more than the door does.
import { frameOf } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import type { House } from '../base/model.ts'
import type { Keep } from './sql.ts'
import { frameScript } from './frame.ts'
import { WORKER } from './worker.ts'

/** The sizes an icon is drawn in: Apple's, the home screen's, the one it grows from, and the small white shape beside a notice. */
export const SIZES = ['180', '192', '512', 'badge'] as const
export const MOST_ICON = 400_000
export const iconFile = (size: string) => `app-icon-${size}`
const isPng = (bytes: Uint8Array) => [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((one, n) => bytes[n] === one)
/** A picture as it was drawn on the owner's page, or null when it is something else. */
export const readIcon = (size: unknown, bytes: Uint8Array | null) => (bytes && SIZES.includes(size as (typeof SIZES)[number]) && isPng(bytes) ? bytes : null)

export function manifest({ name, line, look, frame, lang, icon }: House) {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en), ground = frameOf(look, frame), at = (size: string) => `/app/icon/${size}.png?v=${icon}`
  const short = [...name].length <= 12 ? name : (name.split(/\s+/).reduce((all, one) => (`${all} ${one}`.trim().length <= 12 ? `${all} ${one}`.trim() : all), '') || [...name].slice(0, 12).join(''))
  return {
    id: '/', name, short_name: short, ...(line ? { description: line } : {}), lang, dir: 'auto', start_url: '/#/home', scope: '/', display: 'standalone', background_color: ground, theme_color: ground, categories: ['business', 'productivity'], launch_handler: { client_mode: 'focus-existing' },
    icons: icon ? ['192', '512'].flatMap((size) => (['any', 'maskable'] as const).map((purpose) => ({ src: at(size), sizes: `${size}x${size}`, type: 'image/png', purpose }))) : [],
    shortcuts: [{ name: t('My day', 'Hôm nay'), url: '/#/day' }, { name: t('Chat', 'Trò chuyện'), url: '/#/talk' }, { name: t('Inbox', 'Hộp thư'), url: '/#/inbox' }].map((one) => ({ ...one, ...(icon ? { icons: [{ src: at('192'), sizes: '192x192', type: 'image/png' }] } : {}) })),
  }
}
/** `GET /app/…`. Null when there is no such thing. */
export async function appFile(path: string, box: Box, keep: Keep, behind?: string): Promise<Response | null> {
  const house = box.one('house', 'house')!
  if (path === 'manifest.webmanifest') return new Response(JSON.stringify(manifest(house)), { headers: { 'content-type': 'application/manifest+json; charset=utf-8', 'cache-control': 'no-cache' } })
  // Asked for from below "/": it says itself that it may look after all of the site.
  if (path === 'sw.js') return new Response(WORKER, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache', 'service-worker-allowed': '/' } })
  if (path === 'frame.js' && behind) return new Response(frameScript(behind), { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache' } })
  const size = /^icon\/(\w+)\.png$/.exec(path)?.[1], file = size && SIZES.includes(size as (typeof SIZES)[number]) ? await keep.file(iconFile(size)) : null
  return file ? new Response(file.bytes, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=604800', 'content-length': String(file.bytes.length) } }) : null
}
