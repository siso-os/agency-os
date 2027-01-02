// origin: a partner's screen, taken over as code and set on the box. The one small script of the shop: it goes to the page as text
// (`base/spoken.ts`), so it names nothing outside itself. Every page works without it. With it, a form that says `data-ask` is answered in
// place: the server draws the parts that changed (`data-part`), and they are put where they stand.
export function live(base: string): void {
  const doc = document, root = doc.documentElement, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, wide = () => matchMedia('(min-width: 900px)').matches
  const all = <T extends HTMLElement>(what: string, from: ParentNode = doc) => [...from.querySelectorAll<T>(what)], one = <T extends HTMLElement>(what: string, from: ParentNode = doc) => from.querySelector<T>(what)
  const keep = (name: string, value: string) => { doc.cookie = `${name}=${value}; path=${base}; max-age=31536000; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}` }

  /** What was pressed in the list of a room, and where it lay then: it is carried from there to its place. */
  let held_: { src: string; at: DOMRect } | null = null
  async function carry(to: HTMLElement, { src, at }: { src: string; at: DOMRect }) {
    const picture = one('.rm-shape', to), end = picture?.getBoundingClientRect(); if (!end || !end.width || end.bottom < 0 || end.top > innerHeight) return
    const copy = new Image(), by = Math.min(at.width / end.width, at.height / end.height), alone = picture!.classList.contains('rm-alone'), x = at.left + at.width / 2 - end.left - end.width / 2, y = at.top + at.height / 2 - end.top - end.height / 2
    copy.src = alone ? one<HTMLImageElement>('img', picture!)?.currentSrc || src : src; copy.alt = ''; copy.className = 'rm-carried'; Object.assign(copy.style, { left: `${end.left}px`, top: `${end.top}px`, width: `${end.width}px`, height: `${end.height}px`, ...(alone ? {} : { mixBlendMode: 'multiply' }) }); doc.body.append(copy); to.dataset.wait = ''
    const steps = Array.from({ length: 13 }, (_, i) => { const t = i / 12, left = 1 - t; return { transform: `translate(${x * left}px, ${y * left - Math.sin(t * Math.PI) * 46}px) scale(${by + (1 - by) * t})` } })
    await copy.animate(steps, { duration: 340, easing: 'cubic-bezier(0.3, 0.1, 0.5, 1)', fill: 'both' }).finished.catch(() => undefined); copy.remove(); delete to.dataset.wait; to.dataset.land = 'down'
  }

  // The whole window is the room. It grows into it from where it stands, and goes back there with its button or Esc.
  const roomy = matchMedia('(min-width: 1280px) and (min-aspect-ratio: 13 / 10)'), whole = () => one('.rm-lit[data-whole]'); let quiet: HTMLElement[] = []
  /** Its pictures are fetched as large as they stand in `whole` now: what they say of themselves is for a room of 800, or of 1200 where it goes from edge to edge. */
  const sharp = (room: ParentNode, large: HTMLElement) => { const more = one('.rm-scene', large)!.clientWidth / (large.dataset.wide === undefined ? 800 : 1200); for (const img of all<HTMLImageElement>('.rm-scene img', room)) img.sizes = (img.dataset.own ??= img.sizes).replace(/\) (\d+)px/, (_, px) => `) ${Math.ceil(Number(px) * more)}px`) }
  function grow(room: HTMLElement, on: boolean) {
    const turn = () => {
      room.toggleAttribute('data-whole', on); for (const each of quiet.splice(0)) each.inert = false
      // Nothing behind it can be reached; what the shop says on top of it still can.
      if (on) { for (let at: HTMLElement = room; at.parentElement && at !== doc.body; at = at.parentElement) for (const each of at.parentElement.children) if (each instanceof HTMLElement && each !== at && !each.inert && !each.matches('dialog, [aria-live], [data-room], script, style')) { each.inert = true; quiet.push(each) } sharp(room, room) }
      one(on ? '[data-room-shrink]' : '[data-room-grow]', room)?.focus({ preventScroll: true })
    }
    if (!doc.startViewTransition || calm()) { turn(); return }
    room.style.setProperty('view-transition-name', 'room'); void doc.startViewTransition(turn).finished.finally(() => room.style.removeProperty('view-transition-name'))
  }
  roomy.addEventListener('change', () => { const room = whole(); if (room && !roomy.matches) grow(room, false) })
  // First whoever hears a key: what lies on top of the room, a game or a card, is closed before the room is.
  addEventListener('keydown', (event) => { const room = whole(); if (event.key === 'Escape' && room && !one('dialog[open]') && !one('.rm[data-play]', room)) { event.preventDefault(); grow(room, false) } }, true)

  /** Puts each part where the old one stands. Whoever stood in one stands there again. */
  function swap(from: ParentNode) {
    const come: HTMLElement[] = [], from_ = held_; held_ = null
    for (const part of all('[data-part]', from)) {
      if (part.parentElement?.closest('[data-part]')) continue
      for (const old of all(`[data-part="${part.dataset.part}"]`)) {
        const at = doc.activeElement, held = at instanceof HTMLElement && old.contains(at) ? { id: at.id, name: at.getAttribute('name'), value: (at as HTMLInputElement).value, again: at.dataset.again, end: at instanceof HTMLInputElement && at.type === 'text' ? at.selectionStart : null } : null
        const next = part.cloneNode(true) as HTMLElement, place = one('[data-keeps-place]', old), there = place && one(`[data-keeps-place="${CSS.escape(place.dataset.keepsPlace!)}"]`, next), at_ = place && [place.scrollLeft, place.scrollTop] as const
        all('[data-stands]', next).filter((each) => !one(`[data-stands="${CSS.escape(each.dataset.stands!)}"]`, old)).forEach((each, i) => { each.dataset.land = ''; each.style.setProperty('--step', String(i)); come.push(each) })
        const large = old.closest<HTMLElement>('[data-whole]'); if (large) sharp(next, large)
        // The light of a room goes from how it was to how it is.
        const glides = next.dataset.glides?.split(' ') ?? [], goes = glides.map((name) => next.style.getPropertyValue(name)); for (const name of glides) next.style.setProperty(name, old.style.getPropertyValue(name) || '0')
        old.replaceWith(next); if (glides.length) { void next.offsetWidth; glides.forEach((name, i) => next.style.setProperty(name, goes[i]!)) } if (there && at_) there.scrollTo({ left: at_[0], top: at_[1], behavior: 'instant' })
        if (!held) continue
        const back = held.again ? one(`[data-again="${CSS.escape(held.again)}"]`, next) : held.id ? next.querySelector<HTMLElement>(`#${CSS.escape(held.id)}`) : held.name ? all<HTMLInputElement>(`[name="${CSS.escape(held.name)}"]`, next).find((each) => each.value === held.value) ?? null : null
        back?.focus({ preventScroll: true }); if (held.end !== null && back instanceof HTMLInputElement) back.setSelectionRange(held.end, held.end)
      }
    }
    if (from_ && come.length === 1 && !calm()) void carry(come[0]!, from_)
    const many = one('[data-cart-count]')?.textContent; if (many) for (const each of all('[data-says]')) each.setAttribute('aria-label', each.dataset.says!.replace('#', many))
    dress()
  }
  let asked = 0
  async function ask(to: string, body?: FormData): Promise<HTMLTemplateElement | null> {
    const mine = ++asked, got = await fetch(to, { headers: { 'x-shop': '1' }, ...(body ? { method: 'POST', body: new URLSearchParams([...body].flatMap(([name, value]) => (typeof value === 'string' ? [[name, value]] : []))) } : {}) }), goes = got.headers.get('x-to')
    if (goes) { location.assign(goes); return null }
    const text = await got.text(); if (!body && mine !== asked) return null
    const made = doc.createElement('template'); made.innerHTML = text; return made
  }

  // Menus: one at a time, shut by a press outside and by Escape. The strip at the foot of a phone opens the same ones.
  const OPENERS = [['[data-menu-toggle]', 'details[data-menu]', '(max-width: 1023px)'], ['[data-area-toggle]', 'details[data-area-menu]', '(max-width: 1023px)'], ['[data-help-toggle]', 'details[data-help-menu]', '(max-width: 899px)']] as const
  const opened = () => all<HTMLDetailsElement>('details[data-close-outside][open]')
  for (const [, target, width] of OPENERS) matchMedia(width).addEventListener('change', () => { const menu = one<HTMLDetailsElement>(target); if (menu) menu.open = false })
  const away = (event: Event) => { const at = event.target as Element; for (const menu of opened()) if ((!menu.contains(at) && !(event.type === 'focusin' && at.contains(menu))) || at.closest?.('[data-sheet-backdrop]')) menu.open = false }
  doc.addEventListener('pointerdown', away); doc.addEventListener('focusin', away)
  doc.addEventListener('keydown', (event) => { if (event.key === 'Escape') for (const menu of opened()) { menu.open = false; one('summary', menu)?.focus() } })
  /** On a phone the bar goes under by the height of its strip, and what hangs below it goes along. */
  const tuck = () => root.toggleAttribute('data-tucked', scrollY > 28); addEventListener('scroll', tuck, { passive: true }); tuck()

  // The basket.
  const basket = () => all('[data-cart-link]').find((each) => each.getClientRects().length > 0 && !each.closest('[inert]'))
  function takes() {
    const to = basket(); if (!to || calm()) return
    to.animate({ transform: ['none', 'scale(1.22, 0.82)', 'scale(0.92, 1.1)', 'scale(1.04, 0.98)', 'none'] }, { duration: 380, easing: 'ease-out' })
    one('[data-cart-count]', to)?.animate({ transform: ['none', 'scale(1.55) rotate(-8deg)', 'scale(0.95) rotate(4deg)', 'none'] }, { duration: 360, easing: 'ease-out' })
  }
  async function fly(picture: HTMLImageElement | null | undefined, button: Element | null) {
    const box = basket()?.getBoundingClientRect(), start = button?.getBoundingClientRect(); if (!box || !start || !picture || calm()) return
    const from = { x: start.left + start.width / 2, y: start.top + start.height / 2 }, to = { x: box.left + box.width / 2, y: box.top + box.height / 2 }, copy = new Image(); copy.src = picture.currentSrc || picture.src; copy.alt = ''; copy.className = 'mo-flying'
    Object.assign(copy.style, { left: `${from.x - 36}px`, top: `${from.y - 36}px`, width: '72px', height: '72px' }); doc.body.append(copy)
    const top = Math.min(from.y, to.y) - Math.min(120, Math.abs(to.x - from.x) * 0.32 + 38), side = from.x + (to.x - from.x) * 0.35, steps = Array.from({ length: 15 }, (_, i) => { const t = i / 14, on = (a: number, b: number, c: number) => (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c; return { transform: `translate(${on(from.x, side, to.x) - from.x}px, ${on(from.y, top, to.y) - from.y}px) scale(${1 - 0.6 * t})`, opacity: t > 0.9 ? 0 : 1 } })
    await copy.animate(steps, { duration: 440, easing: 'cubic-bezier(0.34, 0.02, 0.68, 0.42)', fill: 'both' }).finished.catch(() => undefined); copy.remove()
  }
  let back: HTMLElement | null = null
  function moment() {
    const box = one<HTMLDialogElement>('[data-added-moment]'); if (!box || box.open) return
    back = doc.activeElement as HTMLElement | null; if (wide()) { box.show(); one('[data-added-close]', box)?.focus() } else box.showModal()
    box.addEventListener('close', () => { if (box.contains(doc.activeElement) || doc.activeElement === doc.body) back?.focus() })
  }
  const shut = (event: Event) => { const box = one<HTMLDialogElement>('[data-added-moment]'), at = event.target as Element; if (box?.open && (event instanceof KeyboardEvent ? event.key === 'Escape' : !box.contains(at) || at === box)) box.close() }
  doc.addEventListener('pointerdown', shut); doc.addEventListener('keydown', shut)

  // The counter: what somebody asks is answered on a card over the page, which stays as it is. Nothing of it goes into the history of the browser.
  const counter = () => one<HTMLDialogElement>('dialog[data-counter-sheet]')
  let turnAt = 0, shownAt = ''
  async function teller(to: string, form?: HTMLFormElement, body?: FormData) {
    const sheet = counter(); if (!sheet) { location.assign(to); return }
    if (!sheet.open) { sheet.showModal(); const field = one('[data-counter-ask] input[name="q"]', sheet); if (wide()) field?.focus({ preventScroll: true }); else sheet.focus() } if (!form && to === shownAt) return
    const mine = ++turnAt, old = one('[data-counter-body]', sheet)!, small = { 'x-shop': '1' }; old.setAttribute('aria-busy', 'true')
    const fails = () => { if (mine !== turnAt) return; if (form) form.submit(); else location.assign(to) }
    try {
      let got = await fetch(to, { headers: small, ...(body ? { method: 'POST', body: new URLSearchParams([...body].flatMap(([name, value]) => (typeof value === 'string' ? [[name, value]] : []))) } : {}) })
      const goes = got.headers.get('x-to'); if (goes) got = await fetch(goes, { headers: small })
      const made = doc.createElement('template'); made.innerHTML = got.ok ? await got.text() : ''; if (mine !== turnAt) return
      const next = one('[data-counter-body]', made.content); if (!next) { fails(); return }
      // What they write while an answer is on its way is theirs, and so is the field; once it is asked, a phone puts its keys away to show the answer.
      const field = one<HTMLInputElement>('[data-counter-ask] input[name="q"]', old), writes = !!field && field === doc.activeElement, typed = writes ? field.value : '', ahead = writes && (!form || typed !== (new URL(to, location.href).searchParams.get('q') ?? '')), there = old.contains(doc.activeElement)
      next.dataset.come = ''; old.replaceWith(next); shownAt = form ? '' : to
      const now = one<HTMLInputElement>('[data-counter-ask] input[name="q"]', next); if (now && there) { if (ahead) now.value = typed; if (ahead || wide()) now.focus({ preventScroll: true }); else sheet.focus() }
      // Only their number was wrong: what they wrote stands there still, and the field for it is theirs.
      const again = one<HTMLFormElement>('form[method="post"]:has([aria-invalid])', next); if (again && body) { for (const name of ['name', 'reach']) { const at = one<HTMLInputElement>(`input[name="${name}"]`, again), was = body.get(name); if (at && typeof was === 'string') at.value = was } one('[aria-invalid]', again)?.focus() }
      const says = one('[data-counter-says]', sheet), said = one('[role="status"]', next)?.textContent ?? ''; if (says) { says.textContent = said; setTimeout(() => { if (says.textContent === said) says.textContent = '' }, 2000) }
    } catch { fails() }
  }
  const atCounter = (link: HTMLAnchorElement) => !!counter() && (link.hasAttribute('data-counter-open') || (link.hasAttribute('data-ask') && !!link.closest('[data-counter-sheet]')))

  // Forms and links that are answered in place.
  let busy = false; const waits: string[] = []
  doc.addEventListener('submit', (event) => {
    const form = event.target as HTMLFormElement, by = event.submitter as HTMLButtonElement | null, add = form.hasAttribute('data-add')
    if (event.defaultPrevented || (!add && !form.hasAttribute('data-ask'))) return
    if (form.closest('[data-counter-sheet]')) {
      event.preventDefault(); const body = new FormData(form), at = new URL(form.getAttribute('action')!, location.href), post = form.method === 'post'
      if (!post) at.search = new URLSearchParams([...body].flatMap(([name, value]) => (typeof value === 'string' && value ? [[name, value]] : []))).toString()
      void teller(at.href, form, post ? body : undefined); return
    }
    event.preventDefault(); if (busy) { if (by?.dataset.again) waits.push(by.dataset.again); return }
    const body = new FormData(form, by), to = by?.getAttribute('formaction') ?? form.getAttribute('action') ?? location.href, buttons = add ? all('[data-add-button]') : by ? [by] : [], fails = () => { busy = false; for (const each of buttons) each.removeAttribute('aria-busy'); if (form.isConnected) form.submit() }
    if (form.method !== 'post') { const sheet = by?.closest('details'); if (sheet) sheet.open = false; const at = new URL(to, location.href); at.search = new URLSearchParams([...body].flatMap(([name, value]) => (typeof value === 'string' && value ? [[name, value]] : []))).toString(); void go(at.href); return }
    busy = true; const goes = by?.name === 'go'
    for (const each of buttons) if (!goes) each.setAttribute('aria-busy', 'true')
    if (add && !goes) void fly(all<HTMLImageElement>('[data-gallery] li img').find((img) => { const at = img.getBoundingClientRect(); return at.width > 0 && at.left >= -at.width / 2 && at.right <= innerWidth + at.width / 2 }) ?? form.closest('[data-card-with-form]')?.querySelector('img'), by)
    Promise.all([ask(to, body), new Promise((done) => setTimeout(done, add && !goes ? 450 : 0))]).then(([made]) => {
      busy = goes && !made; for (const each of buttons) each.removeAttribute('aria-busy')
      if (!made) return
      const went = one<HTMLElement>('[data-went]', made.content); swap(made.content)
      if (add && went) { takes(); navigator.vibrate?.(12); moment() } else one('[data-focus]', one('main') ?? doc)?.focus()
      const next = waits.shift(); if (next) one<HTMLButtonElement>(`[data-again="${CSS.escape(next)}"]`)?.click()
    }).catch(fails)
  })
  /** Another list of the same page: its address stands in the bar, and the way back leads to the one before. */
  async function go(to: string, push = true, still = false) {
    const busy_ = all('[data-part="list"]'); for (const each of busy_) each.setAttribute('aria-busy', 'true')
    const made = await ask(to).catch(() => null); for (const each of busy_) each.removeAttribute('aria-busy')
    if (!made) return
    if (!one('[data-part]', made.content)) { location.assign(to); return }
    // What comes into a room is there before it lands.
    const come = all<HTMLImageElement>('[data-stands] img', made.content).map((each) => { const img = new Image(); img.sizes = each.sizes; img.srcset = each.srcset; img.src = each.src; return img.decode().catch(() => undefined) }); if (come.length) await Promise.race([Promise.all(come), new Promise((done) => setTimeout(done, 700))])
    const y = scrollY; swap(made.content); if (push) history[still ? 'replaceState' : 'pushState']({ list: 1 }, '', to); page_ = location.pathname + location.search; scrollTo(0, y)
    const said = new URL(to, location.href).searchParams; for (const each of all<HTMLInputElement>('[data-filters] [data-soon] input[name]')) each.checked = each.value ? said.getAll(each.name).includes(each.value) : !said.get(each.name)
  }
  let page_ = location.pathname + location.search
  addEventListener('popstate', () => { const now = location.pathname + location.search; if (now === page_) return; page_ = now; if (one('[data-part="list"]')) void go(location.href, false); else location.reload() })
  doc.addEventListener('change', (event) => {
    const field = event.target as HTMLInputElement
    if (field.matches('[data-area-pick]') && field.checked) { keep('area', field.value); root.dataset.area = field.value; for (const each of all<HTMLInputElement>('[data-area-pick]')) each.checked = each.value === field.value; const menu = field.closest('details'); if (menu) menu.open = false; return }
    if (field.matches('[data-option-pick]')) { pick(field.value); return }
    if (field.id === 'buy-qty') { step(0); return }
    const form = field.form; if (form?.hasAttribute('data-ask') && field.closest('[data-soon]')) form.requestSubmit(one<HTMLButtonElement>('[data-quiet]', form) ?? undefined)
  })
  doc.addEventListener('click', (event) => {
    const at = event.target as Element, link = at.closest<HTMLAnchorElement>('a[href]'), plain = !(event.ctrlKey || event.metaKey || event.shiftKey || event.button)
    if (at.closest('[data-added-close]')) { one<HTMLDialogElement>('[data-added-moment]')?.close(); return }
    const colourBtn = at.closest<HTMLButtonElement>('[data-colour-pick]')
    if (colourBtn) { pick(colourBtn.dataset.colourPick!); return }
    for (const [button, target, width] of OPENERS) { const menu = at.closest(button) && one<HTMLDetailsElement>(target); if (!menu || !menu.getClientRects().length || !matchMedia(width).matches) continue; event.preventDefault(); menu.open = true; one('summary:not(.hidden), :scope > div input, :scope > div a', menu)?.focus(); return }
    const by = at.closest<HTMLElement>('[data-step]')
    if (by) { step(Number(by.dataset.step)); return }
    if (at.closest('[data-open-filters]')) { const sheet = one<HTMLDetailsElement>('details.filters'); if (sheet) { sheet.scrollIntoView({ block: 'center' }); sheet.open = true; one('summary', sheet)?.focus({ preventScroll: true }) } return }
    const door = at.closest<HTMLElement>('[data-open]'); if (door) { one<HTMLDialogElement>(door.dataset.open!)?.showModal(); return }
    if (at.closest('[data-close]') || at.matches('dialog[data-sheet]')) { at.closest('dialog')?.close(); return }
    if (link && plain && atCounter(link)) { event.preventDefault(); void teller(link.href); return }
    if (link && plain && link.origin === location.origin) link.closest<HTMLDialogElement>('[data-counter-sheet]')?.close()
    if (link && plain && link.hasAttribute('data-ask')) { event.preventDefault(); void go(link.href, true, link.dataset.ask === 'still'); return }
    const pill = at.closest<HTMLElement>('[data-deal-tab] a[data-g]'), tab = pill?.closest<HTMLElement>('[data-deal-tab]')
    if (pill && tab && plain) { event.preventDefault(); for (const each of all('a[data-g]', tab)) { if (each === pill) each.setAttribute('aria-current', 'true'); else each.removeAttribute('aria-current') } for (const each of all('li[data-g]', tab)) each.hidden = !!pill.dataset.g && each.dataset.g !== pill.dataset.g; one('[data-deal-cards]', tab)?.scrollTo({ left: 0 }); return }
    const put = plain ? at.closest<HTMLElement>('.rm-card:not([aria-current])') : null, lay = put && one<HTMLImageElement>('img', put); held_ = lay ? { src: lay.currentSrc || lay.src, at: lay.getBoundingClientRect() } : null
    const size = at.closest('[data-room-grow], [data-room-shrink]'); if (size) { grow(size.closest<HTMLElement>('.rm-lit')!, size.matches('[data-room-grow]')); return }
    const share = at.closest<HTMLElement>('[data-share]'); if (share) { void send(share); return }
    const slide = at.closest<HTMLAnchorElement>('a[data-closeup]'); if (slide && plain) { event.preventDefault(); closer(slide); return }
    const thumb = at.closest<HTMLAnchorElement>('a[data-thumb]'), strip = one('ul[data-gallery]')
    // To the page of a thing: its picture here is the one that grows there. Only one at a time may have that name.
    const goes = at.closest<HTMLAnchorElement>('a[href*="/products/"]'), stood = goes && (one('img', goes) ?? one('.rm-spot[data-at] .rm-shape', goes.closest('.rm-lit') ?? goes) ?? one('img', goes.closest('[data-card], li') ?? goes))
    if (stood) { for (const each of all('[data-walks], ul[data-gallery] > li:first-child > a > *')) each.style.setProperty('view-transition-name', 'none'); stood.dataset.walks = ''; stood.style.setProperty('view-transition-name', 'thing') }
    if (thumb && strip) { const li = one(`[data-i="${thumb.dataset.thumb}"]`, strip); if (li) { event.preventDefault(); slideTo(strip, [...strip.children].indexOf(li)) } return }
    if (strip && at.closest('[data-gallery-prev]')) slideTo(strip, inView(strip) - 1)
    if (strip && at.closest('[data-gallery-next]')) slideTo(strip, inView(strip) + 1)
  })

  /** The room somebody put together is a link: handed to the phone's own sheet, or kept to be pasted. */
  async function send(by: HTMLElement) {
    const url = new URL(by.dataset.share!, location.href).href, message = by.dataset.message
    if (navigator.share && !wide()) { await navigator.share({ url, title: doc.title, ...(message ? { text: message } : {}) }).catch(() => undefined); return }
    const text = message ? message + '\n' + url : url
    const done = await navigator.clipboard?.writeText(text).then(() => true, () => false)
    if (!done) {
      const field = by.parentElement?.querySelector<HTMLTextAreaElement>('[data-paste]')
      if (field) { field.hidden = false; field.value = text; field.select() }
      else location.assign(url)
      return
    }
    by.setAttribute('data-told', ''); setTimeout(() => by.removeAttribute('data-told'), 2400)
  }

  doc.addEventListener('keydown', (event) => {
    const picker = (event.target as Element)?.closest?.('[data-colour-picker]')
    if (!picker || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    const buttons = all<HTMLButtonElement>('[data-colour-pick]', picker), idx = buttons.indexOf(event.target as HTMLButtonElement)
    if (idx < 0 || !buttons.length) return
    event.preventDefault()
    const nextIdx = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (idx + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length
    const nextBtn = buttons[nextIdx]!; nextBtn.focus(); pick(nextBtn.dataset.colourPick!)
  })

  // One product: how many, which option, its pictures.
  function step(by: number) {
    const field = one<HTMLInputElement>('#buy-qty'); if (!field) return
    const most = Number(field.max) || 20, n = Math.min(most, Math.max(1, (Math.floor(Number(field.value)) || 1) + by)); field.value = String(n)
    for (const each of all<HTMLButtonElement>('[data-qty] [data-step]')) each.disabled = each.dataset.step === '1' ? n >= most : n <= 1
  }
  function pick(id: string) {
    const made = one<HTMLTemplateElement>(`template[data-option-parts="${CSS.escape(id)}"]`); if (!made) return
    const step_ = one<HTMLInputElement>('[name="in-room"]:checked')?.value; swap(made.content); const same = step_ && one<HTMLInputElement>(`[name="in-room"][value="${step_}"]`); if (same) same.checked = true
    for (const btn of all<HTMLButtonElement>('[data-colour-pick]')) btn.setAttribute('aria-pressed', String(btn.dataset.colourPick === id))
    const field = one<HTMLInputElement>('#buy-qty')
    if (field) field.max = made.dataset.most ?? field.max; step(0); front((made.dataset.photos ?? '').split(' ').filter(Boolean)); watchBuy()
    const at = new URL(location.href); at.searchParams.set('v', id); history.replaceState(history.state, '', at); page_ = at.pathname + at.search
  }
  const smooth = (): ScrollBehavior => (calm() ? 'auto' : 'smooth')
  function slideTo(strip: HTMLElement, n: number) { const li = strip.children[n] as HTMLElement | undefined; if (!li) return; one('img', li)?.setAttribute('loading', 'eager'); strip.scrollTo({ left: li.offsetLeft - (strip.firstElementChild as HTMLElement).offsetLeft, behavior: smooth() }) }
  /** The photos that belong to the one chosen. Those of another lie behind them and wait. */
  const seen = (strip: HTMLElement) => ([...strip.children] as HTMLElement[]).filter((each) => !each.hidden)
  const inView = (strip: HTMLElement) => { const item = strip.firstElementChild as HTMLElement | null; return item ? Math.min(seen(strip).length - 1, Math.max(0, Math.round(strip.scrollLeft / Math.max(1, item.offsetWidth)))) : 0 }
  function follow() {
    const strip = one('ul[data-gallery]'); if (!strip) return
    const n = inView(strip), prev = one('[data-gallery-prev]'), next = one('[data-gallery-next]'), at = one('[data-gallery-at]'), thumbs = one('[data-thumbs]'), i = (strip.children[n] as HTMLElement | undefined)?.dataset.i
    if (prev) prev.hidden = n === 0; if (next) next.hidden = n >= seen(strip).length - 1; if (at) at.textContent = String(n + 1)
    if (thumbs) for (const each of all<HTMLAnchorElement>('a[data-thumb]', thumbs)) {
      if (each.dataset.thumb !== i) { each.removeAttribute('aria-current'); continue }
      each.setAttribute('aria-current', 'true'); const left = each.offsetLeft - thumbs.offsetLeft
      if (left < thumbs.scrollLeft || left + each.offsetWidth > thumbs.scrollLeft + thumbs.clientWidth) thumbs.scrollTo({ left: left - (thumbs.clientWidth - each.offsetWidth) / 2, behavior: smooth() })
    }
  }
  function front(mine: string[]) {
    const strip = one('ul[data-gallery]'), thumbs = one('[data-thumbs]'), key = mine.join(' '); if (!strip || !mine.length || strip.dataset.front === key) return
    strip.dataset.front = key
    for (const list of [strip, thumbs]) if (list) {
      const items = [...list.children] as HTMLElement[], at = (each: HTMLElement) => { const n = mine.indexOf(each.dataset.i!); return n >= 0 ? n : 100 * (each.hidden ? 2 : 1) + Number(each.dataset.i) }
      for (const each of items) each.hidden = !mine.includes(each.dataset.i!) && !('lead' in each.dataset)
      list.replaceChildren(...items.sort((a, z) => at(a) - at(z))); list.scrollTo({ left: 0 })
    }
    one('img', strip)?.setAttribute('loading', 'eager'); const of = one('[data-gallery-of]'); if (of) of.textContent = String(seen(strip).length); follow()
  }
  one('ul[data-gallery]')?.addEventListener('scroll', follow, { passive: true }); follow()
  let buySeen: IntersectionObserver | null = null
  function watchBuy() {
    buySeen?.disconnect(); buySeen = null
    const button = one('#buy-form [data-add-button]'), bar = one('[data-section="sticky-buy"]')
    if (!bar) return
    if (!button) { bar.removeAttribute('data-shown'); bar.setAttribute('data-hid', ''); bar.inert = true; return }
    buySeen = new IntersectionObserver(([entry]) => { if (!entry) return; bar.toggleAttribute('data-shown', !entry.isIntersecting); bar.toggleAttribute('data-hid', entry.isIntersecting); bar.inert = entry.isIntersecting })
    buySeen.observe(button)
  }
  watchBuy()

  /** The pictures as large as the screen: slide, look nearer, pull one down to put it away. */
  function closer(from: HTMLElement) {
    const strip = from.closest('ul'), frame = one<HTMLTemplateElement>('template[data-closeup-frame]')?.content.firstElementChild?.cloneNode(true), start = one<HTMLImageElement>('img', from); if (!strip || !start || !(frame instanceof HTMLDialogElement)) { location.href = (from as HTMLAnchorElement).href; return }
    const row = one('[data-closeup-row]', frame)!, glass = one('[data-closeup-zoom]', frame)!, prev = one('[data-closeup-prev]', frame)!, next = one('[data-closeup-next]', frame)!, count = one('[data-closeup-at]', frame)!
    const at = () => Math.min(row.children.length - 1, Math.max(0, Math.round(row.scrollLeft / Math.max(1, row.clientWidth)))), slide = () => row.children[at()] as HTMLElement, photo = (li: Element | undefined) => li?.querySelector('img') ?? null
    const size = (li: HTMLElement, near: boolean) => { const img = photo(li); if (!img) return; const nw = img.naturalWidth || 1000, nh = img.naturalHeight || 1000, fit = Math.min(li.clientWidth / nw, (li.clientHeight - 144) / nh, 1.6), k = near ? fit * Math.min(3, Math.max(2, 1.6 / fit)) : fit; li.toggleAttribute('data-near', near); Object.assign(img.style, { width: `${Math.round(nw * k)}px`, height: `${Math.round(nh * k)}px` }) }
    const glide = (img: HTMLElement, was: DOMRect, ms: number) => { img.style.transform = ''; const now = img.getBoundingClientRect(); if (!calm() && now.width) img.animate([{ transformOrigin: '0 0', transform: `translate(${was.left - now.left}px, ${was.top - now.top}px) scale(${was.width / now.width})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: ms, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' }) }
    const zoom = (li: HTMLElement, x: number, y: number) => { const img = photo(li); if (!img) return; const near = !li.hasAttribute('data-near'), was = img.getBoundingClientRect(); size(li, near); if (near) li.scrollTo({ left: img.offsetLeft + ((x - was.left) / was.width) * img.offsetWidth - x, top: img.offsetTop + ((y - was.top) / was.height) * img.offsetHeight - y, behavior: 'instant' }); glide(img, was, 220); tell() }
    const tell = () => { const n = at(), many = row.children.length; count.textContent = many > 1 ? `${n + 1}/${many}` : ''; prev.hidden = n === 0; next.hidden = n >= many - 1; [...row.children].forEach((li, i) => { if (i !== n && li.hasAttribute('data-near')) size(li as HTMLElement, false) }); glass.setAttribute('aria-pressed', String(!!slide()?.hasAttribute('data-near'))) }
    const turn = (by: number) => row.scrollTo({ left: (at() + by) * row.clientWidth, behavior: calm() ? 'instant' : 'smooth' })
    const leave = async () => { if (frame.hasAttribute('data-going')) return; const n = at(), home = strip.children[n] as HTMLElement | undefined; frame.setAttribute('data-going', ''); if (home) strip.scrollTo({ left: home.offsetLeft - (strip.firstElementChild as HTMLElement).offsetLeft, behavior: 'instant' }); const img = photo(slide()), to = photo(home)?.getBoundingClientRect(); if (img && to && !calm()) { const now = img.getBoundingClientRect(); await img.animate([{ transformOrigin: '0 0', transform: 'none' }, { transformOrigin: '0 0', transform: `translate(${to.left - now.left}px, ${to.top - now.top}px) scale(${to.width / now.width})`, opacity: 0.6 }], { duration: 200, easing: 'ease-in' }).finished.catch(() => undefined) } frame.close(); frame.remove(); home?.querySelector('a')?.focus({ preventScroll: true }) }
    const n = [...strip.children].indexOf(from.closest('li')!); row.replaceChildren(...seen(strip).map((li, i) => { const made = doc.createElement('li'), seen = photo(li), img = new Image(); made.className = 'pc-slide'; if (!seen) return made; img.alt = seen.alt; img.draggable = false; img.loading = i === n ? 'eager' : 'lazy'; img.src = one<HTMLAnchorElement>('a', li)?.href || seen.src; img.addEventListener('load', () => size(made, made.hasAttribute('data-near'))); made.append(img); return made }))
    doc.body.append(frame); const was = start.getBoundingClientRect(); frame.showModal(); for (const li of row.children) size(li as HTMLElement, false); row.scrollTo({ left: n * row.clientWidth, behavior: 'instant' }); tell(); const img = photo(row.children[n]); if (img) glide(img, was, 280); one('[data-closeup-close]', frame)?.focus()
    row.addEventListener('scroll', tell, { passive: true }); prev.addEventListener('click', () => turn(-1)); next.addEventListener('click', () => turn(1)); one('[data-closeup-close]', frame)!.addEventListener('click', () => void leave()); glass.addEventListener('click', () => zoom(slide(), innerWidth / 2, innerHeight / 2))
    row.addEventListener('click', (event) => { if (event.target === photo(slide())) zoom(slide(), event.clientX, event.clientY); else void leave() })
    row.addEventListener('pointermove', (event) => { const li = slide(); if (event.pointerType === 'mouse' && li.hasAttribute('data-near')) li.scrollTo({ left: (event.clientX / li.clientWidth) * (li.scrollWidth - li.clientWidth), top: (event.clientY / li.clientHeight) * (li.scrollHeight - li.clientHeight), behavior: 'instant' }) })
    frame.addEventListener('keydown', (event) => { const by = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0; if (by) { event.preventDefault(); turn(by) } }); frame.addEventListener('cancel', (event) => { event.preventDefault(); void leave() })
    let pull: { x: number; y: number; id: number } | null = null, held = false; const back_ = () => { pull = null; held = false; frame.style.removeProperty('--gone') }
    row.addEventListener('pointerdown', (event) => { if (event.pointerType !== 'mouse' && event.isPrimary && !slide().hasAttribute('data-near')) pull = { x: event.clientX, y: event.clientY, id: event.pointerId } })
    row.addEventListener('pointermove', (event) => { const img = photo(slide()); if (!pull || !img || event.pointerId !== pull.id) return; const dx = event.clientX - pull.x, dy = event.clientY - pull.y; if (!held && !(dy > 10 && dy > Math.abs(dx) * 1.2)) return; if (!held) { held = true; row.setPointerCapture(event.pointerId) } img.style.transform = `translate(${dx}px, ${Math.max(0, dy)}px) scale(${1 - Math.min(0.25, dy / 1600)})`; frame.style.setProperty('--gone', String(Math.min(0.85, dy / 420))) })
    row.addEventListener('pointerup', (event) => { const img = photo(slide()); if (pull && held && img) { if (event.clientY - pull.y > 110) void leave(); else glide(img, img.getBoundingClientRect(), 220) } back_() }); row.addEventListener('pointercancel', () => { const img = photo(slide()); if (img) img.style.transform = ''; back_() })
  }

  // What they typed at the checkout stays with this tab until it is ordered, so a look at the basket costs nothing.
  const TYPED = 'shop-typed', fields = (form: HTMLFormElement) => ([...form.elements] as HTMLInputElement[]).filter((each) => each.name && each.type !== 'hidden' && each.type !== 'submit' && each.name !== 'website')
  const typed = () => { const form = one<HTMLFormElement>('form[data-keeps]'); if (form) try { sessionStorage.setItem(TYPED, JSON.stringify(fields(form).flatMap((each) => (each.type !== 'radio' || each.checked ? [[each.name, each.value]] : [])))) } catch { /* a browser that keeps nothing */ } }
  doc.addEventListener('input', (event) => { if ((event.target as Element).closest('form[data-keeps]')) typed() })
  try {
    const form = one<HTMLFormElement>('form[data-keeps]'); if (one('[data-order]')) sessionStorage.removeItem(TYPED)
    if (form) { let moved = false; for (const [name, value] of JSON.parse(sessionStorage.getItem(TYPED) ?? '[]') as [string, string][]) for (const each of fields(form)) if (each.name === name) { if (each.type !== 'radio') each.value ||= value; else if (each.value === value && !each.checked) { each.checked = true; moved ||= name === 'way' } } if (moved) form.requestSubmit(one<HTMLButtonElement>('[data-quiet]', form) ?? undefined) }
  } catch { /* nothing was kept */ }
  // An order says how it stands when somebody comes back to it. The thank-you plays once.
  if (one('[data-order]')) { setTimeout(() => root.toggleAttribute('data-still', true), 3200); doc.addEventListener('visibilitychange', () => { if (!doc.hidden) { root.toggleAttribute('data-still', true); void go(location.href, false) } }) }

  const mark = one('[data-stuck-mark]'), strip_ = one('[data-sortbar]')
  if (mark && strip_) new IntersectionObserver(([seen]) => strip_.toggleAttribute('data-stuck', !!seen && !seen.isIntersecting && seen.boundingClientRect.top < 200), { rootMargin: '-110px 0px 0px 0px' }).observe(mark)

  // Looking for something: what was found stands under the field while it is typed.
  const field = one<HTMLInputElement>('#hd-q'), found = one('[data-search-list]'), form = field?.form, say = one('[data-search-live]')
  if (field && found && form) {
    let wait: ReturnType<typeof setTimeout> | undefined, last = ''
    const tell = () => { if (say) say.textContent = one('[data-search-status]', found)?.textContent ?? '' }
    const look = () => { clearTimeout(wait); wait = setTimeout(() => { const said = field.value.trim(); if (said === last) return; last = said; void ask(`${form.getAttribute('action')}?soon=1&q=${encodeURIComponent(said)}`).then((made) => { if (made && field.value.trim() === said) { swap(made.content); show(true); tell() } }).catch(() => { last = '' }) }, 140) }
    const links = () => [field as HTMLElement, ...all('[data-hit]', found)], show = (open: boolean) => { const on = open && !!one('[data-hit], [data-search-status], [role=status]', found); found.hidden = !on; field.setAttribute('aria-expanded', String(on)) }
    field.addEventListener('focus', () => show(true)); field.addEventListener('input', () => { show(true); look() }); form.addEventListener('reset', () => setTimeout(() => { look(); field.focus() }))
    form.addEventListener('keydown', walk); found.addEventListener('keydown', walk)
    function walk(event: KeyboardEvent) { if (event.key === 'Escape') { event.preventDefault(); show(false); field!.focus(); show(false); return } const by = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0; if (!by || found!.hidden) return; const to = links(), n = to.indexOf(doc.activeElement as HTMLElement); event.preventDefault(); to[(n + by + to.length) % to.length]?.focus() }
    const out = (event: Event) => { if (!(event.target as Element).closest?.('[data-hd-search]')) show(false) }; doc.addEventListener('pointerdown', out); doc.addEventListener('focusin', out)
  }
  /** A picture that got lost on the way, as when a phone goes from one network to another, is asked for twice more, and again when the phone is back online. */
  const again = (img: HTMLImageElement) => { const { srcset, src } = img; if (srcset) { img.srcset = ''; img.srcset = srcset } else img.src = src }
  const lost = (img: HTMLImageElement) => { const times = Number(img.dataset.lost ?? 0); img.dataset.lost = String(times + 1); if (times < 2) setTimeout(() => again(img), times ? 4000 : 800) }
  // On the page and not on the window: what a picture says when it has come does not reach the window.
  doc.addEventListener('error', ({ target }) => { if (target instanceof HTMLImageElement) lost(target) }, true); doc.addEventListener('load', ({ target }) => { if (target instanceof HTMLImageElement) delete target.dataset.lost }, true)
  addEventListener('online', () => { for (const img of all<HTMLImageElement>('img[data-lost]')) { img.dataset.lost = '1'; again(img) } })
  for (const img of all<HTMLImageElement>('img')) if (img.complete && img.currentSrc && !img.naturalWidth) lost(img)
  /** Rows that slide have arrows on a wide screen, and only while there is more to see. */
  // A thing in a room: its photo is brought when somebody points at the card, or asks for the whole list so. Pointing at one then shows it alone again.
  const ROOMS = 'shop-rooms', inRooms = () => one('[data-rooms]')?.getAttribute('aria-pressed') === 'true'
  let pointed: HTMLElement | null = null
  function second(card: HTMLElement) {
    const at = one('[data-second]', card); if (!at) return
    const on = (!!card.closest('[data-grid]') && inRooms() && !at.dataset.near) !== (card === pointed)
    at.toggleAttribute('data-seen', on); if (!on || one('.sh-second', at)) return
    const img = new Image(), from = at.dataset.second!, main = one<HTMLImageElement>('img', at); img.className = 'sh-second'; img.alt = ''; img.decoding = 'async'; img.loading = card === pointed ? 'eager' : 'lazy'; img.draggable = false
    img.addEventListener('load', () => img.setAttribute('data-come', '')); at.append(img); if (main?.sizes) img.sizes = main.sizes; if (from.includes(' ')) img.srcset = from; else img.src = from
  }
  function point(at: EventTarget | null) { const card = at instanceof Element ? at.closest<HTMLElement>('[data-card]') : null, was = pointed; if (card === was) return; pointed = card; if (was) second(was); if (card) second(card) }
  doc.addEventListener('pointerover', (event) => { if (event.pointerType === 'mouse') point(event.target) }, { passive: true })
  doc.addEventListener('focusin', (event) => { if (event.target instanceof Element && event.target.matches(':focus-visible')) point(event.target) })
  const rooms = one('[data-rooms]'); if (rooms) {
    try { if (localStorage.getItem(ROOMS)) rooms.setAttribute('aria-pressed', 'true') } catch { /* their browser keeps nothing: the list begins as it always does */ }
    rooms.addEventListener('click', () => { const on = !inRooms(); rooms.setAttribute('aria-pressed', String(on)); try { if (on) localStorage.setItem(ROOMS, '1'); else localStorage.removeItem(ROOMS) } catch { /* as above */ } pointed = null; for (const card of all('[data-grid] [data-card]')) second(card) })
  }

  function dress() {
    if (inRooms()) for (const card of all('[data-grid] [data-card]')) second(card)
    for (const each of all('[data-share], [data-save], [data-rooms], [data-game-open], [data-room-grow], [data-room-shrink]')) each.hidden = false
    // What is chosen in a row that slides is in sight, also when the row is new.
    for (const each of all('[data-rail] [aria-current="true"], [data-keeps-place] [aria-current="true"]')) {
      const row = each.closest<HTMLElement>('[data-rail], [data-keeps-place]')!, a = each.getBoundingClientRect(), r = row.getBoundingClientRect()
      if (a.left < r.left || a.right > r.right) row.scrollBy({ left: a.left + a.width / 2 - r.left - r.width / 2, behavior: 'instant' })
      if (a.top < r.top || a.bottom > r.bottom) row.scrollBy({ top: a.top + a.height / 2 - r.top - r.height / 2, behavior: 'instant' })
    }
    for (const holder of all('[data-arrow-row]')) {
      const row = one('[data-rail]', holder), prev = one<HTMLButtonElement>('[data-row-prev]', holder), next = one<HTMLButtonElement>('[data-row-next]', holder); if (!row || !prev || !next || row.dataset.ready) continue
      row.dataset.ready = '1'; const show = () => { prev.hidden = row.scrollLeft < 8; next.hidden = row.scrollLeft + row.clientWidth > row.scrollWidth - 8 }, turn = (by: number) => row.scrollBy({ left: by * row.clientWidth * 0.8, behavior: smooth() })
      prev.addEventListener('click', () => turn(-1)); next.addEventListener('click', () => turn(1)); row.addEventListener('scroll', show, { passive: true }); new ResizeObserver(show).observe(row)
    }
  }
  dress(); step(0)
}
