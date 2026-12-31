#!/usr/bin/env node
// The picture check: every page on a phone, a tablet and a desk, day and night, English and Vietnamese; counts what makes a page bad.
//   node look.mjs <address, or a built folder with ?its=query> [--pages home,orders] [--out look] [--ratchet look.json [--update]]
//   [--sizes phone,desk] [--modes light] [--langs en] [--rules small,contrast] [--jobs 6] [--no-press] [--no-pictures]
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { availableParallelism, freemem, setPriority } from 'node:os'
import { RULES, allowedFrom, gather, ratchet, report, viewsOf } from './look/judge.mjs'
import { launch, look, open, pagesOf } from './look/run.mjs'
import { sheets } from './look/sheet.mjs'

const FLAGS = ['pages', 'out', 'ratchet', 'sizes', 'modes', 'langs', 'rules', 'jobs'], SWITCHES = ['update', 'no-press', 'no-pictures']
function asked(args) {
  const out = { target: '' }
  for (let i = 0; i < args.length; i++) {
    const [name, given] = args[i].startsWith('--') ? args[i].slice(2).split(/=(.*)/s) : []
    if (name === undefined && !out.target) out.target = args[i]
    else if (SWITCHES.includes(name)) out[name] = true
    else if (FLAGS.includes(name)) out[name] = given ?? args[++i]
    else throw new Error(`Unknown: ${args[i]}. Flags: ${[...FLAGS, ...SWITCHES].map((one) => '--' + one).join(' ')}`)
  }
  if (!out.target) throw new Error('Say what to look at: node look.mjs <address or built folder>')
  return out
}
const listOf = (value) => value?.split(',').map((one) => one.trim()).filter(Boolean)

/** As many tabs at once as the machine has room for: each takes a few hundred megabytes. */
const tabs = () => Math.max(2, Math.min(6, availableParallelism() - 2, Math.floor(freemem() / 8e8)))

async function main() {
  const flags = asked(process.argv.slice(2)), began = Date.now()
  try { setPriority(10) } catch { /* a machine that will not let us step back still runs the check */ }
  const out = resolve(flags.out ?? 'look'), views = viewsOf({ sizes: listOf(flags.sizes), modes: listOf(flags.modes), langs: listOf(flags.langs) }), rules = listOf(flags.rules)
  const wrong = rules?.find((one) => !(one in RULES))
  if (wrong) throw new Error(`No rule "${wrong}". Rules: ${Object.keys(RULES).join(', ')}`)
  await mkdir(out, { recursive: true })
  const site = await open(flags.target), browser = await launch()
  try {
    const pages = listOf(flags.pages) ?? await pagesOf(browser, site.address)
    console.log(`${pages.length} pages, ${views.length} views each`)
    const hits = await look({ browser, address: site.address, pages, views, rules, pictures: flags['no-pictures'] ? undefined : join(out, 'pictures'), jobs: Number(flags.jobs) || tabs(), press: !flags['no-press'], say: (what, always) => (always || process.env.LOOK_TIMES) && console.log(always ? what : `${Math.round((Date.now() - began) / 1000)} s  ${what}`) })
    const rows = gather(hits)
    await writeFile(join(out, 'findings.json'), JSON.stringify(rows, null, 1))
    const sheet = flags['no-pictures'] ? '' : await sheets(browser, out, pages, views, rows)
    const text = report(rows, pages, { limit: 1e9 })
    await writeFile(join(out, 'report.txt'), text + '\n')
    console.log(report(rows, pages, { limit: 3 }))
    let failing = rows
    if (flags.ratchet) {
      const file = resolve(flags.ratchet), first = !existsSync(file)
      const { fresh, gone } = ratchet(first ? allowedFrom(rows) : JSON.parse(readFileSync(file, 'utf8')), rows)
      if (first || (flags.update && !fresh.length)) await writeFile(file, JSON.stringify(allowedFrom(rows), null, 1) + '\n')
      failing = fresh
      console.log(first ? `\nWritten down what is there today: ${rows.length} in ${flags.ratchet}` : `\n${fresh.length} new${gone.length ? `, ${gone.length} fewer than allowed (--update writes that down)` : ''}`)
      for (const row of first ? [] : fresh) console.log(`  NEW  ${row.page}  ${RULES[row.rule]}  ${row.place}: ${row.size}`)
    }
    console.log(`\n${failing.length ? 'FAIL' : 'PASS'}  ${failing.length} findings, ${Math.round((Date.now() - began) / 1000)} s\n${join(out, 'report.txt')}${sheet ? `\n${sheet}` : ''}`)
    process.exitCode = failing.length ? 1 : 0
  } finally {
    await browser.close(); site.close()
  }
}
main().catch((error) => { console.error(error.message); process.exitCode = 2 })
