// origin: siso build. What stays awake on the phone while the page is shut: it caches the static app shell for offline boot,
// shows what the server sends, takes a yes or a no from the lock screen, and opens the right page. Never caches /api/ or mutations.
// Served as /app/sw.js, plain script as it is.
export const WORKER = `const SHELL_CACHE = 'app-shell-v1'
const SHELL_URLS = ['/', '/app/manifest.webmanifest']
const cacheable = (res) => !!res && res.ok && res.type !== 'opaque' && !/\\bno-store\\b/i.test(res.headers?.get('cache-control') || '')
const isPrivate = (path) => path === '/api' || path.startsWith('/api/') || path.startsWith('/files/') || path === '/mcp' || path.startsWith('/letin/') || path === '/app/front-door' || path === '/app/sw.js'
const isStaticAsset = (path) => (path.startsWith('/app/') && path !== '/app/sw.js' && path !== '/app/front-door') || path.startsWith('/assets/') || /\\.(?:js|mjs|css|woff2?|ttf|otf|svg|png|jpe?g|webp|ico|webmanifest)$/i.test(path)
const words = (one) => ({ body: one.body, tag: one.tag || undefined, renotify: !!one.tag && !one.silent, icon: one.icon, badge: one.badge, silent: !!one.silent, timestamp: one.at, data: one, actions: [...(one.yes ? [{ action: 'yes', title: one.yes }] : []), ...(one.no ? [{ action: 'no', title: one.no }] : [])] })
const figure = (many) => { const on = self.navigator; if (on.setAppBadge) (many ? on.setAppBadge(many) : on.clearAppBadge()).catch(() => {}) }
const windows = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true })
const show = (one) => { figure(one.many); return self.registration.showNotification(one.title || 'New', words(one)) }
const open = async (href) => { const all = await windows(), at = all.find((one) => one.visibilityState === 'visible') || all[0]; if (!at) return self.clients.openWindow('/' + (href || '')); await at.focus().catch(() => {}); at.postMessage({ go: href }) }
const after = (ms) => new Promise((done) => setTimeout(done, ms))
const answer = async (one, yes, still) => {
  if (one.here) { const all = await windows(); if (all[0]) all[0].postMessage({ answer: one.id, yes }); return }
  let said = null
  try { const back = await fetch('/api/phone/answer', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: one.id, yes, mark: one.mark }) }); said = back.ok ? await back.json() : null } catch { /* said below */ }
  if (still) { if (said) figure(said.many); return }
  const tag = one.tag || 'answer'
  if (!said) return self.registration.showNotification(one.title, { body: one.says.not, tag, icon: one.icon, badge: one.badge, data: one })
  figure(said.many)
  await self.registration.showNotification(one.says.done, { body: said.title, tag, silent: true, icon: one.icon, badge: one.badge, data: one })
  await after(3500)
  for (const each of await self.registration.getNotifications({ tag })) if (each.title === one.says.done) each.close()
}
self.addEventListener('install', (event) => {
  const prep = typeof caches !== 'undefined'
    ? caches.open(SHELL_CACHE).then((box) => box.addAll(SHELL_URLS).catch(() => {})).catch(() => {})
    : Promise.resolve()
  event.waitUntil(prep.then(() => self.skipWaiting()))
})
self.addEventListener('activate', (event) => {
  const sweep = typeof caches !== 'undefined'
    ? caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== SHELL_CACHE).map((key) => caches.delete(key)))).catch(() => {})
    : Promise.resolve()
  event.waitUntil(sweep.then(() => self.clients.claim()))
})
self.addEventListener('fetch', (event) => {
  if (typeof caches === 'undefined') return
  const req = event.request
  if (!req || req.method !== 'GET') return
  let url
  try { url = new URL(req.url, self.location?.origin) } catch { return }
  if (self.location?.origin && url.origin !== self.location.origin) return
  if (isPrivate(url.pathname)) return
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const box = await caches.open(SHELL_CACHE)
      try {
        const fresh = await fetch(req)
        if (cacheable(fresh)) box.put('/', fresh.clone()).catch(() => {})
        return fresh
      } catch {
        return (await box.match(req)) || (await box.match('/')) || new Response('Offline', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } })
      }
    })())
    return
  }
  if (!isStaticAsset(url.pathname)) return
  event.respondWith((async () => {
    const box = await caches.open(SHELL_CACHE)
    const cached = await box.match(req)
    const network = fetch(req).then((fresh) => {
      if (cacheable(fresh)) box.put(req, fresh.clone()).catch(() => {})
      return fresh
    }).catch(() => null)
    if (cached) { event.waitUntil(network); return cached }
    return (await network) || new Response('', { status: 504 })
  })())
})
self.addEventListener('push', (event) => { let one = {}; try { one = event.data.json() } catch { /* shown as it is */ } event.waitUntil(show(one)) })
self.addEventListener('notificationclick', (event) => { const one = event.notification.data || {}; event.notification.close(); event.waitUntil(event.action === 'yes' || event.action === 'no' ? answer(one, event.action === 'yes') : Promise.all([one.taps ? answer(one, true, true) : null, open(one.href)])) })
self.addEventListener('pushsubscriptionchange', (event) => { const old = event.oldSubscription; if (old) event.waitUntil(self.registration.pushManager.subscribe(old.options).then((line) => fetch('/api/phone', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ line }) })).catch(() => {})) })
`
