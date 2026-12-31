// What a finding is, when a word left in English counts, and what the ratchet lets through. No browser here.

export const SIZES = { phone: { width: 390, height: 844, hasTouch: true, isMobile: true }, tablet: { width: 768, height: 1024, hasTouch: true }, desk: { width: 1440, height: 900 } }
export const MODES = ['light', 'dark'], LANGS = ['en', 'vi']
export const viewsOf = ({ sizes = Object.keys(SIZES), modes = MODES, langs = LANGS } = {}) => sizes.flatMap((size) => modes.flatMap((mode) => langs.map((lang) => ({ size, mode, lang, id: `${size}-${mode}-${lang}` }))))

/** The rules, in the order a report names them, with what each means. */
export const RULES = {
  errors: 'page errors', requests: 'failed requests', pictures: 'pictures that did not load', wide: 'wider than the screen', cut: 'words cut off without …', overlap: 'words over words',
  small: 'words under 12 px', contrast: 'contrast too low', targets: 'targets too small', names: 'controls with no name', filled: 'more than one filled button', late: 'work starts too low',
  boxes: 'boxes three deep', gradients: 'gradients', blur: 'blur', emoji: 'emoji', stripes: 'side stripes', sizes: 'more than four text sizes', english: 'English left in Vietnamese',
  shift: 'the page moves after it opens', press: 'a press with no answer in 200 ms',
  pointer: 'looks pressable, is no control', motion: 'movement that cannot be stilled', empty: 'an empty message that is tall', endless: 'more than six screens long', cards: 'a pile of cards', missing: 'the page is not there',
}

const VIETNAMESE = /[ăâđêôơưĂÂĐÊÔƠƯ\u0300\u0301\u0303\u0309\u0323]/
const ENGLISH = new Set(`a about add added after again all allow an and any are as ask at back be before bill bills bin board book business by call calls cancel change chart chat check choose clear close
column copy create date day days delete details do does done draft due each edit empty end every file files filter find first for form from go goal goals group has have help here hide history home hour
hours how in inbox invoice is it item items job jobs last late later left less link list load log make mark me message minute missing money month more move my name new next no none not note
notes now number of off on one only open options or order other our out over overdue own page paid past pay people person phone pick plan preview price print read remove rename reply report request
row rows rule rules save say search see send sent set settings share show sign sort start status stock stop table tables take task tasks team text than thanks that the their them then
there they thing things this time title to today tomorrow too total try type undo up update upload use view views wait waiting was we week what when where which who why will with without work write
year yes yesterday you your`.split(/\s+/))

/**
 * A string is English when it has no Vietnamese mark and every word in it is one an English screen is made of. A name, a title
 * somebody gave their own work and an address hold other words, and are left alone.
 */
export const isEnglish = (text) => {
  if (VIETNAMESE.test(text) || VIETNAMESE.test(text.normalize('NFD')) || /[@/\\]|\.\w{2,}\b/.test(text)) return false
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? []
  return words.some((word) => word.length > 1) && words.every((word) => ENGLISH.has(word))
}

/** Words of the page's furniture that read the same in both languages and are English. */
export function englishLeft(en, vi) {
  const before = new Set(en.map((one) => one.text)), seen = new Set()
  return vi.filter((one) => before.has(one.text) && isEnglish(one.text) && !seen.has(one.text) && seen.add(one.text)).map((one) => ({ place: one.place, size: `"${one.text.slice(0, 50)}"` }))
}

/** One row a page, rule and place: how big it was, in which views, and how many there were at once. */
export function gather(hits) {
  const rows = new Map()
  for (const { page, rule, place, size, view } of hits) {
    const key = `${page}|${rule}|${place}`
    let row = rows.get(key)
    if (!row) rows.set(key, (row = { key, page, rule, place, size, views: [], per: {} }))
    if (!row.views.includes(view)) row.views.push(view)
    row.per[view] = (row.per[view] ?? 0) + 1
  }
  return [...rows.values()].map(({ per, ...row }) => ({ ...row, count: Math.max(...Object.values(per)) }))
}

/** What is new since the ratchet file was written, and what it still allows that is gone. */
export function ratchet(allowed, rows) {
  const fresh = rows.filter((row) => row.count > (allowed[row.key] ?? 0)), now = Object.fromEntries(rows.map((row) => [row.key, row.count]))
  const gone = Object.keys(allowed).filter((key) => (now[key] ?? 0) < allowed[key])
  return { fresh, gone }
}

export const allowedFrom = (rows) => Object.fromEntries(rows.map((row) => [row.key, row.count]).sort(([a], [b]) => a.localeCompare(b)))

export function report(rows, pages, { limit = 6 } = {}) {
  const out = []
  for (const page of pages) {
    const mine = rows.filter((row) => row.page === page)
    out.push(`${mine.length ? 'FAIL' : 'pass'}  ${page}${mine.length ? `  ${mine.length}` : ''}`)
    for (const rule of Object.keys(RULES)) {
      const of = mine.filter((row) => row.rule === rule)
      if (!of.length) continue
      out.push(`      ${RULES[rule]} (${of.length})`)
      for (const row of of.slice(0, limit)) out.push(`        ${row.place}${row.count > 1 ? ` ×${row.count}` : ''}: ${row.size}  [${where(row.views)}]`)
      if (of.length > limit) out.push(`        …and ${of.length - limit} more in findings.json`)
    }
  }
  return out.join('\n')
}

/** The views a finding was seen in, said short. */
export function where(views) {
  const parts = views.map((view) => view.split('-'))
  return [0, 1, 2].map((i) => [...new Set(parts.map((one) => one[i]).filter(Boolean))].join('+')).filter(Boolean).join(' ')
}
