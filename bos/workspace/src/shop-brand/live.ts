// origin: a brand's shop we built. What the page of a brand does in a browser when the server drew it. It goes to the page as text behind the shop's own
// script (`../live.ts`), which answers forms in place, so it names nothing outside itself. In the workspace React does the same (`move.ts`).
export function brandLive(): void {
  const doc = document, page = doc.querySelector<HTMLElement>('.br'); if (!page) return
  const all = <T extends HTMLElement>(what: string, from: ParentNode = doc) => [...from.querySelectorAll<T>(what)], one = <T extends HTMLElement>(what: string, from: ParentNode = doc) => from.querySelector<T>(what)
  const smooth = (): ScrollBehavior => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth')

  // The question at the door holds the keyboard, and Escape does not open it.
  const gate = one<HTMLDialogElement>('.br-gate')
  if (gate) { const shut = () => { gate.removeAttribute('open'); gate.showModal() }; gate.addEventListener('cancel', (event) => event.preventDefault()); gate.addEventListener('close', shut); shut() }

  // The pictures of a thing: one at a time on a wide page, a line that is swiped on a phone.
  const line = one('.br-slides'), slides = line ? all('figure', line) : [], thumbs = all('.br-thumbs button'), room = one('.br-item'), zoom = one<HTMLDialogElement>('.br-zoom')
  const lined = () => !!line && line.scrollWidth > line.clientWidth + 4
  let at = 0
  function mark(n: number) {
    at = n; slides.forEach((slide, k) => slide.toggleAttribute('data-on', k === n)); thumbs.forEach((thumb, k) => (k === n ? thumb.setAttribute('aria-current', 'true') : thumb.removeAttribute('aria-current')))
    const ground = slides[n]?.style.getPropertyValue('--br-ground') ?? ''
    if (room) { if (ground) room.style.setProperty('--br-ground', ground); else room.style.removeProperty('--br-ground'); room.toggleAttribute('data-light', room.dataset.way === 'room' && !!ground) }
  }
  const show = (n: number) => { if (!slides.length) return; const next = (n + slides.length) % slides.length; if (lined()) line!.scrollTo({ left: next * line!.clientWidth, behavior: smooth() }); mark(next) }
  let still: ReturnType<typeof setTimeout>
  line?.addEventListener('scroll', () => { clearTimeout(still); still = setTimeout(() => { if (lined()) mark(Math.min(slides.length - 1, Math.round(line.scrollLeft / line.clientWidth))) }, 60) }, { passive: true })
  line?.addEventListener('keydown', (event) => { const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0; if (by) { event.preventDefault(); show(at + by) } })

  // What is chosen says its price, its picture and whether it is there.
  interface Pick { is: string[]; name: string; cost: string; was: string; at: number; gone: boolean }
  const buy = one<HTMLFormElement>('.br-buy'), bar = one('.br-bar'), picks = JSON.parse(buy?.dataset.picks ?? '[]') as Pick[]
  function chose(from?: HTMLInputElement) {
    if (!buy || !picks.length) return
    const took = all('fieldset', buy).map((row) => one<HTMLInputElement>('input:checked', row)?.value), whole = picks.find((each) => each.is.every((part, n) => part === took[n])), picture = whole ?? picks.find((each) => !!from && each.is.includes(from.value) && each.at >= 0)
    all('fieldset', buy).forEach((row, n) => { for (const input of all<HTMLInputElement>('input', row)) input.toggleAttribute('data-gone', !picks.some((each) => !each.gone && each.is[n] === input.value && each.is.every((part, k) => k === n || !took[k] || part === took[k]))) })
    if (picture && picture.at >= 0) show(picture.at)
    const button = one<HTMLButtonElement>('button[type=submit]', buy), word = button && one('span', button); if (!button || !word) return
    word.dataset.word ??= word.textContent ?? ''; button.disabled = !!whole?.gone; word.textContent = whole?.gone ? button.dataset.gone ?? '' : word.dataset.word
    const enter = bar && one<HTMLButtonElement>('button', bar); if (enter) { enter.dataset.word ??= enter.textContent ?? ''; enter.disabled = !!whole?.gone; enter.textContent = whole ? word.textContent : enter.dataset.word }
    if (!whole) return
    for (const price of all('.br-price', buy).concat(bar ? all('.br-price', bar) : [])) { price.textContent = whole.cost; if (whole.was && buy.contains(price)) { const was = doc.createElement('s'); was.textContent = whole.was; price.append(was) } }
    const name = bar && one('p span', bar); if (name) name.textContent = whole.name
  }
  buy?.addEventListener('change', (event) => chose(event.target as HTMLInputElement)); chose()
  if (buy && bar) new IntersectionObserver(([seen]) => { const gone = !seen!.isIntersecting && seen!.boundingClientRect.top < 0; bar.toggleAttribute('data-on', gone); bar.inert = !gone }).observe(buy)

  // A picture that is held still while the page goes by, and moves in on one point after another.
  for (const box of all('.br-closer')) {
    const view = one('.br-closer-view', box)!, pan = one('.br-closer-pan', box)!, dots = all('.br-dot', box), words = all('li', box), many = dots.length, step = () => (box.offsetHeight - innerHeight) / (many + .6)
    let near = -1, frame = 0
    const hold = (v: number, size: number, wide: number, from: number, z: number) => Math.min(-from, Math.max(wide - from - size * z, v))
    const set = (n: number) => {
      if (n === near) return
      near = n; box.toggleAttribute('data-near', n >= 0); dots.forEach((dot, k) => dot.setAttribute('aria-pressed', String(k === n))); words.forEach((word, k) => word.toggleAttribute('data-on', k === n))
      const dot = dots[n]; if (!dot) { pan.style.transform = 'none'; return }
      const z = view.clientWidth < 700 ? 2.3 : 2, x = parseFloat(dot.style.insetInlineStart) / 100, y = parseFloat(dot.style.insetBlockStart) / 100
      pan.style.transform = `translate(${hold(view.clientWidth / 2 - pan.offsetLeft - x * pan.offsetWidth * z, pan.offsetWidth, view.clientWidth, pan.offsetLeft, z)}px, ${hold(view.clientHeight / 2 - pan.offsetTop - y * pan.offsetHeight * z, pan.offsetHeight, view.clientHeight, pan.offsetTop, z)}px) scale(${z})`
    }
    const see = () => { frame = 0; const by = step(), gone = -box.getBoundingClientRect().top; set(by <= 0 || gone < by * .6 ? -1 : Math.min(many - 1, Math.floor((gone - by * .6) / by))) }
    const hear = () => { frame ||= requestAnimationFrame(see) }
    addEventListener('scroll', hear, { passive: true }); addEventListener('resize', hear); see()
    const go = (n: number) => { const by = step(); if (by <= 0) set(n); else scrollBy({ top: box.getBoundingClientRect().top + by * (n + 1.1), behavior: smooth() }) }
    dots.forEach((dot, n) => dot.addEventListener('click', () => go(n))); words.forEach((word, n) => one('button', word)?.addEventListener('click', () => go(n)))
  }

  doc.addEventListener('click', (event) => {
    const on = event.target as Element, thumb = on.closest<HTMLElement>('.br-thumbs button'), menu = one<HTMLDetailsElement>('.br-burger')
    if (thumb) { show(thumbs.indexOf(thumb)); return }
    if (line && on.closest('.br-slides button')) { zoom?.showModal(); all('figure', zoom!)[at]?.scrollIntoView({ behavior: 'instant', inline: 'start' }); return }
    if (zoom?.open && on.closest('.br-zoom > button')) { zoom.close(); return }
    if (buy && on.closest('.br-bar button')) { if (!buy.checkValidity()) buy.scrollIntoView({ block: 'center', behavior: smooth() }); buy.requestSubmit(); return }
    if (menu?.open && (on.closest('.br-burger a') || !menu.contains(on))) menu.open = false
  })
  doc.addEventListener('keydown', (event) => { const menu = one<HTMLDetailsElement>('.br-burger'); if (event.key === 'Escape' && menu?.open) { menu.open = false; one('summary', menu)?.focus() } })
  // What takes the place of a question takes the keyboard with it.
  doc.addEventListener('submit', (event) => {
    const part = (event.target as Element).closest<HTMLElement>('.br-quiz [data-part]'); if (!part) return
    const eye = new MutationObserver(() => { if (part.isConnected) return; eye.disconnect(); one(`[data-part="${CSS.escape(part.dataset.part!)}"]`)?.focus({ preventScroll: true }) })
    eye.observe(page, { childList: true, subtree: true }); setTimeout(() => eye.disconnect(), 10_000)
  })
}
