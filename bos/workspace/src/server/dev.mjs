// The server beside `npm run dev`, in the same process, and what `vite build --ssr` needs to make one file of it.
//   import server from './src/server/dev.mjs'      plugins: [tailwindcss(), blocks(…), server()]
// `DEMO=1 npm run dev` lets this machine in without a link, in anybody's seat.
import { copyFileSync, existsSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const OURS = /^\/(api|app|display|in|letin|mcp|o|p|r|s|\.well-known\/oauth-[a-z-]+)(\/|\?|$)/
const DRAWN = /\.(woff2?|ttf|otf|png|jpe?g|webp|avif|gif|svg)$/
/** Whose is a letter file or a picture, with an app behind? `ours`, `its`, or nothing said: then it goes by the page that asks.
 *  What we do not have is the app's, as it is once built: Vite would answer with our page. And styles stand in the page itself here: for what they
 *  draw with, the browser says where it comes from whatever the page said, so with the file here, "/" is our page and not the app's. */
const drawn = ({ root, publicDir }, { url = '', headers }) => {
  const [path] = url.split('?'), from = headers.referer ?? ''
  if (!DRAWN.test(path)) return
  if (!(path.startsWith('/@fs/') ? existsSync(path.slice(4)) : [root, publicDir || root].some((folder) => existsSync(join(folder, path))))) return 'its'
  if (URL.canParse(from) && new URL(from).pathname === '/') return 'ours'
}
/** What opens a photo is machine code in files of its own (`CODES` in found/open.ts). They lie beside the server, which then needs no packages. */
const CODES = ['@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm', '@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm', '@jsquash/png/codec/pkg/squoosh_png_bg.wasm', '@jsquash/webp/codec/dec/webp_dec.wasm']
export default function server({ entry = 'src/server/start.ts', data = 'data' } = {}) {
  let build
  return {
    name: 'business-os-server',
    // Everything goes into the file: what runs needs Node and nothing else.
    config: (_, { isSsrBuild }) => (isSsrBuild ? { ssr: { noExternal: true }, build: { ssr: entry, outDir: 'dist-server', copyPublicDir: false, minify: false } } : { server: { watch: { ignored: [`**/${data}/**`] } } }),
    configResolved: (config) => { build = config },
    buildStart() { if (build.build.ssr && build.ssr.target !== 'webworker') this.emitFile({ type: 'chunk', id: fileURLToPath(new URL('../found/photo-thread.ts', import.meta.url)), fileName: 'photo-thread.js' }) },
    // What was built stays out of git by itself, whatever the app's own .gitignore says.
    writeBundle({ dir }) {
      if (!dir) return
      writeFileSync(join(dir, '.gitignore'), '*\n')
      if (!build.build.ssr) return
      const { resolve: find } = createRequire(import.meta.url)
      for (const one of CODES) try { copyFileSync(find(one), join(dir, basename(one))) } catch (error) { this.warn(`${basename(one)} is not laid beside the server, so a shared page goes along with its plain photo: ${error.message.split('\n')[0]}`) }
    },
    configureServer(vite) {
      let open, start, ready
      const begin = () => (open ??= vite.ssrLoadModule(`/${entry}`).then((all) => { start = all; return all.openServer({ data: resolve(vite.config.root, process.env.DATA || data), demo: process.env.DEMO === '1' }) }).then((all) => (ready = all)))
      vite.httpServer?.once('listening', () => { setTimeout(() => { const at = vite.resolvedUrls?.local[0]?.replace(/\/$/, ''); void begin().then(({ os }) => (process.env.DEMO === '1' ? undefined : start.welcome(os, at ?? '')), (error) => vite.config.logger.error(error.stack)) }, 200) })
      vite.httpServer?.once('close', () => { void open?.then(({ os }) => os.close()) })
      vite.httpServer?.on('upgrade', (request, socket, head) => { if (!/^vite-/.test(request.headers['sec-websocket-protocol'] ?? '')) { if (ready) ready.line(request, socket, head); else socket.destroy() } })
      // Our own pages never say where they come from: by that the server knows them from those of an app that runs behind (front.ts).
      vite.middlewares.use((request, response, next) => { const whose = drawn(vite.config, request), its = whose === 'ours' ? null : ready?.its(request, whose === 'its'); if (its) { request.url = its; return void ready.node(request, response).catch(next) } response.setHeader('referrer-policy', 'no-referrer'); if (OURS.test(request.url ?? '')) begin().then(({ node }) => node(request, response)).catch(next); else next() })
    },
  }
}
