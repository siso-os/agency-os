// origin: siso build. The interactive script for the room's three-pick game. Serialized to the page as text via spoken(gameLive),
// so it names nothing outside itself: every word, price rule, and item arrives as JSON inside [data-game-data].
export function gameLive(): void {
  interface Item { id: string; name: string; brand: string; price: number; img: string; srcSet: string; sizes: string; wide: number; shape: number; alone: string; cut: [number, number, number, number] }
  interface SpotData { id: string; name: string; x: number; xSmall: number; y: number; hangs: boolean; wall: boolean; glows: boolean; steams: boolean; items: Item[] }
  interface Words { pill: string; title: string; how: string; length: string; start: string; later: string; leave: string; step: string; pick: string; hidden: string; of: string; over: string; change: string; help: string; fits: string; exact: string; add: string; keep: string; again: string; put: string; kept: string; back: string; close: string }
  interface GameData { id: string; scene: string; title: string; cart: string; room: string; sum: number; sumText: string; worktop: boolean; across: number; acrossSmall: number; locale: string; currency: string; digits: number; spots: SpotData[]; words: Words }
  type Phase = 'start' | 'pick' | 'over' | 'done'

  const doc = document
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  const fill = (tpl: string, vars: Record<string, string | number>) => tpl.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all))
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const fmtCache = new Map<string, Intl.NumberFormat>()
  const formatMoney = (data: GameData, minor: number) => {
    const worth = minor / 10 ** data.digits
    const few = Number.isInteger(worth) ? 0 : data.digits
    const key = `${data.locale} ${data.currency} ${few}`
    let nf = fmtCache.get(key)
    if (!nf) { nf = new Intl.NumberFormat(data.locale, { style: 'currency', currency: data.currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: few, maximumFractionDigits: data.digits }); fmtCache.set(key, nf) }
    return nf.format(worth)
  }
  const X_ICON = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" width="16" height="16"><path d="M18 6 6 18M6 6l12 12"/></svg>'

  let activeCleanup: (() => void) | null = null

  function revealButtons() {
    for (const btn of doc.querySelectorAll<HTMLButtonElement>('[data-game-open]')) btn.hidden = false
  }

  function start(opener: HTMLButtonElement) {
    const partId = opener.dataset.gameOpen
    if (!partId) return
    const section = doc.querySelector<HTMLElement>(`[data-part="${CSS.escape(partId)}"]`)
    if (!section || section.dataset.play !== undefined) return
    const raw = section.querySelector<HTMLScriptElement>(`[data-game-data="${CSS.escape(partId)}"]`)?.textContent
    if (!raw) return
    let data: GameData
    try { data = JSON.parse(raw) as GameData } catch { return }
    if (!data.spots || data.spots.length < 3) return
    if (activeCleanup) activeCleanup()

    const w = data.words
    const money = (n: number) => formatMoney(data, n)
    const origSpots = section.querySelector<HTMLElement>('.rm-spots')
    const sceneEl = section.querySelector<HTMLElement>('.rm-scene')
    if (!origSpots || !sceneEl) return

    const origEvening = section.style.getPropertyValue('--evening')
    const origNight = section.style.getPropertyValue('--night')
    const origLate = section.hasAttribute('data-late')
    const hasLight = section.hasAttribute('data-glides')

    const seen = new Set<string>()
    let phase: Phase = 'start'
    let at = 0
    let picks: Record<string, string> = {}
    let changes = 0
    let timer = 0
    let moved = false
    let closed = false

    const spent = () => data.spots.reduce((sum, s) => sum + (s.items.find((i) => i.id === picks[s.id])?.price ?? 0), 0)
    const complete = () => data.spots.every((s) => s.items.some((i) => i.id === picks[s.id]))
    const itemOn = (s: SpotData) => s.items.find((i) => i.id === picks[s.id])
    const spotNow = () => data.spots[at] ?? data.spots[0]!
    const helpSet = (): Record<string, string> => {
      const combos = data.spots.reduce<Item[][]>((acc, s) => acc.flatMap((prev) => s.items.map((it) => [...prev, it])), [[]])
      const best = combos
        .filter((set) => set.reduce((n, x) => n + x.price, 0) <= data.sum)
        .map((set) => ({
          set,
          changed: set.filter((x, i) => picks[data.spots[i]!.id] !== x.id).length,
          total: set.reduce((n, x) => n + x.price, 0),
        }))
        .sort((a, b) => a.changed - b.changed || b.total - a.total)[0]
      const out: Record<string, string> = {}
      if (best) data.spots.forEach((s, i) => { out[s.id] = best.set[i]!.id })
      return out
    }

    const panel = doc.createElement('section')
    panel.className = 'kg-panel'
    panel.dataset.gPanel = ''
    panel.setAttribute('aria-labelledby', `kg-title-${data.scene}`)
    panel.innerHTML =
      `<div class="kg-head">` +
        `<div class="kg-head-text"><p id="kg-title-${esc(data.scene)}" class="kg-title" tabindex="-1">${esc(data.title)}</p><p class="kg-status" data-g-status></p></div>` +
        `<button type="button" class="kg-round" data-g-leave aria-label="${esc(w.leave)}" title="${esc(w.leave)}">${X_ICON}</button>` +
      `</div>` +
      `<div class="kg-body" data-g-body></div>` +
      `<div class="kg-foot">` +
        `<p class="kg-sum" data-g-sum hidden><span class="kg-of">${esc(fill(w.of, { max: data.sumText }))}</span><span class="kg-total" data-g-total>${esc(money(0))}</span><span class="kg-bar"><i></i></span></p>` +
        `<span class="kg-do" data-g-do></span>` +
      `</div>` +
      `<p class="sr-only" aria-live="polite" aria-atomic="true" data-g-live></p>`

    const part = (name: string) => panel.querySelector<HTMLElement>(`[data-g-${name}]`)!
    const statusEl = part('status'), bodyEl = part('body'), sumEl = part('sum'), totalEl = part('total'), doEl = part('do'), liveEl = part('live')
    let liveHost = doc.querySelector<HTMLElement>('[data-g-announce]')
    if (!liveHost) { liveHost = doc.createElement('p'); liveHost.className = 'sr-only'; liveHost.setAttribute('aria-live', 'polite'); liveHost.setAttribute('aria-atomic', 'true'); liveHost.dataset.gAnnounce = ''; doc.body.append(liveHost) }
    const say = (text: string) => { const target = closed ? liveHost! : liveEl; target.textContent = ''; setTimeout(() => { target.textContent = text }, 10) }

    const gameSpots = doc.createElement('ul')
    gameSpots.className = 'rm-spots kg-spots'
    gameSpots.setAttribute('aria-label', data.title)
    if (data.worktop) gameSpots.dataset.worktop = ''
    gameSpots.hidden = true

    const under = [...section.querySelectorAll<HTMLElement>('.rm-line, .rm-tray, .rm-foot, [data-rail], [data-share], [data-save], [data-count], .rm-lamp')]
    for (const el of under) el.inert = true

    const ends = new AbortController()
    const signal = ends.signal
    sceneEl.append(gameSpots)
    section.append(panel)
    section.dataset.play = 'start'

    const focus = (sel: string) => panel.querySelector<HTMLElement>(sel)?.focus({ preventScroll: true })

    function renderScene(activeId: string | null, landedIds: string[] = []) {
      const itemsHtml = data.spots.map((s) => {
        const chosen = itemOn(s)
        const ghost = chosen ?? s.items[0]!
        const isAt = activeId === s.id
        const isLanded = landedIds.includes(s.id)
        const style = `--x:${s.x};--xs:${s.xSmall};--y:${s.y}`
        const attrs = [
          `class="rm-spot"`,
          `data-spot="${esc(s.id)}"`,
          chosen ? `data-on=""` : '',
          s.hangs ? `data-hangs=""` : '',
          s.wall || s.hangs ? `data-wall=""` : '',
          s.wall && s.y <= 2 ? `data-lies=""` : '',
          s.glows ? `data-glows=""` : '',
          isAt ? `data-at=""` : '',
          isLanded ? `data-land=""` : '',
          `style="${style}"`,
        ].filter(Boolean).join(' ')
        const shape = ghost.alone
          ? `<span class="rm-shape rm-alone" style="--w:${ghost.wide};--alone:url(&quot;${esc(ghost.alone)}&quot;);aspect-ratio:${ghost.shape}"${chosen ? '' : ' data-ghost=""'}>${chosen ? `<img src="${esc(ghost.alone)}" alt="" decoding="async">` : ''}</span>`
          : ghost.wide
            ? `<span class="rm-shape" style="--w:${ghost.wide};aspect-ratio:${(ghost.cut[2] * ghost.shape) / ghost.cut[3]}"${chosen ? '' : ' data-ghost=""'}><img src="${esc(ghost.img)}" alt="" decoding="async" style="width:${10000 / ghost.cut[2]}%;left:${(-100 * ghost.cut[0]) / ghost.cut[2]}%;top:${(-100 * ghost.cut[1]) / ghost.cut[3]}%"></span>`
            : ''
        const steam = chosen && s.steams ? '<span aria-hidden="true" class="rm-steam"><i></i><i></i><i></i></span>' : ''
        const plus = !chosen ? '<span class="rm-plus rounded-full" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" width="16" height="16"><path d="M5 12h14M12 5v14"/></svg></span>' : ''
        const label = chosen ? `${s.name}: ${chosen.name}, ${money(chosen.price)}` : `${s.name}: ${w.hidden}`
        return `<li ${attrs}><button type="button" class="rm-thing kg-spot-btn" data-g-spot="${esc(s.id)}" aria-label="${esc(label)}">${shape}${steam}${plus}</button></li>`
      }).join('')
      gameSpots.innerHTML = itemsHtml
    }

    function flyPiece(imgEl: HTMLImageElement | null, spotId: string) {
      if (!imgEl || calm()) return
      const target = gameSpots.querySelector<HTMLElement>(`[data-spot="${CSS.escape(spotId)}"] .rm-shape`)
      const startRect = imgEl.getBoundingClientRect()
      const endRect = target?.getBoundingClientRect()
      if (!endRect || !endRect.width || !startRect.width || endRect.bottom < 0 || endRect.top > innerHeight) return
      const copy = new Image()
      const alone = target!.classList.contains('rm-alone')
      copy.src = alone ? (target!.querySelector<HTMLImageElement>('img')?.currentSrc || imgEl.currentSrc || imgEl.src) : (imgEl.currentSrc || imgEl.src)
      copy.alt = ''
      copy.className = 'rm-carried'
      const by = Math.min(startRect.width / endRect.width, startRect.height / endRect.height)
      const dx = startRect.left + startRect.width / 2 - endRect.left - endRect.width / 2
      const dy = startRect.top + startRect.height / 2 - endRect.top - endRect.height / 2
      Object.assign(copy.style, { left: `${endRect.left}px`, top: `${endRect.top}px`, width: `${endRect.width}px`, height: `${endRect.height}px` })
      doc.body.append(copy)
      const toSpot = gameSpots.querySelector<HTMLElement>(`[data-spot="${CSS.escape(spotId)}"]`)
      if (toSpot) toSpot.dataset.wait = ''
      const steps = Array.from({ length: 13 }, (_, i) => {
        const t = i / 12, left = 1 - t
        return { transform: `translate(${dx * left}px, ${dy * left - Math.sin(t * Math.PI) * 42}px) scale(${by + (1 - by) * t})` }
      })
      copy.animate(steps, { duration: 320, easing: 'cubic-bezier(0.3, 0.1, 0.5, 1)', fill: 'both' }).finished.catch(() => undefined).then(() => {
        copy.remove()
        if (toSpot) { delete toSpot.dataset.wait; toSpot.dataset.land = 'down' }
      })
    }

    function standString() {
      return data.spots.flatMap((s) => (picks[s.id] ? [`${s.id}~${picks[s.id]}`] : [])).join('.')
    }

    function priceHtml(item: Item, flip = false) {
      return seen.has(item.id)
        ? `<span class="kg-price${flip ? ' kg-flip' : ''}">${esc(money(item.price))}</span>`
        : `<span class="kg-price" data-hidden="" aria-hidden="true">?</span><span class="sr-only">${esc(w.hidden)}</span>`
    }

    function renderFoot() {
      const now = spent()
      const left = data.sum - now
      sumEl.hidden = phase === 'start'
      totalEl.textContent = money(now)
      sumEl.style.setProperty('--fill', String(Math.min(1, now / Math.max(1, data.sum))))
      sumEl.toggleAttribute('data-over', now > data.sum)
      sumEl.toggleAttribute('data-fit', phase === 'done')

      if (phase === 'start') {
        doEl.innerHTML = `<button type="button" class="kg-quiet" data-g-leave>${esc(w.later)}</button><button type="button" class="kg-main" data-g-start>${esc(w.start)}</button>`
      } else if (phase === 'over' && changes >= 3) {
        doEl.innerHTML = `<button type="button" class="kg-main" data-g-help>${esc(w.help)}</button>`
      } else if (phase === 'done') {
        const hiddenInputs = data.spots.map((s) => picks[s.id] ? `<input type="hidden" name="add" value="${esc(picks[s.id]!)}">` : '').join('')
        doEl.innerHTML = `<form method="post" action="${esc(data.cart)}" data-add class="kg-add-form">${hiddenInputs}<button type="submit" data-add-button class="kg-main">${esc(w.add)}</button></form>`
      } else {
        doEl.innerHTML = ''
      }
      void left
    }

    function render() {
      const s = spotNow()
      const now = spent()
      const left = data.sum - now
      if (phase === 'start') {
        statusEl.textContent = w.length
        bodyEl.innerHTML = `<p class="kg-how">${esc(fill(w.how, { sum: data.sumText }))}</p>`
      } else if (phase === 'pick') {
        statusEl.textContent = `${fill(w.step, { n: at + 1 })}. ${fill(w.pick, { spot: s.name })}`
        const cards = s.items.map((item) =>
          `<li class="kg-choice"><button type="button" class="rm-card kg-card" data-g-put="${esc(item.id)}" aria-pressed="${picks[s.id] === item.id}">` +
          `<span class="rm-shot kg-shot"><img src="${esc(item.img)}"${item.srcSet ? ` srcset="${esc(item.srcSet)}" sizes="64px"` : ''} alt="" decoding="async" class="kg-img"></span>` +
          `<span class="kg-meta">${item.brand ? `<span class="kg-brand">${esc(item.brand)}</span>` : ''}<span class="kg-name">${esc(item.name)}</span>${priceHtml(item)}</span>` +
          `</button></li>`
        ).join('')
        bodyEl.innerHTML = `<ul class="kg-cards" aria-label="${esc(fill(w.pick, { spot: s.name }))}">${cards}</ul>`
      } else {
        statusEl.textContent = phase === 'over'
          ? fill(w.over, { over: money(-left) })
          : left > 0 ? fill(w.fits, { left: money(left) }) : fill(w.exact, { max: data.sumText })
        const minis = data.spots.map((sp) => {
          const item = itemOn(sp)
          if (!item) return ''
          return `<li><button type="button" class="rm-card kg-mini" data-g-spot="${esc(sp.id)}" aria-label="${esc(`${fill(w.change, { spot: sp.name })}: ${item.name}, ${money(item.price)}`)}">` +
            `<span class="rm-shot kg-mini-shot"><img src="${esc(item.img)}"${item.srcSet ? ` srcset="${esc(item.srcSet)}" sizes="48px"` : ''} alt="" decoding="async" class="kg-img"></span>` +
            `<span class="kg-mini-text"><span class="kg-mini-name">${esc(item.name)}</span><span class="kg-price">${esc(money(item.price))}</span></span>` +
            `</button></li>`
        }).join('')
        const keepUrl = `${data.room}?room=${encodeURIComponent(data.scene)}&stand=${encodeURIComponent(standString())}&at=${encodeURIComponent(data.spots[0]!.id)}`
        const acts = `<div class="kg-acts">` +
          `<a class="kg-quiet" data-g-keep data-ask="still" href="${esc(keepUrl)}">${esc(w.keep)}</a>` +
          `<button type="button" class="kg-quiet" data-g-again>${esc(w.again)}</button>` +
          `</div>`
        bodyEl.innerHTML = `<ul class="kg-minis">${minis}</ul>${acts}`
      }
      renderFoot()
    }

    function begin() {
      phase = 'pick'
      at = 0
      picks = {}
      seen.clear()
      changes = 0
      moved = true
      origSpots!.hidden = true
      gameSpots.hidden = false
      section!.dataset.play = 'on'
      if (hasLight) { section!.style.setProperty('--evening', '0'); section!.style.setProperty('--night', '0'); section!.removeAttribute('data-late') }
      renderScene(spotNow().id)
      render()
      focus('[data-g-put]')
      say(statusEl.textContent ?? '')
    }

    function put(id: string, btn: HTMLElement) {
      const s = spotNow()
      const item = s.items.find((x) => x.id === id)
      if (!item || picks[s.id] === id) return
      const wasComplete = complete()
      picks = { ...picks, [s.id]: id }
      if (wasComplete) changes++
      seen.add(id)
      renderScene(s.id, [s.id])
      flyPiece(btn.querySelector('img'), s.id)
      for (const b of bodyEl.querySelectorAll<HTMLElement>('[data-g-put]')) b.setAttribute('aria-pressed', String(b.dataset.gPut === id))
      const priceEl = btn.querySelector<HTMLElement>('.kg-price')
      if (priceEl) {
        priceEl.removeAttribute('data-hidden')
        priceEl.removeAttribute('aria-hidden')
        priceEl.textContent = money(item.price)
        if (!calm()) { priceEl.classList.remove('kg-flip'); void priceEl.offsetWidth; priceEl.classList.add('kg-flip') }
      }
      btn.querySelector('.sr-only')?.remove()
      renderFoot()
      say(fill(w.put, { name: item.name, price: money(item.price), total: money(spent()), max: data.sumText }))
      clearTimeout(timer)
      timer = window.setTimeout(advance, calm() ? 250 : 900)
    }

    function advance() {
      const emptyIdx = data.spots.findIndex((s) => !picks[s.id])
      if (emptyIdx >= 0) {
        at = emptyIdx
        renderScene(spotNow().id)
        render()
        focus('[data-g-put]')
        say(statusEl.textContent ?? '')
        return
      }
      phase = spent() <= data.sum ? 'done' : 'over'
      section!.dataset.play = phase
      renderScene(null)
      render()
      focus(phase === 'done' ? `[data-add-button]` : '[data-g-spot]')
      say(statusEl.textContent ?? '')
    }

    function change(spotId: string) {
      if (phase === 'start') return
      const idx = data.spots.findIndex((s) => s.id === spotId)
      if (idx < 0 || !picks[spotId]) return
      clearTimeout(timer)
      phase = 'pick'
      at = idx
      section!.dataset.play = 'on'
      renderScene(spotId)
      render()
      focus('[data-g-put][aria-pressed="true"]')
      say(statusEl.textContent ?? '')
    }

    function help() {
      const next = helpSet()
      const landed = data.spots.filter((s) => next[s.id] !== picks[s.id]).map((s) => s.id)
      picks = next
      for (const s of data.spots) if (next[s.id]) seen.add(next[s.id]!)
      phase = 'done'
      section!.dataset.play = 'done'
      renderScene(null, landed)
      render()
      focus('[data-add-button]')
      say(statusEl.textContent ?? '')
    }

    function end(keep: boolean) {
      if (closed) return
      closed = true
      activeCleanup = null
      clearTimeout(timer)
      ends.abort()
      panel.remove()
      gameSpots.remove()
      origSpots!.hidden = false
      delete section!.dataset.play
      for (const el of under) el.inert = false
      if (hasLight) {
        if (origEvening) section!.style.setProperty('--evening', origEvening); else section!.style.removeProperty('--evening')
        if (origNight) section!.style.setProperty('--night', origNight); else section!.style.removeProperty('--night')
        if (origLate) section!.setAttribute('data-late', ''); else section!.removeAttribute('data-late')
      }
      if (keep) say(w.kept)
      else if (moved) say(w.back)
      opener.focus({ preventScroll: true })
    }

    activeCleanup = () => end(false)

    panel.addEventListener('click', (e) => {
      const el = e.target instanceof Element ? e.target.closest<HTMLElement>('button, a') : null
      if (!el) return
      const d = el.dataset
      if (d.gPut) put(d.gPut, el)
      else if (d.gSpot) change(d.gSpot)
      else if (d.gStart !== undefined || d.gAgain !== undefined) begin()
      else if (d.gLeave !== undefined) end(false)
      else if (d.gHelp !== undefined) help()
      else if (d.gKeep !== undefined) {
        const href = el.getAttribute('href')
        e.preventDefault()
        end(true)
        if (href) {
          const temp = doc.createElement('a')
          temp.href = href
          temp.dataset.ask = 'still'
          temp.hidden = true
          doc.body.append(temp)
          temp.click()
          temp.remove()
        }
      }
    }, { signal })

    gameSpots.addEventListener('click', (e) => {
      const btn = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-g-spot]') : null
      if (btn?.dataset.gSpot) change(btn.dataset.gSpot)
    }, { signal })

    addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return
      if (doc.querySelector('dialog[open]')) return
      end(false)
    }, { signal, capture: true })

    render()
    focus(`#kg-title-${CSS.escape(data.scene)}`)
    say(`${data.title}. ${statusEl.textContent ?? ''}`)
  }

  doc.addEventListener('click', (e) => {
    const btn = e.target instanceof Element ? e.target.closest<HTMLButtonElement>('[data-game-open]') : null
    if (btn) start(btn)
  })

  revealButtons()
}
