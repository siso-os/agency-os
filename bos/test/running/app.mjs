// A small app somebody has already, as the other side of the tests of a whole running app: a boat hire with a router of its own, old pages
// without one, a sign-in, and most of what goes wrong when an app is put behind another. It knows nothing of the workspace but `passOf`.
//   node bos/test/running/app.mjs 3400        by itself: its own sign-in (any name). SHOP_KEY=… lets in whoever has a pass.
import { createHash, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { passOf } from '../../workspace/src/server/pass.ts'

const BOATS = [['1', 'Heron'], ['2', 'Otter'], ['3', 'Tern']], SCREENS = [['/', 'Overview'], ['/boats', 'Boats'], ['/hires', 'Hires'], ['/money', 'Money'], ['/m/late', 'Late'], ['/old/log', 'Log book'], ['/live', 'Live']]
const SCRIPT = `
const at = document.querySelector('main'), said = document.querySelector('#said'), names = ${JSON.stringify(Object.fromEntries(SCREENS))}
window.ran = performance.now()
history.replaceState({ ...history.state, idx: history.state?.idx ?? 0 }, '')
const draw = () => {
  const { pathname, search, hash } = location, one = /^\\/boats\\/(\\d)$/.exec(pathname)?.[1]
  document.title = one ? 'Boat ' + one : names[pathname] || 'Nothing here'
  for (const link of document.querySelectorAll('nav a')) link.toggleAttribute('aria-current', link.pathname === pathname)
  at.dataset.at = pathname + search + hash
  at.innerHTML = '<h1>' + document.title + '</h1>' + (pathname === '/boats' ? '<ul>' + ${JSON.stringify(BOATS)}.map(([id, name]) => '<li><a href="/boats/' + id + '?from=list">' + name + '</a></li>').join('') + '</ul><div style="height:2000px"></div><a id="low" href="/boats/3">The last one</a>'
    : one ? '<a href="/invoice/' + one + '" target="_blank">Invoice</a> <button id="print">Print</button> <a id="file" href="/api/list.csv">List</a><form id="up"><input id="pic" type="file"><button>Send</button></form>' : pathname === '/hires' ? '<label>Note <input id="note"></label><button id="next">Next step</button>' : '<p>' + pathname + '</p>')
}
const go = (to) => { history.pushState({ idx: (history.state?.idx ?? 0) + 1 }, '', to); draw() }
addEventListener('popstate', draw); draw()
document.addEventListener('click', (event) => {
  const link = event.target.closest('a')
  if (link && !link.target && !link.pathname.startsWith('/old') && !link.pathname.startsWith('/api') && !event.ctrlKey && !event.metaKey) { event.preventDefault(); go(link.getAttribute('href')) }
  if (event.target.id === 'print') { const sheet = window.open('', '_blank'); sheet.document.write('<h1>' + document.title + '</h1>'); sheet.document.close() }
  if (event.target.id === 'next') { history.pushState({ idx: 1, step: 2 }, ''); at.dataset.step = '2' }
})
document.addEventListener('submit', async (event) => { if (event.target.id !== 'up') return; event.preventDefault(); const file = document.querySelector('#pic').files[0]; said.textContent = (await (await fetch('/api/up', { method: 'POST', body: file })).json()).size })
fetch('/api/all').then((one) => one.json()).then((one) => { document.querySelector('#who').textContent = one.who })
new EventSource('/api/news').onmessage = (event) => { document.body.dataset.news = event.data }
const line = new WebSocket(location.origin.replace('http', 'ws') + '/api/line'); line.onopen = () => line.send('ahoy'); line.onmessage = (event) => { document.body.dataset.line = event.data }
navigator.serviceWorker?.register('/sw.js').then(() => { document.body.dataset.worker = 'yes' }, () => { document.body.dataset.worker = 'no' })
`
const STYLE = 'html,body{margin:0;height:100%;font:16px system-ui}body{display:grid;grid-template:48px 1fr/180px 1fr;height:100dvh}header{grid-column:1/3;background:#0b3d2e;color:#fff;display:flex;gap:16px;align-items:center;padding:0 16px}nav{background:#eef4f0;display:grid;align-content:start}nav a{padding:12px 16px;color:#0b3d2e}nav a[aria-current]{font-weight:700}main{overflow:auto;padding:16px}@media(max-width:600px){body{grid-template:48px 1fr 56px/1fr}header{grid-column:1}nav{grid-row:3;display:flex;overflow:auto}}'
const page = (title, inner, script = true) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/assets/app.css"></head><body><header><b>Boats</b> <span id="who"></span> <span id="said"></span></header><nav>${SCREENS.map(([to, name]) => `<a href="${to}">${name}</a>`).join('')}</nav><main>${inner}</main>${script ? '<script type="module" src="/assets/app.js"></script>' : ''}</body></html>`

const frame = (text) => { const bytes = Buffer.from(text); return Buffer.concat([Buffer.from([0x81, bytes.length]), bytes]) }
/** `asked` is what it was asked, as it heard it. */
export function boats({ key = process.env.SHOP_KEY, strict = true } = {}) {
  const asked = [], sessions = new Map(), lines = new Set()
  const whoIs = async ({ headers }) => { const seat = /(?:^|;\s*)sid=([\w-]+)/.exec(headers.cookie ?? '')?.[1]; return (key && (await passOf(headers['x-pass'], key))?.name) || sessions.get(seat) || null }
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://boats.test'), { pathname } = url, parts = []; for await (const part of request) parts.push(part)
    const body = Buffer.concat(parts), who = await whoIs(request), say = (status, type, words, more = {}) => { response.writeHead(status, { 'content-type': type, ...more }); response.end(request.method === 'HEAD' ? undefined : words) }, json = (value, status = 200, more) => say(status, 'application/json', JSON.stringify(value), more)
    asked.push({ method: request.method, url: request.url, headers: request.headers, who, size: body.length })
    if (pathname === '/assets/app.js') return say(200, 'text/javascript', SCRIPT)
    if (pathname === '/assets/app.css') return say(200, 'text/css', STYLE)
    if (pathname === '/sw.js') return say(200, 'text/javascript', 'self.addEventListener("fetch", () => {})')
    if (pathname.startsWith('/invoice/')) return say(200, 'text/html; charset=utf-8', page('Invoice', `<h1>Invoice ${pathname.slice(9)}</h1>`, false))
    if (pathname === '/login') {
      if (request.method === 'GET') return say(200, 'text/html; charset=utf-8', page('Sign in', '<form method="post" action="/login"><label>Name <input name="name"></label><button>Come in</button></form>', false))
      const sid = randomUUID(); sessions.set(sid, new URLSearchParams(String(body)).get('name'))
      if (strict && request.headers.origin && new URL(request.headers.origin).host !== request.headers.host) return json({ why: 'another site' }, 403)
      return say(303, 'text/plain', '', { location: `http://${request.headers.host}/boats`, 'set-cookie': [`sid=${sid}; Path=/; HttpOnly; Secure; SameSite=Lax; Domain=boats.test`, 'shade=green; Path=/'] })
    }
    if (!who) return pathname.startsWith('/api/') ? json({ why: 'sign in' }, 401) : say(302, 'text/plain', '', { location: '/login' })
    if (pathname === '/api/all') return json({ who, cookie: request.headers.cookie ?? '' })
    if (pathname === '/api/up') return json({ size: body.length, sum: createHash('sha256').update(body).digest('hex'), origin: request.headers.origin })
    if (pathname === '/api/list.csv') return say(200, 'text/csv', 'id,name\n1,Heron\n', { 'content-disposition': 'attachment; filename="boats.csv"' })
    if (pathname === '/api/lines') { response.writeHead(200, { 'content-type': 'application/x-ndjson' }); response.write('{"n":1}\n'); return void setTimeout(() => response.end('{"n":2}\n'), 400) }
    if (pathname === '/api/slow') return void setTimeout(() => json({ at: 'last' }), 500)
    if (pathname === '/api/news') { response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' }); response.write('data: hello\n\n'); const beat = setInterval(() => response.write(`data: ${Date.now()}\n\n`), 1_000); return void request.socket.on('close', () => clearInterval(beat)) }
    if (pathname.startsWith('/api/')) return json({ why: 'nothing here' }, 404)
    if (pathname.startsWith('/old/')) return say(200, 'text/html; charset=utf-8', page('Log book', `<h1>Log book</h1><p>${pathname}</p><a href="/old/more">More</a> <a href="/boats">Boats</a>`, false), { 'x-frame-options': 'DENY' })
    say(200, 'text/html; charset=utf-8', page('Boats', ''), { 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'self'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'", 'cache-control': 'max-age=60' })
  })
  server.on('upgrade', async (request, socket) => {
    const who = await whoIs(request); asked.push({ method: 'LINE', url: request.url, headers: request.headers, who, size: 0 }); lines.add(socket); socket.on('close', () => lines.delete(socket)); socket.on('error', () => {})
    if (!who || (strict && new URL(request.headers.origin).host !== request.headers.host)) return socket.end('HTTP/1.1 401 No\r\ncontent-length: 0\r\n\r\n')
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nupgrade: websocket\r\nconnection: Upgrade\r\nsec-websocket-accept: ${createHash('sha1').update(`${request.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64')}\r\n\r\n`)
    socket.write(frame(`hello ${who}`))
    socket.on('data', (bytes) => { if ((bytes[0] & 15) !== 1) return socket.end(); const size = bytes[1] & 127, mask = bytes.subarray(2, 6); socket.write(frame(`${who}: ${Buffer.from(bytes.subarray(6, 6 + size).map((one, n) => one ^ mask[n % 4])).toString()}`)) })
  })
  return { asked, server, open: (port = 0) => new Promise((done) => { server.listen(port, '127.0.0.1', () => done(`http://127.0.0.1:${server.address().port}`)) }), close: () => new Promise((done) => { for (const line of lines) line.destroy(); server.closeAllConnections(); server.close(done) }) }
}
if (import.meta.main ?? process.argv[1]?.endsWith('running/app.mjs')) console.log(await boats().open(Number(process.argv[2] ?? 3400)))
