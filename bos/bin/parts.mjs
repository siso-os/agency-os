#!/usr/bin/env node
// Find a part of the Agency OS kit, read what it takes, and copy code that already works.
//   node bos/bin/parts.mjs                        the jobs, and every part's name under its job
//   node bos/bin/parts.mjs find late invoices     the parts that do that, best first (* = chosen by hand: take it first)
//   node bos/bin/parts.mjs has paid in parts      whether the whole OS does that already, and in which file
//   node bos/bin/parts.mjs show work-queue        when to take it, its props, and its code with made-up data
//   node bos/bin/parts.mjs job money              every part for one job, a line each
//   node bos/bin/parts.mjs charts                 what you want to say, and the chart that says it
//   node bos/bin/parts.mjs pages                  whole pages to copy, and the parts each is made of
//   node bos/bin/parts.mjs tables hiring          ready-made tables for a trade or a team; `tables <id>` says what is in one
//   node bos/bin/parts.mjs shelf sankey           the shelf: 725 charts and parts from the open libraries, in our colours
//   node bos/bin/parts.mjs take bklit:sankey-chart src/taken   copies one with its licence, and says what to install
// Before drawing anything yourself, find it here. A part this list lacks is added to it: bos/docs/MAKE-A-PART.md.
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { BANK, PART_ENTRIES } from '../src/catalogue.ts'
import { BASE, HINTS } from '../src/base.ts'
import { CHART_FOR, CHOSEN } from '../src/chosen.ts'
import { codeOf } from './code.mjs'
import { has, home } from './has.mjs'
import { propsOf } from './props.mjs'
import { asEntry, shelf, take } from './shelf.mjs'

// What to type before a verb: this file's own command, or the one it was reached through (`siso uihub os`).
const CALLED = process.env.KIT_CALLED ? `${process.env.KIT_CALLED} ` : ''
const HERE = dirname(fileURLToPath(import.meta.url)), KIT = resolve(HERE, '../..')
const read = (path) => readFileSync(path, 'utf8')
const UI = JSON.parse(read(join(KIT, 'ui/package.json'))).name, BOS = JSON.parse(read(join(KIT, 'bos/package.json'))).name

const opening = (source) => source.split('\n')[0].replace(/^\/\/ origin: [^.]*\.\s*/, '')
/** The base kit's parts. Their names are read from the source; what each is for is one line in bos/src/base.ts. */
export function base(kit = KIT) {
  const from = join(kit, 'ui/src'), index = read(join(from, 'index.ts'))
  return readdirSync(from, { withFileTypes: true }).filter((one) => one.isDirectory()).flatMap(({ name: folder }) => {
    const file = [`${folder}.tsx`, 'index.tsx', `${folder}.ts`].map((one) => join(from, folder, one)).find(existsSync)
    if (!file) return []
    const source = read(file), all = [...source.matchAll(/export (?:function|const) ([A-Z]\w+)/g)].map((one) => one[1]).concat([...source.matchAll(/export \{([^}]+)\}/g)].flatMap((one) => one[1].split(',').map((name) => name.trim()).filter((name) => /^[A-Z]\w+$/.test(name))))
    const names = [...new Set(all)].filter((name) => /[a-z]/.test(name) && (index.includes(`./${folder}/`) || index.includes(name)))
    return names.length || BASE[folder] ? [{ id: folder, name: names[0] ?? folder, names, job: 'base', summary: BASE[folder] ?? '', use_when: [], avoid_when: [], files: [file], from: UI }] : []
  })
}
/** The frame a whole app sits in, and what dresses it: shown on every page of the starter. */
const FRAME = [
  { id: 'os-frame', name: 'OsFrame', summary: 'The whole frame of an app: a side bar that folds or hides, search over everything, the bell, the person\'s menu, and a tab bar on a phone.', use_when: ['Any app with more than one place to go.'], avoid_when: ['One page on its own: NotchFrame.'], files: ['bos/src/frame/os-frame.tsx'] },
  { id: 'appearance', name: 'Appearance', summary: 'Light or dark, the look, and how the side bar behaves, each picked from small drawings of the page.', use_when: ['The settings page.'], avoid_when: [], files: ['bos/src/frame/appearance.tsx'] },
].map((entry) => ({ ...entry, names: [entry.name], job: 'frame', from: BOS }))
export const everything = () => [
  ...FRAME,
  ...BANK.map((entry) => ({ ...entry, names: [entry.name], from: BOS })),
  ...PART_ENTRIES.map((entry) => ({ ...entry, job: 'screens', names: [entry.name], from: /from '([^']+)'/.exec(entry.import)?.[1] ?? BOS })),
  ...base(),
]

const root = (word) => word.toLowerCase().replace(/ies$/, 'y').replace(/(?<=\w{3})(ings?|ed|es|s)$/, '').replace(/(?<=\w{3})e$/, '')
const split = (text) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)
const PLAIN = new Set(split('a an the of to for and or with in on at by my our that which who what is are show see page part component ui something thing nice good all every'))
const HINT = Object.fromEntries(Object.entries(HINTS).map(([word, ids]) => [root(word), ids]))
/** Best first; on the shelf a tie goes to the library that comes first there. A word few parts use counts for more than one many use; a word in a part's name more than one in its summary. */
export function find(words, all = everything(), most = 10) {
  const wanted = [...new Set(split(words).filter((word) => !PLAIN.has(word)).map(root))]
  if (!wanted.length) return []
  const read = all.map((entry) => [[`${entry.names.join(' ').replace(/(?<=[a-z])(?=[A-Z])/g, ' ')} ${entry.id}`, 6], [entry.use_when.join(' '), 3], [`${entry.summary} ${entry.job}`, 2]].map(([text, worth]) => [new Set(split(text).map(root)), worth]))
  const rare = wanted.map((word) => Math.log(all.length / (1 + read.filter((parts) => parts.some(([set]) => set.has(word))).length)) / Math.log(all.length))
  return all.map((entry, at) => {
    let score = 0, hit = 0
    wanted.forEach((word, i) => {
      const own = Math.max(0, ...read[at].map(([set, worth]) => (set.has(word) ? worth : word.length > 3 && [...set].some((one) => one.startsWith(word)) ? worth * .5 : 0))) * rare[i]
      const hint = HINT[word]?.indexOf(entry.id) ?? -1, best = Math.max(own, hint < 0 || (entry.job === 'base' && BANK.some((one) => one.id === entry.id)) ? 0 : 7 - hint * .8)
      if (best) { hit++; score += best }
    })
    const chosen = entry.loved || (entry.job !== 'base' && CHOSEN.includes(entry.id))
    return { entry, at, chosen, score: score * (hit / wanted.length) + (chosen && score > 1 ? .7 : 0) }
  }).filter((row) => row.score > 1).sort((a, z) => z.score - a.score || (a.entry.row ? a.at - z.at : a.entry.id.localeCompare(z.entry.id))).slice(0, most)
}

/** The part's own demo, written back as code. It needs Vite, which any app on the kit has; without it, null. */
async function example(entry) {
  if (['base', 'screens', 'frame'].includes(entry.job)) return null
  try {
    const [{ runnerImport }, { default: blocks }] = [await import('vite'), await import('../vite.mjs')]
    const { module } = await runnerImport(join(KIT, 'bos/src', entry.files[0].split('bos/src/')[1].split('/')[0], 'demos.tsx'), { root: KIT, configFile: false, logLevel: 'silent', plugins: [{ name: 'no-styles', enforce: 'pre', resolveId: (id) => (/\.css$/.test(id) ? '\0no-styles' : null), load: (id) => (id === '\0no-styles' ? 'export {}' : null) }, blocks()] })
    const demo = Object.values(module).flat().find((one) => one?.id === entry.id)
    return demo ? codeOf(entry.name, demo.cases().ready, BOS) : null
  } catch { return null }
}
/** Where a part's made-up data is written, for a place without Vite to run it. */
function demoAt(entry) {
  const file = ['base', 'screens', 'frame'].includes(entry.job) ? null : join(KIT, 'bos/src', entry.files[0].split('bos/src/')[1].split('/')[0], 'demos.tsx')
  const line = file && existsSync(file) ? read(file).split('\n').findIndex((one) => one.includes(`id: '${entry.id}'`)) + 1 : 0
  return line ? `${file}:${line}` : ''
}
const cut = (text, most = 150) => (text.length <= most ? text : `${text.slice(0, most).replace(/\s+\S*$/, '')}…`)
const shelved = ({ id, row: { title, says, from } }) => `  ${id.padEnd(34)} ${cut(title.includes(says) ? title : `${title}. ${says}`, 100)}  [${from}]`
/** Tables ready made for a trade or a team: the workspace's own list, here or in the app made from it. */
export const kept = async () => { const from = [join(KIT, 'bos/workspace/src/templates'), join(KIT, '../src/templates')].find((one) => existsSync(join(one, 'list.ts'))); return from ? { from, rows: (await import(pathToFileURL(join(from, 'list.ts')).href)).LISTED } : { from: '', rows: [] } }
/** Whole businesses that stand ready. */
export const ready = async () => { const from = [join(KIT, 'bos/workspace/src/ready'), join(KIT, '../src/ready')].find((one) => existsSync(join(one, 'list.ts'))); return { from, rows: from ? (await import(pathToFileURL(join(from, 'list.ts')).href)).READY : [] } }
const asBusiness = (one) => ({ id: `business:${one.id}`, name: one.trade[0], names: [one.trade[0], one.name], job: 'business', summary: `${one.line[0]} ${one.also}`, use_when: one.tables.map(([name]) => name), avoid_when: [], one })
const businessLike = (words, rows) => find(words, rows.map(asBusiness), 3).filter((one) => one.score > 3).map(({ entry }) => entry.one)
export const asSet = (one) => ({ id: `tables:${one.id}`, name: one.name, names: [one.name], job: one.group, summary: `${one.about} ${one.tables.join(', ')}`, use_when: one.tables, avoid_when: [], one })
const setRow = ({ one }) => `  ${`tables:${one.id}`.padEnd(34)} ${cut(`${one.name}. ${one.about}`, 100)}  [${one.tables.length} tables]`
const row = (entry, chosen = CHOSEN.includes(entry.id)) => `${chosen ? '*' : ' '} ${entry.id.padEnd(20)} ${cut(entry.summary)}`

/** Pages to copy: the starter's, or the app's own once it has been made from it. */
export function pages() {
  const folder = [join(KIT, 'bos/starter/src/pages'), join(KIT, '../src/pages')].find(existsSync)
  if (!folder) return []
  return readdirSync(folder).filter((one) => one.endsWith('.tsx') && !['bits.tsx', 'takings.tsx'].includes(one)).map((one) => { const source = read(join(folder, one)); return { file: join(folder, one), says: opening(source), parts: [...source.matchAll(/import \{([^}]+)\} from '[^']*(?:bos|ui)'/g)].flatMap((hit) => hit[1].split(',').map((name) => name.trim())).filter((name) => /^[A-Z][a-z]/.test(name)) } })
}

async function main([verb, ...rest]) {
  const all = everything(), say = console.log
  if (!verb) {
    say(`${BANK.length} parts for an Agency OS, ${PART_ENTRIES.length} for the screens around them, ${base().length} in the base kit. * = chosen by hand: take it first.\n`)
    for (const job of [...new Set(all.map((entry) => entry.job))]) say(`${job}: ${all.filter((entry) => entry.job === job).map((entry) => (CHOSEN.includes(entry.id) && job !== 'base' ? `*${entry.id}` : entry.id)).join(', ')}`)
    const { rows } = shelf()
    if (rows.length) say(`\nThe shelf holds ${rows.length} more charts and parts from ${new Set(rows.map((one) => one.from)).size} open libraries: shelf <words>, then take <id> <folder>.`)
    return say(`\nA whole Agency OS that already runs: ${CALLED}new <folder> --name "Quay" --line "Boats, by the hour"\nDoes it do this already? ${CALLED}has <in plain words>\nOne part: ${CALLED}find <what you need> | show <part> | job <job> | charts | pages | businesses | tables <words> | shelf <words> | take <id> <folder>`)
  }
  if (verb === 'find' && rest.length) {
    const rows = find(rest.join(' '), all), more = find(rest.join(' '), shelf().rows.map(asEntry), 4).filter((one) => one.score > 3)
    const whole = find(rest.join(' '), (await ready()).rows.map(asBusiness), 2).filter((one) => one.score > 3)
    if (whole.length) { say('A whole business ready made:'); whole.forEach(({ entry: { one } }) => say(`  --as ${one.id.padEnd(12)} ${one.trade[0]}: ${one.line[0]}`)); say(`${CALLED}businesses ${whole[0].entry.one.id}: what is in it\n`) }
    const sets = find(rest.join(' '), (await kept()).rows.map(asSet), 3).filter((one) => one.score > 3)
    if (sets.length) { say('Tables ready made, with their views and example rows:'); sets.forEach(({ entry }) => say(setRow(entry))); say(`${CALLED}tables ${sets[0].entry.one.id}: what is in it. In a new business: --tables ${sets[0].entry.one.id}\n`) }
    if (!rows.length && !more.length && (sets.length || whole.length)) return
    if (!rows.length && more.length) { say(`The kit has no "${rest.join(' ')}" of its own. On the shelf:`); more.forEach(({ entry }) => say(shelved(entry))); return say(`\n${CALLED}take ${more[0].entry.id} src/taken: copies it in`) }
    if (!rows.length) { say(`Nothing here does "${rest.join(' ')}". Try one plain noun. If it is really missing, add it: bos/docs/MAKE-A-PART.md`); process.exitCode = 1; return }
    for (const { entry, chosen } of rows) say(`${row(entry, chosen)}${entry.job === 'base' ? '  (base kit)' : ''}`)
    if (more.length) { say('\nOn the shelf, if none of those is it:'); more.forEach(({ entry }) => say(shelved(entry))) }
    return say(`\n${CALLED}show ${rows[0].entry.id}: its props and code that works${more.length ? ` | ${CALLED}take ${more[0].entry.id} src/taken: copies that one in` : ''}`)
  }
  if (verb === 'has' && rest.length) {
    const src = home(), rows = src ? has(rest.join(' ')) : []
    if (!rows.length) { say(`Nothing in the Agency OS says it does "${rest.join(' ')}". Try the plain words a shopkeeper would use.`); process.exitCode = 1; return }
    if (rows[0].met < 1) say(`No file has all of those words: these come nearest, and it may well be missing.\n`)
    for (const one of rows) { say(`${one.at}\n    ${cut(one.says, 220)}`); one.rules.forEach((rule) => say(`      ${rule.name}: ${cut(rule.says, 130)}`)) }
    return say(`\nAll of them are in ${src}`)
  }
  if (verb === 'businesses') {
    const { from, rows } = await ready(), one = rows.find(({ id }) => id === rest[0]?.replace(/^business:/, ''))
    if (!one) { const found = rest.length ? find(rest.join(' '), rows.map(asBusiness), 12).map((hit) => hit.entry.one) : rows; for (const each of found.length ? found : rows) say(`  ${each.id.padEnd(12)} ${each.trade[0]}: ${each.line[0]}  [${each.tables.map(([name]) => name).join(', ')}]`); return say(`\nIn a new business: --as ${(found[0] ?? rows[0]).id}. An agent in one that is running: set_up with like: '${(found[0] ?? rows[0]).id}'. In the app: What is your business?`) }
    const said = JSON.parse(read(join(from, 'all', `${one.id}.json`)))
    if (rest.includes('--json')) return say(JSON.stringify(said, null, 1))
    say(`${one.trade[0]}  (${one.name} in the examples)\n${one.line[0]}`)
    for (const table of said.tables) say(`\n${table.name}: ${(table.rows ?? []).length} example rows. Views: ${(table.views ?? []).map((view) => `${view.name} (${view.as})`).join(', ') || 'the usual ones'}\n  ${table.fields.map((field) => `${field.name}${field.to ? ` (to ${field.to})` : field.sum ? ` (= ${field.sum})` : ''}`).join(', ')}`)
    return say(`\nRooms: ${(said.rooms ?? []).map((room) => room.name).join(', ')}. Checklists: ${(said.checklists ?? []).map((list) => list.name).join(', ')}.\nIn a new business: --as ${one.id}\nOne of your own: ${CALLED}businesses ${one.id} --json > ours.json, change it, then ${CALLED}new <folder> --shape ours.json`)
  }
  if (verb === 'tables') {
    const { from, rows } = await kept(), one = rows.find(({ id }) => id === rest[0]?.replace(/^tables:/, ''))
    if (one) {
      const set = JSON.parse(read(join(from, 'kept', `${one.id}.json`)))
      say(`${one.name}  (tables:${one.id})\n${one.about}`)
      for (const table of set.tables) say(`\n${table.name}: ${table.rows.length} example rows. Views: ${table.views.map((view) => `${view.name} (${view.kind})`).join(', ')}\n  ${table.fields.map((field) => `${field.name} (${field.to === undefined ? field.type : `${field.type} to ${set.tables[field.to].name}`})`).join(', ')}`)
      return say(`\nIn a new business: --tables ${one.id}. In one that is running: Tables, New table, ${one.name}.`)
    }
    const found = rest.length ? find(rest.join(' '), rows.map(asSet), 12).map((hit) => hit.entry) : rows.map(asSet)
    // A whole business has its tables with it: "vet" is one of those, and no set of its own.
    const whole = rest.length ? businessLike(rest.join(' '), (await ready()).rows) : []
    if (whole.length) { say('A whole business ready made, with its tables:'); whole.forEach((one) => say(`  --as ${one.id.padEnd(12)} ${one.trade[0]}: ${one.tables.map(([name]) => name).join(', ')}`)); say(`${CALLED}businesses ${whole[0].id}: its tables, columns and views${found.length ? '\n' : ''}`) }
    if (!found.length && whole.length) return
    if (!found.length) { say(`No ready-made tables for "${rest.join(' ')}". \`${CALLED}tables\` lists all ${rows.length}, \`${CALLED}businesses\` the whole businesses.`); process.exitCode = 1; return }
    for (const group of rest.length ? [''] : new Set(found.map((entry) => entry.job))) { if (group) say(`\n${group}`); found.filter((entry) => !group || entry.job === group).forEach((entry) => say(setRow(entry))) }
    return say(`\n${CALLED}tables ${found[0].one.id}: its tables, columns and views`)
  }
  if (verb === 'show' && rest.length) {
    const ratings = existsSync(join(KIT, 'bos/docs/ratings.json')) && existsSync(join(KIT, 'bos/workspace/src'))
      ? (await import('./ratings.mjs')).summaries(rest.map(id => id.toLowerCase())) : {}
    for (const id of rest) {
      const same = (one) => one.id === id.toLowerCase() || one.names.some((name) => name.toLowerCase() === id.toLowerCase().replaceAll('-', '')), entry = all.find(same)
      if (!entry && Object.hasOwn(ratings, id)) { say(id + ' · ' + ratings[id]); continue }
      if (!entry) { say(`No part is called ${id}.${find(id, all, 3).map(({ entry: near }) => ` ${near.id}?`).join('')}`); process.exitCode = 1; continue }
      say(`${entry.names.join(', ')}  (${entry.job})${CHOSEN.includes(entry.id) && entry.job !== 'base' ? '  * chosen by hand' : ''}\n${entry.summary}`)
      if (Object.hasOwn(ratings, entry.id)) say(ratings[entry.id])
      if (entry.use_when.length) say(`Take it for: ${entry.use_when.join(' | ')}`)
      if (entry.avoid_when.length) say(`Not for: ${entry.avoid_when.join(' | ')}`)
      const props = entry.props ? entry.props.map((prop) => `  ${prop.name}${prop.required ? '' : '?'}: ${prop.type}${prop.note ? `  // ${prop.note}` : ''}`).join('\n') : propsOf({ ...entry, files: entry.files }, KIT)
      if (props) say(`\n${props}`)
      const code = await example(entry), made = code ? '' : demoAt(entry)
      say(`\n${code ?? `import { ${entry.names.join(', ')} } from '${entry.from}'${made && `\n// made-up data that works: ${made}`}`}\n\nsource: ${entry.files.map((one) => one.replace(/^.*?(?=(bos|ui)\/src\/)/, '')).join(', ')}`)
    }
    return
  }
  if (verb === 'shelf') {
    const { rows } = shelf(), ask = rest.join(' ')
    if (!rows.length) { say('This copy of the kit has no shelf.'); process.exitCode = 1; return }
    if (!ask) {
      for (const [group, list] of Object.entries(Object.groupBy(rows, (one) => one.group))) say(`${group}: ${Object.entries(Object.groupBy(list, (one) => one.kind)).map(([kind, own]) => `${kind} ${own.length}`).join(', ')}`)
      return say(`\n${rows.length} in all, from ${[...new Set(rows.map((one) => one.from))].join(', ')}.\nshelf <words, a kind or a library> | take <id> <folder>`)
    }
    // A kind or a library by its name lists all of it; anything else is a search.
    const whole = rows.filter((one) => [one.kind, one.from.toLowerCase(), one.id.split(':')[0]].includes(ask.toLowerCase())), found = whole.length ? whole.map(asEntry) : find(ask, rows.map(asEntry), 24).map(({ entry }) => entry)
    if (!found.length) { say(`Nothing on the shelf for "${ask}". shelf on its own lists the kinds.`); process.exitCode = 1; return }
    found.forEach((entry) => say(shelved(entry)))
    return say(`\n${CALLED}take ${found[0].id} src/taken`)
  }
  if (verb === 'take' && rest[0]) {
    const [id, folder = 'src/taken'] = rest, { rows } = shelf(), one = rows.find((own) => own.id === id)
    if (!one) { say(`Nothing on the shelf is called ${id}.${find(id.replace(/[:-]/g, ' '), rows.map(asEntry), 3).map(({ entry }) => ` ${entry.id}?`).join('')}`); process.exitCode = 1; return }
    const { install, changed, strict, line, code } = take(id, folder), steps = [install.length && `npm install ${install.join(' ')}`, line && `In your stylesheet, after the kit's: ${line}`, strict.length && `Your tsconfig.json turns on ${strict.join(' and ')}, which the open libraries are not written for: turn it off, or fix what tsc says in ${folder}`, `${code}\n   It draws with made-up rows; give it yours.`].filter(Boolean)
    say(`${one.title}, from ${one.from}, is in ${folder}: ${one.files.length} files, its licence with them.`)
    if (changed.length) say(`Kept as you have them, though the shelf's differ: ${changed.join(', ')}`)
    return steps.forEach((step, i) => say(`${i + 1}. ${step}`))
  }
  if (verb === 'job' && rest[0]) {
    const rows = all.filter((entry) => entry.job === rest[0])
    if (!rows.length) { say(`Jobs: ${[...new Set(all.map((entry) => entry.job))].join(', ')}`); process.exitCode = 1; return }
    return rows.forEach((entry) => say(row(entry, CHOSEN.includes(entry.id) && entry.job !== 'base')))
  }
  if (verb === 'charts') { CHART_FOR.forEach(([says, id]) => say(`${says.padEnd(36)} ${id}`)); return say('\nTrendPlot, BarsPlot, SharePlot and MixPlot take many shapes, fills and colour sets: show trend-plot bars-plot share-plot mix-plot') }
  if (verb === 'pages') { for (const page of pages()) say(`${page.file}\n    ${cut(page.says, 220)}\n    ${page.parts.join(', ')}`); return }
  say(read(fileURLToPath(import.meta.url)).split('\n').slice(1, 12).map((line) => line.replace(/^\/\/ ?/, '').replace('node bos/bin/parts.mjs ', CALLED || 'node bos/bin/parts.mjs ')).join('\n')); process.exitCode = 2
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) await main(process.argv.slice(2))
