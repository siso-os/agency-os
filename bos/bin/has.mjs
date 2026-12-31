// Does the Agency OS do this already? Every file of the workspace says in its first line what it is for, and every rule it hands out has a sentence
// above it: this reads those, so nobody builds a second one. `node bos/bin/parts.mjs has paid in parts`.
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const KIT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
/** The workspace here, or that of the app this kit lies in. */
export const home = (kit = KIT) => [join(kit, 'bos/workspace/src'), join(kit, '../src')].find((one) => existsSync(join(one, 'base/model.ts')))
const under = (folder) => readdirSync(folder, { withFileTypes: true }).flatMap((one) => (one.isDirectory() ? under(join(folder, one.name)) : [join(folder, one.name)]))
const OUT = /(^|\/)(sample[^/]*|say[^/]*\.ts|[^/]*-say\.ts|index\.ts)(\/|$)|\.json$|\.css$/
/** What the lines before the first line of code say, without the marks and without where it came from. */
export const opening = (source) => { const lines = []; for (const line of source.split('\n')) { if (!line.startsWith('//')) break; lines.push(line.replace(/^\/\/ ?/, '')) } return lines.join(' ').replace(/^origin: [^.]*\.\s*/, '').trim() }
/** One line for each file: its path in the workspace, what it is for, and each thing it hands out with the sentence above it. */
export function files(src = home()) {
  const all = under(src).map((file) => ({ file, at: relative(src, file) })).filter(({ at }) => /\.tsx?$/.test(at)), shown = new Map()
  // What a page's buttons and headings are called stands beside it: it counts for the page of that folder.
  for (const { file, at } of all) if (/(^|\/|-)say[^/]*\.ts$/.test(at)) shown.set(dirname(at), `${shown.get(dirname(at)) ?? ''} ${[...readFileSync(file, 'utf8').matchAll(/'((?:[^'\\]|\\.)*)'/g)].map(([, said]) => said).join(' ')}`)
  return all.filter(({ at }) => !OUT.test(at)).map(({ file, at }) => {
    const source = readFileSync(file, 'utf8'), rules = [...source.matchAll(/\/\*\* ([^*]*(?:\*(?!\/)[^*]*)*)\*\/\s*export (?:async )?(?:function|const|interface|type|class) (\w+)/g)].map(([, says, name]) => ({ name, says: says.replace(/\s*\n\s*\* ?/g, ' ').trim() }))
    const folder = dirname(at), notes = [...source.matchAll(/\/\*\*?([^]*?)\*\/|(?:^|\s)\/\/ ([^\n]*)/g)].map(([, one, two]) => one ?? two).join(' ')
    return { at, says: opening(source), rules, more: `${notes} ${at === `${folder}/${folder}.tsx` ? shown.get(folder) ?? '' : ''}` }
  }).filter((one) => one.says)
}
const root = (word) => word.replace(/ies$/, 'y').replace(/(?<=\w{3})(ings?|ed|es|s)$/, '').replace(/(?<=\w{3})e$/, '')
const PLAIN = new Set('a an the of to for and or with in on at by my our that which who what is are it its as so from when one be not no they their them this has have do does can'.split(' '))
/** What people ask for by another name than the one it has here. */
const ALSO = { expiry: 'best before until', expire: 'until', barcode: 'code scan', competitor: 'other shop price', invoice: 'bill', employee: 'people', staff: 'people', salary: 'pay', payroll: 'pay month', wage: 'pay', refund: 'return turned', commission: 'pay share', newsletter: 'send way out', contract: 'sign agreement letter', discount: 'off cut price', shipping: 'parcel deliver carrier', delivery: 'deliver', courier: 'carrier', approval: 'yes gate', audit: 'log past trail', notification: 'notice push', kpi: 'goal number', crm: 'customer', schedule: 'rota calendar', supplier: 'seller buy', inventory: 'stock shelf', warehouse: 'stock place', loyalty: 'point reward', newsletter: 'send', campaign: 'advert post', ledger: 'journal book', reconciliation: 'match bank', permission: 'role sees', password: 'login', receipt: 'paper', attribution: 'came link' }
const words = (text) => text.replace(/(?<=[a-z])(?=[A-Z])/g, ' ').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((one) => one && !PLAIN.has(one)).map(root)
/** The files that do it, best first: a word in the first line counts for more than one in a rule's sentence or on its page, a rare one for more than a common one. */
export function has(ask, all = files(), most = 10) {
  const wanted = [...new Set(words(ask))]; if (!wanted.length) return []
  const read = all.map((one) => ({ one, top: new Set([...words(one.says), ...words(one.at)]), page: new Set(words(one.more)), path: new Set(words(one.at)), rules: one.rules.map((rule) => ({ rule, set: new Set(words(`${rule.name} ${rule.says}`)) })) }))
  const rare = (word) => Math.log((1 + all.length) / (1 + read.filter(({ top, page, rules }) => top.has(word) || page.has(word) || rules.some(({ set }) => set.has(word))).length))
  // Asked by another name: worth less than the word itself.
  const names = wanted.map((word) => [[word, rare(word)], ...Object.entries(ALSO).filter(([one]) => root(one) === word).flatMap(([, also]) => words(also).map((one) => [one, rare(one) * .6]))])
  const best = (set, some) => some.reduce((n, [word, worth]) => (set.has(word) ? Math.max(n, worth) : n), 0), worth = (set) => names.reduce((n, some) => n + best(set, some), 0)
  return read.map(({ one, top, page, path, rules }) => {
    const near = rules.map(({ rule, set }) => ({ rule, n: worth(set) })).filter(({ n }) => n).sort((a, z) => z.n - a.n)
    const met = names.filter((some) => [top, page, ...rules.map(({ set }) => set)].some((set) => some.some(([word]) => set.has(word)))).length / wanted.length
    return { at: one.at, says: one.says, rules: near.slice(0, 2).map(({ rule }) => rule), score: (worth(top) * 2 + worth(path) * 2 + Math.max(near[0]?.n ?? 0, worth(page))) * met * met, met, first: worth(top) > 0 }
  }).filter(({ score, met, first }) => score > 2 && (met > .5 || first)).sort((a, z) => z.score - a.score || a.at.localeCompare(z.at)).slice(0, most)
}
// By itself: `node has.mjs <words>`, one line for each file. `siso uihub os has <words>` says the same with its colours.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const ask = process.argv.slice(2).join(' '), got = has(ask)
  console.log(!ask ? 'has.mjs <what it should do, in plain words>' : got.length ? got.map((one) => `${one.at}  ${one.says}`).join('\n') : `Nothing here says it does “${ask}”.`)
}
