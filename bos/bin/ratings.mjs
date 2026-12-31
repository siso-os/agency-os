// A review is about a particular implementation. Never turn a source count into a score.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { BANK, PART_ENTRIES } from '../src/catalogue.ts'

const kit = resolve(import.meta.dirname, '../..')
const read = file => readFileSync(join(kit, file), 'utf8')
const reviews = 'bos/docs/ratings.json'
const workspace = 'bos/workspace/src/'
const axes = ['job', 'speed', 'hands', 'states', 'feel', 'look']
const text = s => typeof s === 'string' && !!s.trim() && !/^(?:n\/?a|none|todo|tbd|unknown|[-.]+)$/i.test(s.trim())
const link = url => typeof url === 'string' && URL.canParse(url) && /^https?:\/\//.test(url) && !new URL(url).username && !new URL(url).password
const cited = source => text(source?.name) && link(source.url)
export function judge(review, revision) {
  if (!cited(review?.best?.[0]) || !/^[a-f0-9]{64}$/.test(review.revision)) return null
  if (!text(review.gap?.what) || !text(review.gap.from) || !link(review.gap.url)) return null
  const lines = []
  for (const axis of axes) {
    const score = review.scores?.[axis], proof = review.proof?.[axis]
    const sentence = proof?.text, url = proof?.url
    if (!Number.isFinite(score) || score < 0 || score > 10 || !text(sentence) || !link(url) || lines.some(line => line.sentence.trim() === sentence.trim())) return null
    lines.push({ axis, score, sentence, url })
  }
  const total = lines.reduce((sum, line) => sum + line.score, 0)
  return { score: Math.round(total * 10 / axes.length) / 10, stale: revision !== review.revision, lines, best: review.best[0], gap: review.gap }
}
export function priority({ pages, rating }) {
  return rating && !rating.stale ? Math.round((10 - rating.score) * 10) * pages.length / 10 : -1
}
export function revisionOf(files) {
  const hash = createHash('sha256')
  for (const file of files.toSorted()) hash.update(file).update('\0').update(read(file)).update('\0')
  return hash.digest('hex')
}

// The workspace examples aren't component exports. Give each its actual sources, including
// styles. A slash at the end means every production source in the folder.
const examples = {
  greeting: 'home/hello.tsx home/hello.css base/sky/', 'time-card': 'punch/',
  'office-walk': 'desk/office.tsx desk/room.css', 'folded-note': 'talk/note.ts talk/note.tsx talk/note.css talk/write.tsx',
  'high-five': 'live/five.tsx live/here.tsx live/live.css', 'chat-stickers': 'stickers/',
  'my-desk': 'desk/', 'paper-boats': 'boats/', 'wins-wall': 'wins/thanks.tsx wins/wall.ts wins/wins.css wins/give.tsx',
  'friday-cards': 'deck/', search: 'find.tsx find-actions.tsx find-link.ts mine/find.ts people/find.ts finds.tsx find-draw.tsx find-been.ts find-open.ts find-order.ts find.css use-finds.ts base/alike.ts /ui/src/command/',
  numbers: 'home/first.tsx home/first.css home/cards.tsx home/card.tsx home/card.css',
  'needs-you': 'home/asks.tsx home/heap.tsx home/heaps.ts home/row.tsx home/first.css',
  menus: '/bos/src/parts/more.tsx /bos/src/parts/more.css', buttons: '/ui/src/button/',
  customize: 'home-board/ dress/', objects: '/bos/src/scenery/clay.tsx /bos/src/scenery/clay.css /bos/src/scenery/clay-files.ts',
  profile: 'people/page/', trophies: 'wins/cabinet.tsx wins/cabinet.css wins/trophies.ts wins/yours.tsx',
  ask: 'ask/ home/helper.tsx', wins: '/bos/src/awards/',
  'order-balances': 'orders/bills.tsx orders/list.tsx orders/desk.css',
  'product-stock': 'goods/goods.tsx goods/goods.css goods/table.tsx',
  'overdue-bills': 'money/money.tsx money/list.tsx money/money.css',
  material: 'orders/orders.tsx orders/desk.css orders/desk-words.ts', 'customer-actions': 'customers/customers.tsx customers/list.tsx',
  motion: 'base/opened.tsx base/opened.css base/use-opened.ts orders/one.tsx',
  touch: '/ui/src/touch/', bell: 'bell/', logo: 'dress/mark.tsx dress/colours.ts /bos/src/frame/read-logo.ts',
  'tab-change': 'base/arrival.ts base/turn.ts base/outline.ts base/sky/tab.ts shell/side.tsx',
  'two-faults': 'base/phones.ts base/turn.ts base/arrival.ts base/opened.tsx',
}
// Preview releases opt in to these examples by tag. Keep earlier checkouts readable.
for (const [id, paths] of Object.entries({
  'home-time': 'boats/home-time.tsx boats/dusk.tsx boats/dusk.css',
  'tea-round': 'desk/tea-tray.tsx desk/use-tea.ts desk/tea.css talk/write.tsx',
  'kitchen-board': 'kitchen/ desk/kitchen.tsx desk/kitchen.css',
  'calendar-day': 'calendar/phone-day.tsx calendar/phone-day.css calendar/day-grid.ts calendar/event-line.ts calendar/hands.ts calendar/use-dated.ts',
  'project-update': 'tables/project-update.tsx tables/project-update.css tables/use-project-update.ts',
  'private-note': 'note/',
})) {
  if (existsSync(join(kit, workspace, paths.split(' ')[0]))) examples[id] = paths
}
const sources = path => readdirSync(join(kit, path), { recursive: true })
  .filter(name => /\.(tsx?|css)$/.test(name) && !/\.(?:test|spec|d)\./.test(name)).sort().map(name => join(path, name))
function expand(paths) {
  return [...new Set(paths.flatMap(file => {
    if (!existsSync(join(kit, file)) && file === 'bos/src/parts/switch.css') return []
    return statSync(join(kit, file)).isDirectory() ? sources(file) : [file]
  }))]
}
// A workflow review belongs to the running page, never to every component mentioned by its author.
export const pagesReviewed = {
  'page-talk': { name: 'Chat', route: 'talk', files: 'talk/' },
  'page-day': { name: 'My day', route: 'day', files: 'mine/' },
  'page-tables': { name: 'Tables', route: 'tables', files: 'tables/' },
  'page-calendar': { name: 'Calendar', route: 'calendar', files: 'calendar/' },
  'page-inbox': { name: 'Inbox and alerts', route: 'inbox', files: 'inbox/ bell/ home/asks.tsx' },
  'page-docs': { name: 'Docs', route: 'docs', files: 'docs/' },
  projects: { name: 'Projects', route: 'tables/projects', files: 'tables/views.tsx tables/tables.tsx tables/tables.css retainer/room.ts targets/' },
}
export function subjects(bank) {
  const index = new Map(bank.parts.map(p => [p.id, p]))
  const all = [...BANK, ...PART_ENTRIES].map(p => index.get(p.id))
  // Base controls have their own cards. Include their styles and helpers in the revision.
  for (const id of ['field', 'data-table',
    'input', 'base-switch', 'segmented-control', 'select', 'state-notice', 'toolbar', 'textarea', 'drawer',
    'date', 'tabs', 'search-select', 'status-badge', 'confirm', 'dialog', 'menu',
  ]) {
    const part = index.get(id)
    const files = [dirname(part.files[0])]
    if (id === 'segmented-control') files.push('ui/src/arc/segmented-control')
    all.push({ ...part, files })
  }
  for (const [id, paths] of Object.entries(examples)) {
    const alias = { menus: 'more-menu', buttons: 'button', objects: 'clay-spot', touch: 'touch' }[id]
    all.push({ id, files: paths.split(' ').map(p => p.startsWith('/') ? p.slice(1) : workspace + p),
      used_on: index.get(alias)?.used_on ?? [], name: index.get(alias)?.name ?? '' })
  }
  for (const [id, { files }] of Object.entries(pagesReviewed)) {
    all.push({ id, name: '', used_on: [], files: files.split(' ').map(f => workspace + f) })
  }
  return all.map(p => ({ ...p, files: expand(p.id === 'switch' ? [...p.files, 'ui/src/switch'] : p.files) }))
}

function testsBySource() {
  const tests = new Map()
  function add(key, file) {
    if (!tests.has(key)) tests.set(key, new Set())
    tests.get(key).add(file)
  }
  for (const dir of ['bos/test', 'bos/workspace/src', 'bos/src', 'ui/src', 'ui/test']) {
    if (!existsSync(join(kit, dir))) continue
    for (const name of readdirSync(join(kit, dir), { recursive: true }).filter(n => /\.(?:test|spec)\.[mt]sx?$/.test(n))) {
      const file = join(dir, name), code = read(file)
      for (const [, names, path] of code.matchAll(/^import\s+(?:type\s+)?([^'";]+?)\s+from\s+['"]([^'"]+)['"]/gm)) {
        if (path.startsWith('.')) add(join(dirname(file), path), file)
        if (['@siso-blocks/bos', '@siso-blocks/ui', '../src/index.ts'].some(one => path.startsWith(one))) {
          for (const part of names.match(/\b[A-Z]\w+/g) ?? []) add(part, file)
        }
      }
    }
  }
  return tests
}

function demoStates() {
  const states = new Map(), registry = read('bos/src/bank.ts')
  const shared = read('bos/src/game/demos.tsx').split('export const around')[1]?.split('\n})')[0] ?? ''
  for (const folder of readdirSync(join(kit, 'bos/src'))) {
    const file = 'bos/src/' + folder + '/demos.tsx'
    if (!existsSync(join(kit, file)) || !registry.includes('./' + folder + '/demos.tsx')) continue
    for (const block of read(file).split(/\bdefineDemo(?:<[^()]*>)?\s*\(/).slice(1)) {
      const id = /\bid:\s*['"]([\w-]+)['"]/.exec(block)?.[1]
      if (!id || !block.includes('cases:')) continue
      const cases = /\baround[<(]/.test(block) ? shared : block.split('cases:')[1]
      states.set(id, ['empty', 'loading', 'error', 'longText'].filter(state => new RegExp('\\b' + state + '\\s*:').test(cases)))
    }
  }
  return states
}
const count = (source, pattern) => [...source.matchAll(pattern)].length
export function signals(source) {
  const code = source.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '')
  return {
    bilingual: count(code, /\b(?:words|w|useBosT|bosT|usePartT)\s*\(|\buseLocale\(\)\s*===?\s*['"]vi['"]/g),
    keyboard: count(code, /\bonKey(?:Down|Up|Press)\s*=|\baddEventListener\(['"]key(?:down|up)['"]/g),
    names: count(code, /\b(?:aria-label(?:ledby)?|htmlFor)\s*=|<label\b/g),
    colours: count(code, /#[a-f\d]{3,4}\b|#[a-f\d]{6}(?:[a-f\d]{2})?\b|\b(?:rgba?|hsla?|oklch)\(/gi),
    sizes: count(code, /\b\d+(?:\.\d+)?(?:px|r?em)\b/g),
  }
}
export function audit(bank, book = JSON.parse(read(reviews))) {
  const tests = testsBySource(), demos = demoStates()
  const gallery = read('showroom/rated/parts.tsx')
  const variants = []
  if (gallery.includes('wearMode(mode)')) variants.push('dark')
  if (gallery.includes("matchMedia('(max-width:720px)')")) variants.push('phone')
  const pages = bank.pages.map(p => ({ id: p.place, files: sources(p.folder) }))
  const imports = new Map()
  for (const page of pages) for (const file of page.files) {
    for (const [, path] of read(file).matchAll(/(?:from\s+|import\s*\(\s*)['"](\.[^'"]+)['"]/g)) {
      const target = join(dirname(file), path)
      if (!imports.has(target)) imports.set(target, new Set())
      imports.get(target).add(page.id)
    }
  }
  return Object.fromEntries(subjects(bank).map(({ id, name, files, used_on }) => {
    const used = new Set(used_on)
    const own = new Set()
    for (const key of [...files, ...name.split(', ').filter(Boolean)]) for (const test of tests.get(key) ?? []) own.add(test)
    for (const file of files) {
      for (const page of imports.get(file) ?? []) used.add(page)
      for (const page of pages) if (file.startsWith(page.folder + '/')) used.add(page.id)
    }
    const source = files.map(read).join('\n')
    const rating = book[id] ? judge(book[id], revisionOf(files)) : null
    const row = { pages: [...used].sort(), tests: own.size, states: [...(demos.get(id) ?? []), ...variants],
      gzip: gzipSync(source).length, ...signals(source), rating }
    return [id, { ...row, priority: priority(row) }]
  }))
}

// Resolve the comparison named in each observation. Some reviewers cite it inline,
// others give it once in best, changes or missing, as the review format permits.
function evidence(note, review) {
  if (typeof note !== 'string') return note
  const inline = note.match(/https?:\/\/[^\s),]+/)?.[0]
  const sources = [...review.best, ...(review.changes ?? []), ...(review.missing ?? [])]
  const source = sources.map(item => {
    const name = (item.name ?? item.from ?? '').split(/ and |, | on | \(/)[0]
    const at = name ? note.indexOf(name) : -1
    return { at, url: item.url }
  }).filter(item => item.at >= 0).sort((a, b) => a.at - b.at)[0]
  return { text: note.replace(/\s*\(?https?:\/\/[^\s),]+\)?/, '').trim(), url: inline ?? source?.url ?? review.best[0].url }
}
export function importReview(raw, files, previous) {
  const { realm, best, scores, proof } = raw
  if (!Array.isArray(best) || !best.length || !text(realm)) throw Error('Missing named comparison')
  const gap = raw.missing?.[0] ?? raw.changes?.[0]
  const input = createHash('sha256').update(JSON.stringify(axes.map(key => proof?.[key]))).digest('hex')
  if (previous?.input === input) return previous
  const review = { realm, input, best: [best[0]], scores, proof: Object.fromEntries(axes.map(key => [key, evidence(proof?.[key], raw)])),
    gap: gap && { what: gap.what, from: gap.from, url: gap.url }, revision: revisionOf(files) }
  // Re-importing an old review after an edit must never make it current.
  if (previous && axes.every(key => previous.proof[key].text === review.proof[key]?.text)) review.revision = previous.revision
  if (!judge(review, review.revision)) throw Error(realm + ': needs six distinct observations, scores, a comparison and a linked gap')
  return review
}
export function checkRatings(bank, book = JSON.parse(read(reviews))) {
  if (!book || typeof book !== 'object' || Array.isArray(book)) throw Error('Expected ratings by part id')
  const byId = new Map(subjects(bank).map(p => [p.id, p.files]))
  const stale = []
  for (const [id, review] of Object.entries(book)) {
    if (!byId.has(id)) throw Error('Unknown rating subject: ' + id)
    const rating = judge(review, revisionOf(byId.get(id)))
    if (!rating) throw Error(id + ': incomplete or invalid rating')
    if (rating.stale) stale.push(id)
  }
  return stale
}
export function summaries(ids) {
  const book = JSON.parse(read(reviews)), bank = JSON.parse(read('bos/docs/bank.json'))
  const out = {}
  const wanted = new Set(ids.map(id => id === 'button' ? 'buttons' : id))
  for (const { id, files } of subjects(bank)) {
    if (!wanted.has(id)) continue
    const rating = book[id] && judge(book[id], revisionOf(files))
    out[id] = !rating ? 'not rated yet' : (rating.stale ? 'rated before the last change · ' : '') +
      rating.score.toFixed(1) + '/10 vs ' + rating.best.name + ' · ' + rating.gap.what + ' ' + rating.gap.url
  }
  if (out.buttons && ids.includes('button')) out.button = out.buttons
  return out
}
export function report() {
  const bank = JSON.parse(read('bos/docs/bank.json'))
  const rows = audit(bank)
  const pages = Object.entries(pagesReviewed).map(([id, page]) => ({
    id, name: page.name, group: 'Workspace reviews', route: '#/' + page.route,
    summary: bank.pages.find(p => p.id === id)?.summary ?? 'Compare project progress across the board and timeline.',
  }))
  return { rows, pages }
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const [verb, ...args] = process.argv.slice(2)
  if (verb === '--import') {
    const bank = JSON.parse(read('bos/docs/bank.json')), book = JSON.parse(read(reviews))
    const byId = new Map(subjects(bank).map(p => [p.id, p.files]))
    for (const pair of args) {
      const at = pair.indexOf('='), id = pair.slice(0, at)
      if (at < 1 || !byId.has(id)) throw Error('Expected part-id=path/to/review.json')
      book[id] = importReview(JSON.parse(readFileSync(pair.slice(at + 1), 'utf8')), byId.get(id), book[id])
    }
    checkRatings(bank, book)
    writeFileSync(join(kit, reviews), JSON.stringify(book, null, 2) + '\n')
  } else if (verb === '--show') console.log(JSON.stringify(summaries(args)))
  else {
    const { rows } = report()
    if (verb === '--lowest') {
      const current = Object.entries(rows).filter(([, r]) => r.priority >= 0)
      for (const [id, row] of current.sort((a, b) => a[1].rating.score - b[1].rating.score || b[1].priority - a[1].priority).slice(0, 10)) {
        console.log(id, row.rating.score.toFixed(1), row.pages.length, row.rating.best.name)
      }
    } else console.log(JSON.stringify(rows))
  }
}
