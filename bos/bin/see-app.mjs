// A private development entry. No client bootstrap, server middleware, .env or persistent storage.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createServer as createHttpServer } from 'node:http'
import { dirname, extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { placesIn } from './places.mjs'
import blocks, { ORDER } from '../vite.mjs'

const kit = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const made = existsSync(join(kit, '../src/pages.tsx')) && !existsSync(join(kit, 'bos/workspace/src'))
export const root = made ? resolve(kit, '..') : kit
const src = made ? '/src' : '/bos/workspace/src'
export const pages = () => placesIn(root + src)
export function pageFor(name, walk) {
  const page = pages().find(p => [p.id, p.en, p.vi].some(s => s.toLowerCase() === name?.toLowerCase()))
  if (!page) throw Error('Unknown page. See the page list with see pages.')
  const file = join(src, dirname(page.file), 'walk.ts')
  if (walk && !existsSync(root + file)) throw Error(page.id + ' has no walk.ts fixtures.')
  return { id: page.id, file: walk ? file : null }
}

// A read-only shot can show the stock card for a row in the authorised snapshot.
// Never treat an argument as a URL or a filesystem path.
export function stockCard(page, held, item) {
  if (item === undefined) return ''
  if (page !== 'stock' || !/^[a-zA-Z0-9_-]{1,180}$/.test(item) || !held?.row?.some(row => row.id === item))
    throw Error('--item requires a visible Stock row in a --here snapshot.')
  return '/thing/' + item
}

export async function readHere(env = process.env) {
  const port = env.SEE_PORT || '4600', file = env.SEE_COOKIE_FILE
  if (!/^\d{1,5}$/.test(port) || !file || !existsSync(file) || (statSync(file).mode & 0o077))
    throw Error('--here needs SEE_COOKIE_FILE (private Cookie header value, mode 600) and a local server on SEE_PORT (default 4600).')
  const headers = { cookie: readFileSync(file, 'utf8').trim(), accept: 'application/json' }
  const get = async path => {
    const response = await fetch('http://127.0.0.1:' + port + '/api/' + path, { headers, redirect: 'error', signal: AbortSignal.timeout(10000) })
    if (!response.ok) throw Error('Local sign-in required.')
    return response.json()
  }
  const hello = await get('hello')
  if (hello.workspace !== 1 || !hello.who || hello.step) throw Error('Local sign-in required.')
  const { held } = await get('all')
  held.house[0].me = hello.who
  return held
}

export function fixtures(walk) {
  const day = Date.now(), base = { by: 'ann', at: day }, rows = {}
  for (const [kind, make] of Object.entries(walk)) {
    try {
      rows[kind] = make({ base, made: { ...base, made: day }, ann: base.by, COST: 731991, KEY: 'x'.repeat(23), day,
        iso: new Date(day).toISOString().slice(0, 10), mark: place => 'walk-' + place })
      if (!rows[kind].length || rows[kind].some(row => !row.id)) throw Error()
    } catch { throw Error('walk.ts failed at ' + kind) }
  }
  return rows
}

const samplePictures = () => {
  try {
    const url = JSON.parse(readFileSync(join(kit, 'module.json'), 'utf8')).sample_pictures
    return typeof url === 'string' && /^https:\/\/[a-z0-9.-]+(?:\/[a-z0-9/_-]+)?$/i.test(url) ? url.replace(/\/$/, '') : ''
  } catch { return '' }
}
const MEDIA_PREFIX = '/__see_media/'
const MEDIA_FILE = /^[a-z0-9-]+-(?:320|800|1400)\.webp$/
const STATIC_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
}

function seeEntrySource(pictures) {
  return `
    import '${made ? '/src/main.css' : '/bos/bin/page.css'}'
    import { createElement } from 'react'
    import { createRoot } from 'react-dom/client'
    import { Workspace, memorySource, openWorkspace } from '${src}/index.ts'
    import { shop } from '${src}/sample/shop/open.ts'
    window.startSee = async ({ id, lang, mode, dress, staff, held, rows, pictures: customPictures }) => {
      const data = held || await shop({house: {lang, mode, ...dress}, pictures: customPictures ?? ${pictures}})
      const house = data.house[0]
      if (!held) {
        house.places.push('+' + id)
        if (staff) {
          const person = data.person.find(p => p.roles?.includes('r-counter') && p.access !== 'owner')
          person.toured = 1
          house.me = person.id
        }
        for (const [kind, list] of Object.entries(rows)) data[kind] = list.concat((data[kind] || []).filter(r => !list.some(one => one.id === r.id)))
      }
      document.documentElement.lang = house.lang || 'en'
      const box = await openWorkspace(memorySource(), () => data)
      createRoot(document.getElementById('root')).render(createElement(Workspace, {box}))
    }`
}

async function handleSeeMedia(req, res, mediaBase, mediaCache) {
  const file = (req.url || '').split('?')[0].replace(/^\/+/, '')
  if (!MEDIA_FILE.test(file)) { res.statusCode = 404; res.end(); return }
  let buf = mediaCache.get(file)
  if (buf === undefined) {
    try {
      const upstream = await fetch(`${mediaBase}/${file}`, { redirect: 'error', signal: AbortSignal.timeout(8000) })
      buf = upstream.ok ? Buffer.from(await upstream.arrayBuffer()) : null
    } catch { buf = null }
    mediaCache.set(file, buf)
  }
  if (!buf) { res.statusCode = 404; res.end(); return }
  res.setHeader('Content-Type', 'image/webp')
  res.setHeader('Cache-Control', 'public, max-age=3600')
  res.end(buf)
}

/** Build static see.html + assets once so browser tests skip per-file Vite+Tailwind startup. */
export async function buildStaticSee(outDir) {
  const { build } = await import('vite'), { default: css } = await import('@tailwindcss/vite')
  const mediaBase = samplePictures()
  const pictures = JSON.stringify(mediaBase ? MEDIA_PREFIX.slice(0, -1) : '')
  const entryId = join(root, 'see-entry.js')
  const entry = seeEntrySource(pictures)
  await build({
    root,
    configFile: false,
    envFile: false,
    publicDir: made ? resolve(root, 'public') : false,
    logLevel: 'silent',
    build: {
      outDir,
      emptyOutDir: true,
      minify: false,
      sourcemap: false,
      assetsInlineLimit: 0,
      rolldownOptions: {
        input: { 'see-entry': entryId },
        output: {
          chunkFileNames(info) {
            const facade = info.facadeModuleId?.replace(/\\/g, '/') ?? ''
            if (facade.endsWith('/workspace/src/find.tsx')) return 'assets/workspace-find-[hash].js'
            return 'assets/[name]-[hash].js'
          },
          assetFileNames(info) {
            const orig = info.originalFileNames?.[0] ?? info.originalFileName ?? ''
            if (orig && orig.endsWith('.webp')) {
              const rel = orig.replace(/^\/+/, '').replace(/\\/g, '/')
              if (rel && !rel.startsWith('..') && !rel.split('/').includes('..')) return rel
            }
            return 'assets/[name]-[hash][extname]'
          },
        },
      },
    },
    plugins: [css(), blocks({ icons: 'first' }), {
      name: 'see-static',
      resolveId(id) { if (id === '/see-entry.js' || id === entryId) return entryId },
      load(id) { if (id === entryId) return entry },
      generateBundle(_, bundle) {
        const entryChunk = Object.values(bundle).find(item => item.type === 'chunk' && item.isEntry)
        const cssFiles = Object.values(bundle)
          .filter(item => item.type === 'asset' && item.fileName.endsWith('.css'))
          .map(item => item.fileName)
        const links = cssFiles.map(file => `<link rel=stylesheet href="/${file}">`).join('')
        this.emitFile({
          type: 'asset',
          fileName: 'see.html',
          source: `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><link rel=icon href="data:,"><style>${ORDER}</style>${links}<div id=root></div><script type=module src="/${entryChunk.fileName}"></script>`,
        })
      },
    }],
  })
  return outDir
}

/** Serve a pre-built static see.html folder on 127.0.0.1 with the same media proxy as dev serve(). */
export async function serveStaticSee(distDir) {
  const rootDir = resolve(distDir)
  const mediaBase = samplePictures(), mediaCache = new Map()
  const httpServer = createHttpServer((req, res) => {
    const rawPath = (req.url || '/').split('?')[0]
    if (mediaBase && rawPath.startsWith(MEDIA_PREFIX)) {
      const proxiedReq = { ...req, url: rawPath.slice(MEDIA_PREFIX.length) }
      void handleSeeMedia(proxiedReq, res, mediaBase, mediaCache)
      return
    }
    let decoded
    try { decoded = decodeURIComponent(rawPath) } catch { res.statusCode = 400; res.end(); return }
    const rel = decoded === '/' ? 'see.html' : decoded.replace(/^\/+/, '')
    const file = resolve(rootDir, rel)
    if (file !== rootDir && !file.startsWith(rootDir + sep)) { res.statusCode = 403; res.end(); return }
    if (!existsSync(file) || !statSync(file).isFile()) { res.statusCode = 404; res.end(); return }
    const ext = extname(file)
    res.setHeader('Content-Type', STATIC_TYPES[ext] ?? 'application/octet-stream')
    if (ext !== '.html') res.setHeader('Cache-Control', 'public, max-age=3600')
    res.end(readFileSync(file))
  })
  await new Promise((done, fail) => httpServer.once('error', fail).listen(0, '127.0.0.1', done))
  const port = httpServer.address().port
  return {
    url: `http://127.0.0.1:${port}`,
    httpServer,
    async close() {
      httpServer.closeAllConnections?.()
      await new Promise(done => httpServer.close(() => done()))
    },
  }
}

export async function serve() {
  if (!made && process.env.SEE_STATIC_URL) {
    const parsed = new URL(process.env.SEE_STATIC_URL)
    const port = Number(parsed.port)
    if (Number.isInteger(port) && port > 0) {
      return {
        httpServer: { address: () => ({ address: parsed.hostname, family: 'IPv4', port }) },
        async close() {},
      }
    }
  }
  const { createServer } = await import('vite'), { default: css } = await import('@tailwindcss/vite')
  const mediaBase = samplePictures(), mediaCache = new Map()
  const pictures = JSON.stringify(mediaBase ? MEDIA_PREFIX.slice(0, -1) : '')
  const entry = seeEntrySource(pictures)
  const server = await createServer({
    root, configFile: false, envFile: false, publicDir: made ? resolve(root, 'public') : false, logLevel: 'silent',
    server: { host: '127.0.0.1', port: 0, hmr: false, fs: { deny: ['**/.env*', '**/.git/**', '**/data/**', '**/*.{pem,key,db}'] } },
    optimizeDeps: { entries: [src.slice(1) + '/index.ts'] },
    plugins: [css(), blocks({ icons: 'first' }), {
      name: 'see',
      resolveId(id) { if (id === '/see-entry.js') return join(root, 'see-entry.js') },
      load(id) { if (id === join(root, 'see-entry.js')) return entry },
      configureServer(vite) {
        vite.middlewares.use('/see.html', (_, res) => {
          res.setHeader('Content-Type', 'text/html')
          res.end('<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><link rel=icon href="data:,"><div id=root></div><script type=module src="/see-entry.js"></script>')
        })
        if (mediaBase) {
          vite.middlewares.use(MEDIA_PREFIX, async (req, res) => {
            await handleSeeMedia(req, res, mediaBase, mediaCache)
          })
        }
      },
    }],
  })
  await server.listen()
  return server
}
