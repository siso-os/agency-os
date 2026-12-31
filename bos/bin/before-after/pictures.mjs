import { SIZES } from '../look/judge.mjs'
import { PAGE_RULES, settle, urlOf } from '../look/run.mjs'
import { routeOf } from '../sample.mjs'

/** Fresh storage on both sides. Timers can still finish loading the page while the wall clock stands still. */
export async function shoot(browser, address, place, view) {
  const { width, height, ...device } = SIZES[view.size]
  const context = await browser.newContext({ viewport: { width: width + 1, height }, ...device, colorScheme: view.mode, locale: 'en-GB', timezoneId: 'UTC', reducedMotion: 'reduce', serviceWorkers: 'block' })
  try {
    const tab = await context.newPage(), errors = []
    tab.on('pageerror', (error) => errors.push(error.message))
    await tab.clock.setFixedTime(new Date('2026-06-17T10:00:00Z'))
    await tab.addInitScript(() => {
      let seed = 42
      Math.random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296)
    })
    await tab.addInitScript(PAGE_RULES)
    // The bar measures label widths on mount. Make the bundled Latin faces available before that first measurement.
    await tab.route('**/*', async (route) => {
      const request = route.request()
      if (new URL(request.url()).origin !== new URL(address).origin) return route.abort()
      if (request.resourceType() !== 'document') return route.continue()
      const response = await route.fetch()
      const body = (await response.text()).replace(/<script type="module"[^>]* src="([^"]+)"><\/script>/, (_, entry) =>
        `<script type="module">
        const families = new Set([...document.fonts].map(face => face.family.replace(/["']/g, '')))
        await Promise.all([...families].flatMap(name => [400, 500, 600, 700].map(weight => document.fonts.load(weight + ' 16px "' + name + '"', 'Shop'))))
        await import(${JSON.stringify(entry)})
        </script>`)
      return route.fulfill({ response, body })
    })
    await tab.goto(urlOf(address, routeOf(place), view))
    await tab.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;scroll-behavior:auto!important}' })
    // Some pages (such as Calendar on a desk) have no heading. An outline can have one.
    await tab.waitForSelector('.ws-main > :not([data-outline]):visible', { timeout: 25000 }).catch((error) => { throw new Error(errors[0] ?? error.message) })
    if (!await settle(tab, 350, 3000)) throw new Error('Page did not finish loading')
    await tab.evaluate(async (place) => {
      if (location.hash.split('/')[1] !== place || document.querySelector('.ws-main > [data-not-here]')) throw new Error('Workspace did not open this page')
      await document.fonts.ready
      const visible = [...document.images].filter((img) => img.checkVisibility() && img.getBoundingClientRect().top < innerHeight)
      await Promise.all(visible.map((img) => img.decode()))
      for (const video of document.querySelectorAll('video')) { video.pause(); video.currentTime = 0 }
      const missing = window.__look.run(['missing']).missing
      if (missing.length) throw new Error(missing[0].size)
    }, place)
    // The frame remembers its widest buttons during load. Size it with the final fonts and icons,
    // then let ResizeObserver and the paint it schedules finish before reading the pixels.
    await tab.setViewportSize({ width, height })
    await tab.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
    if (errors.length) throw new Error(errors[0])
    return await tab.screenshot({ type: 'png', scale: 'css', animations: 'disabled' })
  } finally { await context.close() }
}

/** Runs in a blank tab. Count every unequal RGBA pixel and paint it pink on a faded copy of the new page. */
export function compare(before, after, width) {
  let pixels = 0, left = width, right = -1, top = Infinity, bottom = -1
  for (let i = 0; i < before.length; i += 4) {
    if (before[i] !== after[i] || before[i + 1] !== after[i + 1] || before[i + 2] !== after[i + 2] || before[i + 3] !== after[i + 3]) {
      const x = (i / 4) % width, y = Math.floor(i / 4 / width)
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = y
      pixels++
      after[i] = 230; after[i + 1] = 0; after[i + 2] = 77; after[i + 3] = 255
    } else {
      const grey = 130 + (after[i] + after[i + 1] + after[i + 2]) / 7
      after[i] = after[i + 1] = after[i + 2] = grey
    }
  }
  return { pixels, share: pixels / (before.length / 4), box: pixels ? { x: left, y: top, width: right - left + 1, height: bottom - top + 1 } : null }
}

export async function difference(tab, before, after) {
  if (before.equals(after)) return
  return tab.evaluate(async (sources) => {
    const [a, b] = await Promise.all(sources.map(async (src) => { const img = new Image(); img.src = src; await img.decode(); return img }))
    if (a.width !== b.width || a.height !== b.height) throw new Error('Different image sizes')
    const canvas = document.createElement('canvas')
    canvas.width = a.width; canvas.height = a.height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const draw = (img) => { ctx.drawImage(img, 0, 0); return ctx.getImageData(0, 0, a.width, a.height) }
    const old = draw(a), now = draw(b), result = window.compare(old.data, now.data, a.width)
    if (!result.pixels) return
    ctx.putImageData(now, 0, 0)
    return { ...result, images: [...sources, canvas.toDataURL()] }
  }, [before, after].map((png) => 'data:image/png;base64,' + png.toString('base64')))
}
