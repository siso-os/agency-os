// The try-it page at work in a browser, with no server behind it. An address is worked out right here. Their own front page is only asked for when somebody
// presses the button, because most sites refuse another page and a browser writes every refusal down.
import { DemoSandboxError, MAX_HTML_SCAN_BYTES, ensureWcagAaContrast, validatePublicUrl } from './index.ts'
import { BadInput, NAMES, PRESETS, offerFor } from './offer.ts'
import { card, fields, h, shown, type Made } from './page.ts'

const DARK_SURFACE = '#171717', NIGHT_RATIO = 5, PATIENCE_MS = 5_000

/** Their front page, or nothing: refused, slow, not a page, or sent somewhere that is not public. */
export async function readPage(address: string, get: typeof fetch = fetch): Promise<string | null> {
  const at = validatePublicUrl(address)
  if (!at.ok || at.scheme !== 'https') return null
  try {
    const answer = await get(at.normalizedUrl, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(PATIENCE_MS) })
    if (!answer.ok || !/html/i.test(answer.headers.get('content-type') ?? '') || (answer.url && !validatePublicUrl(answer.url).ok)) return null
    return (await answer.text()).slice(0, MAX_HTML_SCAN_BYTES) || null
  } catch { return null }
}

/** `note` is what somebody should know before they open that workspace. */
export function start({ workspace, note = null }: { workspace: string | null; note?: string | null }): void {
  const one = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
  const form = one<HTMLFormElement>('ask'), said = one('said'), place = one('shown'), more = one('more'), box = one('figures')
  const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement
  let made: Made | null = null

  const tell = (words: string, wrong = false) => { said.textContent = words; said.className = wrong ? 'wrong' : 'note' }
  const wear = () => {
    if (!made) return
    const { contrast } = made.brand
    // From the colour as it is, not as the day made it: a yellow stays yellow at night. A little over the rule, so that dark words on it keep to the rule too.
    const night = ensureWcagAaContrast(contrast.originalHex, DARK_SURFACE, NIGHT_RATIO)
    for (const [name, value] of Object.entries({ '--brand': contrast.adjustedHex, '--on-brand': contrast.onPrimaryInkHex, '--brand-night': night.adjustedHex, '--on-brand-night': night.onPrimaryInkHex })) document.documentElement.style.setProperty(name, value)
  }

  /** Works out what is asked for and shows it. What was asked stands behind the #, which no browser sends to a server. */
  function show(query: URLSearchParams, html?: string): boolean {
    const url = query.get('url') ?? ''
    try {
      const got = offerFor(url, query, { workspace, ...(html ? { html } : {}) })
      if (!got.ok) { made = null; place.replaceChildren(); more.hidden = true; tell(got.url.reason, true); return false }
      made = got
    } catch (error) {
      if (!(error instanceof BadInput) && !(error instanceof DemoSandboxError)) throw error
      tell(error.message, true)
      return false
    }
    const { brand, money } = made
    field('url').value = url
    field('currency').value = brand.currency
    field('lang').value = brand.locale
    field('look').value = brand.contrast.originalHex.toLowerCase()
    box.innerHTML = fields(money)
    more.hidden = false
    wear()
    place.innerHTML = `${shown(made)}<section class="pass"><h2>Pass it on</h2>${card(made)}<div class="row"><button type="button" data-do="copy">Copy the link</button><button type="button" class="quiet" data-do="save">Save the picture</button>${html ? '' : '<button type="button" class="quiet" data-do="read">Read their own page too</button>'}</div>${workspace && note ? `<p class="note">${h(note)}</p>` : ''}</section>`
    history.replaceState(null, '', `#${query}`)
    tell(html ? 'Read from their own page.' : query.has('look') ? 'Read from the address.' : 'Read from the address. The colour is a guess by trade: pick theirs above.')
    return true
  }

  /** Only what somebody picked goes along; the rest is read again, so a link stays short. */
  function asked(): URLSearchParams {
    const now = new URLSearchParams(location.hash.slice(1)), next = new URLSearchParams({ url: field('url').value.trim() })
    if (now.get('url') !== next.get('url')) return next
    for (const name of ['currency', 'lang', 'look']) if (now.has(name)) next.set(name, now.get(name)!)
    for (const name of NAMES) next.set(name, field(name).value.trim())
    return next
  }

  form.addEventListener('submit', (event) => { event.preventDefault(); if (show(asked())) place.focus({ preventScroll: true }) })
  form.addEventListener('change', ({ target }) => {
    const { name, value } = target as HTMLInputElement
    if (!made || !['currency', 'lang', 'look'].includes(name)) return
    const next = asked()
    next.set(name, value)
    // Figures typed in one currency say nothing in another: the examples come back.
    if (name === 'currency') for (const figure of NAMES) next.delete(figure)
    show(next)
  })
  document.addEventListener('click', async ({ target }) => {
    const pressed = (target as Element).closest('button')
    const preset = PRESETS.find((each) => each.id === pressed?.dataset.preset)
    if (preset) { show(new URLSearchParams({ url: preset.url, currency: preset.currency, lang: preset.lang, look: preset.look })); return }
    if (!made || !pressed?.dataset.do) return
    if (pressed.dataset.do === 'copy') {
      try { await navigator.clipboard.writeText(location.href); tell('The link is copied.') } catch { tell(`Copy it from here: ${location.href}`) }
    } else if (pressed.dataset.do === 'save') {
      const link = document.createElement('a'), file = URL.createObjectURL(new Blob([card(made)], { type: 'image/svg+xml' }))
      link.href = file
      link.download = `${made.brand.hostname}.svg`
      link.click()
      setTimeout(() => URL.revokeObjectURL(file), 1_000)
    } else {
      const query = new URLSearchParams(location.hash.slice(1)), before = location.hash
      pressed.disabled = true
      tell('Asking their site…')
      const html = await readPage(made.brand.sourceUrl)
      // Somebody may have gone on to another address meanwhile.
      if (location.hash !== before) return
      if (html) { query.delete('look'); show(query, html) } else { pressed.disabled = false; tell('Their site does not let another page read it, so the address alone is used.') }
    }
  })
  const open = () => { const query = new URLSearchParams(location.hash.slice(1)); if (query.has('url')) { field('url').value = query.get('url')!; show(query) } }
  addEventListener('hashchange', open)
  open()
}
