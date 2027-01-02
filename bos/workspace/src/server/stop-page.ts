// origin: partner. The page every mail leads to: no more of these, or yes after all. Opening it changes nothing, since a mail program opens
// every link by itself to look at it. Whoever has the address may press; a mail program that has its own button for it presses without a page.
import type { House } from '../base/model.ts'
import { safe } from '../base/html.ts'
import type { Send } from './send.ts'

export const LINES = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" }
export const LOOK = ':root{color-scheme:light dark}body{margin:0;min-height:100dvh;display:grid;place-content:center;padding:24px;box-sizing:border-box;font:16px/1.5 system-ui,sans-serif;text-align:center}h1{margin:0 0 8px;font-size:26px;line-height:1.25;letter-spacing:-.01em;text-wrap:balance}p{margin:0 0 26px;opacity:.7;max-width:42ch}button{min-height:48px;padding:0 26px;border:0;border-radius:12px;background:CanvasText;color:Canvas;font:600 16px system-ui,sans-serif;cursor:pointer}button:focus-visible{outline:3px solid Highlight;outline-offset:3px}'
export async function stopPage(request: Request, send: Pick<Send, 'asked' | 'stop'>, key: string, house: House, read: () => Promise<string>): Promise<Response> {
  const vi = house.lang === 'vi', page = (title: string, line: string, press = '', status = 200) => new Response(request.method === 'HEAD' ? null : `<!doctype html><html lang="${vi ? 'vi' : 'en'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${safe(house.name)}</title><style>${LOOK}</style><main><h1>${safe(title)}</h1><p>${safe(line)}</p>${press}</main></html>`, { status, headers: LINES })
  if (!['GET', 'HEAD', 'POST'].includes(request.method)) return new Response(null, { status: 405, headers: { allow: 'GET, HEAD, POST' } })
  const now = /^[\w-]{10,60}$/.test(key) ? await send.asked(key) : null
  if (!now) return page(vi ? 'Trang này không còn nữa' : 'This page is not here any more', vi ? 'Đường dẫn trong thư đã hết hạn.' : 'The link in that mail is too old.', '', 404)
  let { stopped } = now
  if (request.method === 'POST') { const said = await read(); stopped = new URLSearchParams(said).get('again') !== '1'; await send.stop(key, stopped) }
  const press = (name: string, words: string) => `<form method="post"><button name="${name}" value="1">${safe(words)}</button></form>`
  return stopped
    ? page(vi ? 'Bạn sẽ không nhận thư nữa' : 'You will get no more of these', vi ? `${house.name} sẽ không gửi thư báo cho bạn nữa.` : `${house.name} will not send you any more messages by mail.`, press('again', vi ? 'Nhận lại' : 'Send them after all'))
    : page(vi ? 'Không nhận thư nữa?' : 'No more of these?', vi ? `Thư báo từ ${house.name}, ví dụ khi sắp đến lịch hẹn.` : `Messages by mail from ${house.name}, such as when your visit is near.`, press('stop', vi ? 'Không nhận nữa' : 'No more of these'))
}
