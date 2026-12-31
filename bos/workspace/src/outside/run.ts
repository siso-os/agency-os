// origin: siso build. All the script a page outside has. The page works without it (plain links, plain forms); with it, a press answers at
// once and a form asks one thing at a time. The server sends this one function as text, so it may lean on nothing outside itself.
export interface Got { html: string; title?: string; to?: string; why?: undefined }
/** It was not taken, and why. */ export interface Not { html?: undefined; title?: undefined; to?: undefined; why?: string }
export interface Run {
  /** `form` is what is sent; nothing, and a page is only looked at. */
  ask: (to: string, form?: FormData) => Promise<Got | Not | null>
  /** The page asked for did not come. */ lost?: (to: string) => void
  /** The most one file may be, and how many. */ most: number; many: number
  /** Another address stands there now. */
  went?: (to: string, how: 'new' | 'same') => void
  /** Look again every so many seconds at what others may have changed. */ every?: number }
export function run(root: HTMLElement | ShadowRoot, { ask, went, lost, every, most, many }: Run, start: string) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone, one = <E extends Element = HTMLElement>(where: ParentNode, what: string) => where.querySelector<E>(what), all = <E extends Element = HTMLElement>(where: ParentNode, what: string) => [...where.querySelectorAll<E>(what)]
  let at = start, turn = 0, shut = false
  const say = (en: string, vi: string) => (one(root, '.ws-o')?.lang === 'vi' ? vi : en)
  const heavy = (input: HTMLInputElement) => { const all = [...input.files ?? []], big = all.find((each) => each.size > most); return big ? `${big.name}: ${say(`more than ${most / 1048576} MB`, `lớn hơn ${most / 1048576} MB`)}` : all.length > many ? say(`${many} files at one time`, `Mỗi lần ${many} tệp`) : '' }
  const withZone = (to: string) => (/\/book|\/move|zone=/.test(to) || one(root, '.ws-o-pick') ? (/[?&]zone=/.test(to) ? to : `${to}${to.includes('?') ? '&' : '?'}zone=${encodeURIComponent(zone)}`) : to)
  // One question at a time: those that do not count are stepped over, Enter goes on.
  const oneByOne = (form: HTMLFormElement) => {
    const sets = all<HTMLFieldSetElement>(form, 'fieldset'), said = (id: string) => sets.filter((set) => set.dataset.q === id && !set.disabled).flatMap((set) => all<HTMLInputElement>(set, 'input,textarea').filter((each) => (each.type !== 'radio' && each.type !== 'checkbox') || each.checked).map((each) => each.value))
    const weigh = () => { for (const set of sets) { const off = !!set.dataset.if && !said(set.dataset.if).includes(set.dataset.is!); set.disabled = off; set.hidden = off || (form.dataset.one !== undefined && set !== sets[here]) } }
    const wrong = sets.findIndex((set) => set.dataset.wrong !== undefined), good = (set: HTMLFieldSetElement | undefined) => { const bad = set && all<HTMLInputElement>(set, 'input,textarea').find((each) => !each.checkValidity()); if (set) { set.toggleAttribute('data-wrong', !!bad); one(set, ':scope > small')!.textContent = bad ? bad.validationMessage : '' } bad?.focus(); return !bad }
    let here = Math.max(0, wrong)
    const open = () => sets.filter((set) => !set.disabled), show = (focus = true) => {
      weigh()
      const some = open(), n = some.indexOf(sets[here]!), last = n === some.length - 1, only = form.dataset.one !== undefined
      for (const each of all(form, '[data-turn]')) each.hidden = !only || (each.dataset.turn === '1' ? last : n === 0)
      one(form, '[type=submit]')!.hidden = only && !last; one(form, '.ws-o-far')!.hidden = !only; one(form, '.ws-o-far i')!.style.inlineSize = `${((n + 1) / some.length) * 100}%`
      if (only && focus) one<HTMLInputElement>(sets[here]!, 'input,textarea')?.focus({ preventScroll: true })
    }
    const step = (by: number) => { if (by > 0 && !good(sets[here])) return; weigh(); const some = open(), next = some[some.indexOf(sets[here]!) + by]; if (next) { here = sets.indexOf(next); show() } }
    form.addEventListener('click', (event) => { const to = (event.target as Element).closest<HTMLElement>('[data-turn]'); if (to) step(Number(to.dataset.turn)) })
    form.addEventListener('change', (event) => { const input = event.target as HTMLInputElement; if (input.type === 'file' && !heavy(input)) one(input.parentElement!, 'span')!.textContent = [...input.files!].map((each) => each.name).join(', ') || one(input.parentElement!, 'span')!.textContent; show(false) })
    form.addEventListener('keydown', (event) => { const input = event.target as HTMLInputElement; if (event.key !== 'Enter' || event.isComposing || input.tagName === 'TEXTAREA' || input.tagName === 'BUTTON' || form.dataset.one === undefined) return; const some = open(); if (some.at(-1) !== sets[here]) { event.preventDefault(); step(1) } })
    form.addEventListener('submit', (event) => { const bad = open().find((set) => !good(set)); if (bad) { event.preventDefault(); event.stopImmediatePropagation(); here = sets.indexOf(bad); show() } })
    show(wrong > 0)
  }
  const dress = () => { const form = one<HTMLFormElement>(root, '.ws-o-asks'); if (form) oneByOne(form); const talk = one(root, '.ws-o-turns'); if (talk) talk.scrollTop = talk.scrollHeight; const pad = one(root, '[data-pad]'); if (pad) byHand(pad); const seen = one(root, '[data-seen]'); if (seen) looked(seen.dataset.seen!) }
  /** It says that somebody has the page before them: once, and only when it can be seen. */
  let told = ''
  const looked = (to: string) => { if (told === to) return; const now = () => { if (document.hidden || shut || told === to) return; told = to; document.removeEventListener('visibilitychange', now); void ask(to, new FormData()).catch(() => null) }; document.addEventListener('visibilitychange', now); setTimeout(now, 1200) }
  /** A name written with a finger: each stroke is a line in whole steps, on a paper 300 wide and 100 high. */
  const byHand = (pad: HTMLElement) => {
    const paper = one<SVGSVGElement>(pad, 'svg')!, line = one<SVGPathElement>(pad, '.ws-o-pad-ink')!, kept = one<HTMLInputElement>(pad, '[name=drawn]')!, wipe = one(pad, '[data-wipe]')!; let drawn = '', stroke = '', last = '', on = -1
    const keep = (words: string) => { drawn = words; line.setAttribute('d', drawn); kept.value = drawn; wipe.hidden = !drawn }
    const spot = (event: PointerEvent) => { const box = paper.getBoundingClientRect(); const on = (part: number, most: number) => Math.max(0, Math.min(most, Math.round(part * most))); return `${on((event.clientX - box.left) / box.width, 300)} ${on((event.clientY - box.top) / box.height, 100)}` }
    const point = (event: PointerEvent) => { const next = spot(event); if (next === last || drawn.length + stroke.length > 19000) return; last = next; stroke += `L${next}`; line.setAttribute('d', drawn + stroke) }
    paper.addEventListener('pointerdown', (event) => { if (on >= 0) return; event.preventDefault(); on = event.pointerId; paper.setPointerCapture(on); last = spot(event); stroke = `M${last}` })
    paper.addEventListener('pointermove', (event) => { if (event.pointerId === on) for (const each of event.getCoalescedEvents?.() ?? [event]) point(each) })
    const end = (event: PointerEvent) => { if (event.pointerId !== on) return; on = -1; if (stroke.includes('L')) keep(drawn + stroke); stroke = '' }
    paper.addEventListener('pointerup', end); paper.addEventListener('pointercancel', end); wipe.addEventListener('click', () => keep(''))
    pad.hidden = false
  }
  /** A part without the keys its forms were given: those are new every time, and are no news. */
  const bare = (html: string) => html.replace(/name="once" value="[^"]*"/g, '')
  /** It moves in once. */
  let still: ReturnType<typeof setTimeout> | undefined
  const enter = (how: 'page' | 'part') => { const box = one(root, '.ws-o'); clearTimeout(still); box?.setAttribute('data-in', how); still = setTimeout(() => box?.removeAttribute('data-in'), 1400) }
  const show = (got: Got, to: string, how: 'new' | 'same' | 'back') => {
    const box = one(root, '.ws-o')!, next = document.createElement('template'), was = at.split('?')[0], stood = !!one(root, '[data-done]')
    next.innerHTML = got.html
    // What was already typed on the way to an hour stays; only a new page begins at its top.
    box.replaceWith(next.content); at = got.to ?? to
    enter(at.split('?')[0] === was ? 'part' : 'page')
    if (got.title) root.dispatchEvent(new CustomEvent('titled', { detail: got.title }))
    if (how !== 'back') went?.(at, how)
    dress()
    const bad = one(root, '[data-wrong] input,[data-wrong] textarea')
    // What was just done is said at the top: that is where they are to look next.
    const done = stood ? null : one(root, '[data-done]')
    if (bad) bad.focus(); else if (done || at.split('?')[0] !== was) { const box = one(root, '.ws-o')!; box.scrollIntoView({ block: 'start' }); done?.focus({ preventScroll: true }) }
  }
  const visit = async (to: string, how: 'new' | 'same' | 'back' = 'new', form?: FormData) => {
    const mine = ++turn, box = one(root, '.ws-o'), wait = setTimeout(() => box?.setAttribute('data-busy', ''), 180), got = await ask(withZone(to), form).catch(() => null)
    clearTimeout(wait); box?.removeAttribute('data-busy')
    if (got?.html && mine === turn && !shut) show(got, to, how); else if (!got?.html && !form) lost?.(to)
    return got?.html ? '' : got?.why || say('That did not go. Try again.', 'Chưa gửi được. Hãy thử lại.')
  }
  /** Said beside what was written, which stays. */
  const tell = (form: HTMLFormElement, why: string) => { let line = one(form, '.ws-o-lost'); if (!line) { if (!why) return; line = document.createElement('p'); line.className = 'ws-o-lost'; line.setAttribute('role', 'alert'); form.append(line) } line.textContent = why }
  const press = (event: Event) => {
    const click = event as MouseEvent, link = (click.target as Element).closest?.<HTMLElement>('[data-go]')
    if (!link || click.defaultPrevented || click.metaKey || click.ctrlKey || click.shiftKey || click.button) return
    event.preventDefault(); void visit(link.dataset.go!)
  }
  const send = (event: Event) => {
    const form = event.target as HTMLFormElement
    if (!form.dataset.to || event.defaultPrevented) return
    event.preventDefault()
    const given = new FormData(form, (event as SubmitEvent).submitter), button = one<HTMLButtonElement>(form, '[type=submit]')
    given.set('zone', zone); if (button?.disabled) return
    if (button) button.disabled = true
    // Nobody answered: what was written stays where it is, to be sent again.
    void visit(form.dataset.to, 'new', given).then((why) => { if (why) { if (button) button.disabled = false; tell(form, why) } })
  }
  const pick = (event: Event) => {
    const input = event.target as HTMLInputElement
    if (input.type !== 'file' || !input.files?.length || !input.form) return
    const why = heavy(input); tell(input.form, why); if (why) input.value = ''; else if (input.closest('.ws-o-write') || input.dataset.atOnce !== undefined) input.form.requestSubmit()
  }
  const keyed = (event: Event) => { const key = event as KeyboardEvent, text = key.target as HTMLTextAreaElement; if (key.key === 'Enter' && !key.shiftKey && !key.isComposing && text.closest?.('.ws-o-write')) { key.preventDefault(); if (text.value.trim()) text.form!.requestSubmit() } }
  root.addEventListener('click', press); root.addEventListener('submit', send); root.addEventListener('change', pick); root.addEventListener('keydown', keyed)
  /** Only what others change is drawn again, so nothing that is open or half written is lost. */
  const again = async () => {
    const live = all(root, '[data-live]'), typing = root instanceof ShadowRoot ? root.activeElement : document.activeElement
    if (!live.length || shut || live.some((each) => each.contains(typing) && typing !== null && /INPUT|TEXTAREA/.test(typing.tagName))) return
    const mine = turn, got = await ask(at).catch(() => null)
    if (!got?.html || mine !== turn || shut) return
    const next = document.createElement('template'); next.innerHTML = got.html
    for (const old of live) { const fresh = one(next.content, `[data-live="${old.dataset.live}"]`), open = new Set(all<HTMLDetailsElement>(old, 'details[open]').map((each) => each.id)); if (fresh && bare(fresh.innerHTML) !== bare(old.innerHTML)) { for (const each of all<HTMLDetailsElement>(fresh, 'details')) if (each.id && open.has(each.id)) each.open = true; old.innerHTML = fresh.innerHTML; if (old.dataset.live === 'turns') old.scrollTop = old.scrollHeight } }
  }
  const clock = every ? setInterval(() => { if (!document.hidden) void again() }, every * 1000) : undefined
  dress(); enter('page')
  // The hours were drawn on the clock of the house: whoever stands on another gets them on their own.
  if (one(root, '.ws-o-pick') && one(root, '.ws-o')!.dataset.zone !== zone && !/zone=/.test(at)) void visit(at, 'same')
  return { visit, again, at: () => at, stop: () => { shut = true; clearInterval(clock); clearTimeout(still); root.removeEventListener('click', press); root.removeEventListener('submit', send); root.removeEventListener('change', pick); root.removeEventListener('keydown', keyed) } }
}
