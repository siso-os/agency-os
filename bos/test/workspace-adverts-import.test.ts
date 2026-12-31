import { zipOf } from '../workspace/src/print/zip.ts'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { readReport } from '../workspace/src/marketing/adverts/file.ts'
import { planReport, applyChanges, planUndo } from '../workspace/src/marketing/adverts/history.ts'
import { readFile } from '../workspace/src/marketing/adverts/read.ts'
import { matchProducts } from '../workspace/src/marketing/adverts/shopping.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'

const how = { currency: 'USD', today: '2026-12-25' }
const head = ['Day', 'Campaign', 'Ad group ID', 'Ad ID', 'Cost']
const row = ['2026-12-01', 'Search', '111', '120000000000000173', '40.00']
const parse = (amount: string, day = row[0]!, shopping = false) => {
  const got = readReport([shopping ? [...head.slice(0, 3), 'Item ID', 'Cost'] : head, [day, ...row.slice(1, 4), amount]], how)
  if ('wrong' in got) throw new Error(got.wrong)
  return got
}
it('preserves textual IDs, refuses unsafe numeric and scientific IDs anywhere and detects unsupported money', () => {
  for (const id of [2 ** 53, '1.2021E+17', '1e17']) {
    expect(readReport([head, row, [...row.slice(0, 2), id, '2', '4']], how)).toMatchObject({ wrong: 'rounded', row: 3 })
  }
  expect(readReport([[...head, 'Currency'], [...row, 'ZZZ']], how)).toMatchObject({ wrong: 'currency' })
  expect(readReport([head, row, row, ['--'], ['Tổng cộng'] ], how)).toMatchObject({ rows: 1, adverts: [{ ads: [row[3]], days: [{ spent: 4000 }] }] })
})
it.each(['le', 'be'])('reads UTF16 %s and skips introductory lines', async endian => {
  const bytes = Buffer.from('\ufeffTitle\nDate range\n' + head.join('\t') + '\n' + row.join('\t'), 'utf16le')
  const got = await readFile(new File([Uint8Array.from(endian === 'le' ? bytes : bytes.swap16())], 'file.csv'), how.currency, how.today)
  expect(got).toMatchObject({ report: { rows: 1 }, sha256: expect.stringMatching(/^[a-f0-9]{64}$/) })
})
it('matches exact, unambiguous folded and external codes without assigning ambiguous spend', () => {
  const match = matchProducts([{ id: 'a', codes: ['SKU-Red', 'Blue'], external: ['sku-red', '123'] }, { id: 'b', codes: ['sku-RED'], external: [] }])
  expect(['sku-red', 'SKU-Red', 'blue', '123', 'missing'].map(match)).toEqual([null, 'a', 'a', 'a', undefined])
})
it('keeps history inside one client and protects newer days even if they changed back', () => {
  const box = new Box(memorySource(), bare()), other = new Box(memorySource(), bare())
  const add = (amount: string, name: string, day?: string) => {
    const plan = planReport(box, 'me', parse(amount, day), { name, sha256: name })
    if ('wrong' in plan) throw new Error(plan.wrong)
    applyChanges(box, plan.changes)
    return box.all('adBatch').at(-1)!.id
  }
  const undo = (id: string) => { const plan = planUndo(box, 'me', id); if ('wrong' in plan) throw new Error(plan.wrong); applyChanges(box, plan.changes) }
  const first = add('40', 'a'), second = add('55', 'b'), third = add('40', 'c')
  expect(planReport(other, 'me', parse('40'), { name: 'a', sha256: 'a' })).toMatchObject({ took: { added: 1 } })
  expect(planUndo(box, 'me', first)).toEqual({ wrong: 'blocked' })
  expect(planReport(box, 'me', parse('5', undefined, true))).toEqual({ wrong: 'overlap' })
  const last = add('11', 'd', '2026-12-02')
  undo(third); expect(box.all('advert')[0]!.days[0]!.spent).toBe(5500)
  undo(second); expect(box.all('advert')[0]!.days[0]!.spent).toBe(4000)
  undo(first); expect(box.all('advert')[0]!.days).toMatchObject([{ spent: 1100 }])
  undo(last); undo(last); expect(box.all('advert')).toEqual([])
})
it('serializes two uploads on the real workspace server and enforces permissions for import and undo', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'adverts-')), origin = 'http://team.test', held = bare()
  held.person!.push({ ...held.person![0]!, id: 'reader', access: 'member' })
  const os = await serve({ keep: sqliteKeep(dir), first: () => held })
  try {
    const post = (path: string, body: string, cookie = '') => os.fetch(new Request(origin + '/api/' + path, { method: 'POST', body, headers: { origin, cookie } }), '10.0.0.1')
    const sign = async (id: string) => (await post('door', JSON.stringify({ link: (await os.link(id)).split('/').at(-1) }))).headers.get('set-cookie')!.split(';')[0]!
    const owner = await sign('me'), reader = await sign('reader')
    const csv = [head, ...Array.from({ length: 50 }, (_, i) => [...row.slice(0, 3), 'long' + i, '40'])].map(line => line.join(',')).join('\n')
    const upload = () => post('modules/marketing/adverts?file=test.csv', csv, owner)
    expect((await post('modules/marketing/adverts?file=test.csv', csv, reader)).status).toBe(403)
    expect((await post('modules/marketing/adverts?file=test.csv', csv.replace('long0', '1.2E+17'), owner)).status).toBe(422)
    expect(os.box.all('advert')).toHaveLength(0)
    const responses = await Promise.all([upload(), upload()])
    expect(await Promise.all(responses.map(r => r.json()))).toEqual(expect.arrayContaining([expect.objectContaining({ took: expect.objectContaining({ added: 50 }) }), expect.objectContaining({ took: expect.objectContaining({ added: 0, duplicate: true }) })]))
    expect(os.box.all('adBatch')).toHaveLength(1)
    const undo = 'modules/marketing/adverts?undo=' + os.box.all('adBatch')[0]!.id
    expect((await post(undo, '', reader)).status).toBe(403)
    expect((await post(undo, '', owner)).status).toBe(200)
    expect(os.box.all('advert')).toHaveLength(0)
    expect((await upload()).status).toBe(200)
    expect(os.box.all('advert')).toHaveLength(50)
  } finally { await os.close(); rmSync(dir, { recursive: true, force: true }) }
})
it('accepts a standard daily export from another network, keeping account and ad IDs separate', () => {
  const heads = ['Platform', 'Ad name', 'Ad ID', 'Account ID', 'Day', 'Spend']
  const first = ['YouTube', 'Summer', '2', '10', '2026-12-01', '5']
  expect(readReport([heads, first, [...first.slice(0, 3), '11', ...first.slice(4)]], how)).toMatchObject({ net: 'youtube', adverts: [{ report: { account: '10' } }, { report: { account: '11' } }] })
})
it('refuses an unsafe Excel number while retaining the same long ID in an Excel text cell', async () => {
  const workbook = (numeric: boolean) => {
    const text = (value: string) => '<c t="inlineStr"><is><t>' + value + '</t></is></c>'
    const lines = '<row>' + head.map(text).join('') + '</row><row>' + row.map((value, i) => numeric && i === 3 ? '<c><v>' + value + '</v></c>' : text(value)).join('') + '</row>'
    const parts = {
      'xl/workbook.xml': '<sheet name="Report" r:id="s"/>',
      'xl/_rels/workbook.xml.rels': '<Relationship Id="s" Target="worksheets/sheet1.xml"/>',
      'xl/worksheets/sheet1.xml': '<sheetData>' + lines + '</sheetData>',
    }
    return new File([zipOf(Object.entries(parts).map(([name, xml]) => ({ name, bytes: new TextEncoder().encode(xml) })), Date.now())], 'report.xlsx')
  }
  expect(await readFile(workbook(true), how.currency, how.today)).toMatchObject({ wrong: 'rounded' })
  expect(await readFile(workbook(false), how.currency, how.today)).toMatchObject({ report: { adverts: [{ ads: [row[3]] }] } })
})
it('checks every numeric ID before merging duplicate text and number rows', () => {
  const cells = [row[0]!, 'Search', '111', String(2 ** 53), '40']
  expect(readReport([head, cells, [...cells.slice(0,3), 2 ** 53, '40']], how)).toMatchObject({ wrong: 'rounded', row: 3 })
  expect(readReport([head, cells, [...cells.slice(0,4), ' 40 ']], how)).toMatchObject({ rows: 1 })
})
it('retains the campaign alongside the creative name for reports without numeric IDs', () => {
  expect(readReport([['Ad name', 'Campaign name', 'Day', 'Amount spent (USD)'], ['Video', 'Launch', row[0]!, '40']], how))
    .toMatchObject({ adverts: [{ name: 'Video', report: { title: 'Launch' } }] })
})
it('accepts any named network and keeps repeated IDs separate between networks and accounts', () => {
  const here = new Box(memorySource(), bare())
  const heads = ['Platform', 'Ad name', 'Ad ID', 'Account ID', 'Day', 'Spend']
  for (const [platform, cost] of [['North Ads', '4'], ['Local Ads', '2'], ['north ads', '5']] as const) {
    const report = readReport([heads, [platform, 'Video', '1', '2', row[0]!, cost]], how)
    if ('wrong' in report) throw new Error(report.wrong)
    const plan = planReport(here, 'me', report)
    if ('wrong' in plan) throw new Error(plan.wrong)
    applyChanges(here, plan.changes)
  }
  expect(here.all('advert')).toMatchObject([
    { report: { platform: 'North Ads' }, days: [{ spent: 500 }] },
    { report: { platform: 'Local Ads' }, days: [{ spent: 200 }] },
  ])
})
