// origin: siso build. Paste a business's address, get the Agency OS as theirs: their name and colour, a made-up business behind it, and what their tools cost next to it.
//   node bos/bin/try-sandbox.mjs https://lotus-coffee.example       the whole answer as JSON
//   node bos/bin/try-sandbox.mjs --serve [port]             the page to paste an address into (default 8797, this machine only)
//   node bos/bin/try-sandbox.mjs --build <new folder>       the same page as plain files, for any host that serves a folder; the browser does the work
// Nothing is fetched: the name, trade, money and language are read off the address itself, so it answers offline. The maths and the made-up data are the
// kit's own (bos/workspace/src/demo-sandbox). `answer` takes a Request and gives a Response, so any host that speaks those can serve it as it is.
import { createServer } from 'node:http'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DemoSandboxError } from '../workspace/src/demo-sandbox/index.ts'
import { BadInput, EXAMPLE, figures, offerFor, toJson } from '../workspace/src/demo-sandbox/offer.ts'
import { fields, h, shell, shown } from '../workspace/src/demo-sandbox/page.ts'

export { BadInput, EXAMPLE, figures, toJson }

/** The workspace to open, at SANDBOX_WORKSPACE: it takes a business, a name, a colour, a currency and a language by address. Without one there is no link. */
const workspace = () => process.env.SANDBOX_WORKSPACE || null
/** The whole package for one address, with the link that opens it. `nowMs` is when its half hour begins. */
export const sandboxFor = (url, query = new URLSearchParams(), nowMs = Date.now()) => offerFor(url, query, { nowMs, workspace: workspace() })

const form = (url, money) => `<form method="get" action="/"><label for="url">Address of the business</label><div class="row"><input id="url" name="url" type="text" inputmode="url" required maxlength="2048" value="${h(url)}" placeholder="lotus-coffee.example"><button>Show it</button></div>
${money ? `<details><summary>Put in your own figures</summary>${fields(money)}<button>Work it out again</button></details>` : ''}</form>`

function page({ url = '', made = null, wrong = '' }) {
  const accent = made?.ok ? made.brand.contrast.adjustedHex : '#1f4fd8', on = made?.ok ? made.brand.contrast.onPrimaryInkHex : '#FFFFFF'
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>See it as your business</title><style>
:root{--accent:${h(accent)};--on:${h(on)}}*{box-sizing:border-box}body{margin:0;background:#f6f6f4;color:#161616;font:16px/1.5 system-ui,sans-serif}main{max-width:760px;margin:0 auto;padding:32px 16px 64px}h1{font-size:28px;line-height:1.2;margin:0 0 8px}h2{font-size:18px;margin:0}p{margin:4px 0}
section,form{background:#fff;border:1px solid #e2e2de;border-radius:12px;padding:20px;margin-top:16px}label{display:block;font-weight:600;font-size:14px}.row{display:flex;gap:8px;margin-top:8px}input{width:100%;min-width:0;min-height:44px;font:inherit;padding:8px 12px;border:1px solid #767676;border-radius:8px;background:#fff;color:inherit}
button,.go{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:8px 16px;border:0;border-radius:8px;background:var(--accent);color:var(--on);font:600 16px/1.2 system-ui,sans-serif;text-decoration:none;white-space:nowrap;cursor:pointer}
.six{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin:12px 0}.six input{margin-top:4px}summary{min-height:44px;display:flex;align-items:center;cursor:pointer}.brand{display:grid;grid-template-columns:auto 1fr auto;gap:16px;align-items:center}.brand i{width:44px;height:44px;border-radius:12px;background:var(--accent)}
table{width:100%;border-collapse:collapse;margin-top:8px}th,td{padding:8px 0;border-bottom:1px solid #ececea;font-weight:400;text-align:left;vertical-align:top}td{text-align:right;font-variant-numeric:tabular-nums;padding-left:16px;overflow-wrap:anywhere}.sum>*{font-weight:600}.note{color:#595959;font-size:14px}.wrong{color:#a4161a;font-weight:600}
@media(max-width:560px){.brand{grid-template-columns:auto 1fr}.go{grid-column:1/-1}}</style></head><body><main><h1>See it as your business</h1><p>Paste an address. The business behind it is made up; nothing is sent anywhere.</p>${form(url, made?.ok ? made.money : null)}${wrong ? `<p class="wrong" role="alert">${h(wrong)}</p>` : ''}${made?.ok ? shown(made) : ''}</main></body></html>`
}

const SAFE = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow', 'cache-control': 'no-store' }
const HTML = { ...SAFE, 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'" }
/** `/` is the page, `/api/sandbox?url=` the same answer as JSON. A refused address is 422, a wrong figure 400. */
export function answer(request) {
  const at = new URL(request.url), api = at.pathname === '/api/sandbox', url = at.searchParams.get('url') ?? ''
  const say = (status, body, asPage) => new Response(request.method === 'HEAD' ? null : api ? `${toJson(body)}\n` : page(asPage), { status, headers: api ? { ...SAFE, 'content-type': 'application/json; charset=utf-8' } : HTML })
  if (!api && at.pathname !== '/') return new Response('not found', { status: 404, headers: SAFE })
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('GET only', { status: 405, headers: { ...SAFE, allow: 'GET, HEAD' } })
  if (!api && !at.searchParams.has('url')) return say(200, null, {})
  try {
    const made = sandboxFor(url, at.searchParams)
    return made.ok ? say(200, made, { url, made }) : say(422, made, { url, wrong: made.url.reason })
  } catch (error) {
    if (!(error instanceof BadInput) && !(error instanceof DemoSandboxError)) throw error
    return say(400, { ok: false, error: error.message }, { url, wrong: error.message })
  }
}

/** Served on this machine only. */
export function serve(port = 8797) {
  const server = createServer(async (req, res) => {
    try {
      const said = answer(new Request(new URL(req.url ?? '/', 'http://127.0.0.1'), { method: req.method }))
      res.writeHead(said.status, Object.fromEntries(said.headers)).end(Buffer.from(await said.arrayBuffer()))
    } catch { res.writeHead(400, SAFE).end('bad request') }
  })
  return new Promise((ok, no) => { server.once('error', no); server.listen(port, '127.0.0.1', () => ok({ base: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((done) => server.close(done)) })) })
}

const SOURCE = fileURLToPath(new URL('../workspace/src/demo-sandbox/', import.meta.url)), BASE = fileURLToPath(new URL('../workspace/src/base/', import.meta.url)), PLAIN_LOOK = fileURLToPath(new URL('../workspace/src/demo-sandbox/page.css', import.meta.url)), TOKENS_LOOK = fileURLToPath(new URL('../../ui/tokens/default.css', import.meta.url))
const MODULES = ['model', 'intake', 'seeder', 'roi-calculator', 'index', 'offer', 'page', 'browser']
const SHARED = ['fold']
/** Whoever shows the page in a frame, or a script from elsewhere, gets nothing. It may ask any site for its front page, because somebody presses a button for that. */
export const STATIC_HEADERS = `/*
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; connect-src https:; form-action 'none'; base-uri 'none'; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  X-Robots-Tag: noindex, nofollow
  Permissions-Policy: camera=(), microphone=(), geolocation=()
`
const ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#161616"/><path d="M9 21V11h14v10zM9 16h14" fill="none" stroke="#fff" stroke-width="2.5"/></svg>'

/** Writes the page as files into `folder`, which has to be new, empty or one this command filled before. The types are taken off and nothing is bundled. */
export function buildStatic(folder, { name = process.env.SANDBOX_NAME ?? '', home = process.env.SANDBOX_HOME || null, look = process.env.SANDBOX_LOOK || PLAIN_LOOK, note = process.env.SANDBOX_NOTE || null } = {}) {
  const to = resolve(folder), allModules = [...SHARED, ...MODULES], files = ['index.html', 'app.js', 'page.css', 'icon.svg', '_headers', ...allModules.map((one) => `kit/${one}.js`)]
  const strange = existsSync(to) ? readdirSync(to).filter((one) => one !== 'kit' && !files.includes(one)) : []
  if (strange.length) throw new Error(`${to} holds something else (${strange[0]}): give a new folder`)
  mkdirSync(join(to, 'kit'), { recursive: true })
  for (const one of SHARED) {
    const text = stripTypeScriptTypes(readFileSync(join(BASE, `${one}.ts`), 'utf8'))
    if (/from\s+'/.test(text)) throw new Error(`base/${one}.ts takes something a browser does not have`)
    writeFileSync(join(to, 'kit', `${one}.js`), text)
  }
  for (const one of MODULES) {
    const text = stripTypeScriptTypes(readFileSync(join(SOURCE, `${one}.ts`), 'utf8'))
      .replace(/(from\s+'\.\/[\w-]+)\.ts'/g, "$1.js'")
      .replace(/from\s+'\.\.\/base\/(fold)\.ts'/g, "from './$1.js'")
    if (/from\s+'(?!\.\/[\w-]+\.js')/.test(text)) throw new Error(`${one}.ts takes something a browser does not have`)
    writeFileSync(join(to, 'kit', `${one}.js`), text)
  }
  writeFileSync(join(to, 'app.js'), `import { start } from './kit/browser.js'\nstart(${JSON.stringify({ workspace: workspace(), note })})\n`)
  writeFileSync(join(to, 'index.html'), shell({ name, home, modules: allModules.map((one) => `${one}.js`) }))
  writeFileSync(join(to, 'icon.svg'), ICON)
  writeFileSync(join(to, '_headers'), STATIC_HEADERS)
  if (resolve(look) === resolve(PLAIN_LOOK)) writeFileSync(join(to, 'page.css'), `${readFileSync(TOKENS_LOOK, 'utf8')}\n${readFileSync(PLAIN_LOOK, 'utf8')}`)
  else copyFileSync(look, join(to, 'page.css'))
  return { folder: to, files }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const [first, second] = process.argv.slice(2)
  if (!first) { console.error('usage: node bos/bin/try-sandbox.mjs <address> | --serve [port] | --build <new folder>'); process.exit(2) }
  if (first === '--build' && !second) { console.error('--build needs a folder to write to'); process.exit(2) }
  if (first === '--serve') console.log(`open ${(await serve(second ? Number(second) : undefined)).base}`)
  else if (first === '--build') { const { folder, files } = buildStatic(second); console.log(`${files.length} files in ${folder}`) }
  else { const made = sandboxFor(first); console.log(toJson(made)); if (!made.ok) process.exitCode = 1 }
}
