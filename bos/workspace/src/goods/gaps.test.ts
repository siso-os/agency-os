import type { Change } from '../base/model.ts'
import { validOfferBatch } from './offer-guard.ts'
import { expect, it } from 'vitest'
import { readXlsx } from '../sheets-in/xlsx.ts'
import { gapBook, gapFilterFieldIds, gapSheet, fullBook, mayExportSupplierCols, nearChoice, openGzip, newLabels, supplierExportPack, withLabels } from './gaps.ts'
import { asCsv, asFile, exportColumns, readFile, runFile, takeBack } from './file.ts'
import { missingCountsOf, parseGoodsQuery, serializeGoodsPicks, sift, thingsOf } from './list.ts'
import type { Person, Role, Supply } from '../base/model.ts'
import { shelf } from './offers.test.ts'

it('round trips only incomplete products, ignores context, protects filled facts and records no unchanged haul',async()=>{
  const box=shelf(3),table=box.one('table','t')!
  for(const [i,r] of box.all('row').entries()) box.patch('row',r.id,{values:{...r.values,fee:'private',...(i ? {cover:'1y'} : {}),...(i===2?{power:220}: {})}})
  const all=thingsOf(box), plan=gapSheet(all,table,'en'),book=gapBook(all,table,'en',plan), pages=await readXlsx(book)
  expect(pages.map(s=>s.name)).toEqual(['Missing','Guide','Brands','Groups','Categories'])
  expect(asCsv(plan.cells)).not.toContain('private')
  expect(plan.cells).toHaveLength(3)
  const cells=pages[0]!.cells,read=()=>readFile(thingsOf(box),table,cells,{currency:'USD',fresh:true})
  const unchanged=read()
  expect(unchanged.lines.map(line=>line.does)).toEqual(['same','same'])
  expect(runFile(box,table,'empty',unchanged,unchanged)).toBe('nothing')
  expect(box.all('haul')).toHaveLength(0)
  cells[1]![1]='Changed name'
  cells[1]![plan.offset]='1.5 kW'
  cells[2]![plan.offset+1]='[clear]'
  const preview=read()
  expect(preview.lines[0]?.changes.map(c=>c.value)).toEqual([1500])
  expect(preview.lines[1]?.changes).toHaveLength(0)
  const run=runFile(box,table,'facts.xlsx',preview,read())
  if(typeof run==='string')throw Error(run)
  expect(box.one('row','0')!.values.name).toBe('Light 0')
  expect(read().lines[0]?.does).toBe('same')
  expect(takeBack(box,run.id)).toBe(1)
  expect(box.one('row','0')!.values.power).toBeUndefined()
  expect(box.one('row','1')!.values.cover).toBe('1y')
})
it('refuses a stale preview even when both supplied fingerprints match',()=>{
  const box=shelf(),table=box.one('table','t')!,all=thingsOf(box),plan=gapSheet(all,table,'vi')
  plan.cells[1]![plan.offset]='500'
  const read=readFile(all,table,plan.cells,{currency:'USD'})
  box.patch('row','0',{values:{...box.one('row','0')!.values,power:900}})
  expect(runFile(box,table,'facts.csv',read,read)).toBe('moved')
  expect(box.one('row','0')!.values.power).toBe(900)
})
it('uses live choices, Excel list validation and near-name resolution on preview',async()=>{
  const box=shelf(),base=box.one('table','t')!
  const brand={id:'brand',type:'choice' as const,name:'Brand',options:[{id:'sun',label:'Sunrise (SUN)',tone:'ok' as const}]}
  const table={...base,fields:base.fields.map(f=>f.id==='brand'?brand:f)}
  box.put('table',table)
  box.patch('row','0',{values:{name:'Bowl',code:'A'}})
  const all=thingsOf(box),plan=gapSheet(all,table,'en')
  expect(new TextDecoder().decode(gapBook(all,table,'en',plan))).toContain('errorStyle="information"')
  const column=plan.offset+plan.fields.findIndex(f=>f.id==='brand')
  plan.cells[1]![column]='Sunrse'
  const first=readFile(all,table,plan.cells,{currency:'USD'})
  const picked=nearChoice(brand,'Sunrse')[0]!
  expect(picked.label).toBe('Sunrise (SUN)')
  expect(first.lines[0]?.bad[0]?.why).toBe('choice')
  plan.cells[1]![column]=picked.label
  const again=readFile(all,table,plan.cells,{currency:'USD'})
  expect(again.print).not.toBe(first.print)
  expect(again.lines[0]?.changes[0]?.value).toBe('sun')
})
it('opens a gzipped 5,000-line return and applies it as one undoable step',async()=>{
  const box=shelf(5000),table=box.one('table','t')!,all=thingsOf(box),plan=gapSheet(all,table,'en')
  for(const line of plan.cells.slice(1))line[plan.offset]='2 kW'
  const bytes=gapBook(all,table,'en',plan),gzip=await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
  const file=await openGzip(new File([gzip],'facts.xlsx.gz'))
  const [page]=await readXlsx(new Uint8Array(await file.arrayBuffer()))
  const read=readFile(all,table,page!.cells,{currency:'USD'})
  const run=runFile(box,table,file.name,read,read)
  if(typeof run==='string')throw Error(run)
  expect(box.all('row').filter(r=>r.values.power===2000)).toHaveLength(5000)
  expect(takeBack(box,run.id)).toBe(5000)
},120000)

it('the server refuses a returned sheet after another person filled a cell or if the edit and receipt differ',()=>{
  const box=shelf(),row=box.one('row','0')!
  const changes: Change[] = [
    {id:'c1',by:'u',at:1,of:'row',item:row.id,was:row,now:{...row,values:{...row.values,power:1800}}},
    {id:'c2',by:'u',at:1,of:'haul',item:'run',was:null,now:{id:'run',file:'facts.xlsx',table:row.table,by:'u',at:1,gaps:'v1',lines:[{row:row.id,was:{power:null},now:{power:1800}}]}}
  ]
  expect(validOfferBatch(box,changes)).toBe(true)
  expect(validOfferBatch(box,changes.slice(1))).toBe(false)
  box.patch('row',row.id,{values:{...row.values,power:1900}})
  expect(validOfferBatch(box,changes)).toBe(false)
})
it('creates a well-formed brand only with approval, and undo keeps the option',()=>{
  const box=shelf(1),base=box.one('table','t')!,table={...base,fields:base.fields.map(f=>f.id==='brand'?{...f,type:'choice' as const,options:[]}:f)}
  box.put('table',table)
  box.patch('row','0',{values:{name:'Light',code:'L',price:20}})
  const all=thingsOf(box),plan=gapSheet(all,table,'en'),read=(t:typeof base=table)=>readFile(all,t,plan.cells,{currency:'USD'})
  plan.cells[1]![plan.offset]='Light'
  expect(newLabels(table,read())).toHaveLength(0)
  plan.cells[1]![plan.offset]='Light (LIT)'
  const labels=newLabels(table,read()).map(l=>({...l,id:'new'}))
  expect(labels).toHaveLength(1)
  expect(read().lines[0]!.does).toBe('wrong')
  const next=read(withLabels(table,labels))
  const run=runFile(box,table,'new.xlsx',next,next,labels)
  if(typeof run==='string')throw Error(run)
  expect(box.one('row','0')!.values.brand).toBe('new')
  expect(takeBack(box,run.id)).toBe(1)
  expect(box.one('row','0')!.values.brand).toBeUndefined()
  expect(box.one('table','t')!.fields.find(f=>f.id==='brand')!.options?.[0]?.label).toBe('Light (LIT)')
})
it('finds legacy required fields even when no separate facts list was configured',()=>{
  const box=shelf(1),base=box.one('table','t')!
  const table={...base,sell:{...base.sell!,facts:undefined,needs:['field:cover','field:fee']}}
  box.put('table',table)
  const plan=gapSheet(thingsOf(box),table,'en')
  expect(plan.fields.map(f=>f.id)).toEqual(['cover'])
})
it('filters missing detailed category and exports full-column Excel with guide and live definitions', async () => {
  const box = shelf(2), base = box.one('table', 't')!
  const table = {
    ...base,
    fields: [...base.fields, { id: 'kind', name: 'Danh mục chi tiết', type: 'choice' as const, options: [{ id: 'k1', label: 'Đèn thả', tone: 'neutral' as const }] }],
    sell: { ...base.sell!, specs: { kind: 'kind', rules: [] } },
  }
  box.put('table', table)
  box.patch('row', '0', { values: { ...box.one('row', '0')!.values, kind: 'k1' } })
  const all = thingsOf(box)
  const parsed = parseGoodsQuery(new URLSearchParams('noKind=1'))
  expect(parsed.picks.noKind).toBe(true)
  expect(serializeGoodsPicks('', 'all', parsed.picks).noKind).toBe('1')
  const filtered = sift(all, 'all', '', parsed.picks)
  expect(filtered.map(one => one.id)).toEqual(['1'])
  const cols = exportColumns(table), cells = asFile(filtered, table)
  expect(cols.some(f => f.id === 'kind')).toBe(true)
  const book = fullBook(filtered, table, 'vi', cols, cells)
  const pages = await readXlsx(book)
  expect(pages.map(s => s.name)).toEqual(['Đủ cột', 'Hướng dẫn', 'Hãng', 'Nhóm', 'Loại'])
  expect(pages[0]!.cells).toHaveLength(2)
  expect(pages[4]!.cells[1]![1]).toBe('Đèn thả')
})
it('proposes a new product group from a gaps sheet and creates it on confirmation', () => {
  const box = shelf(1), base = box.one('table', 't')!
  const table = {
    ...base,
    fields: [...base.fields, { id: 'group', name: 'Nhóm', type: 'choice' as const, options: [{ id: 'g1', label: 'Đèn', tone: 'neutral' as const }] }],
    sell: { ...base.sell!, group: 'group' },
  }
  box.put('table', table)
  box.patch('row', '0', { values: { name: 'Quạt trần', code: 'Q1', price: 10 } })
  const all = thingsOf(box), plan = gapSheet(all, table, 'vi')
  const colAt = plan.offset + plan.fields.findIndex(f => f.id === 'group')
  plan.cells[1]![colAt] = 'Quạt'
  const first = readFile(all, table, plan.cells, { currency: 'USD' })
  const labels = newLabels(table, first).map(l => ({ ...l, id: 'g2' }))
  expect(labels).toEqual([{ field: 'group', label: 'Quạt', id: 'g2' }])
  const next = readFile(all, withLabels(table, labels), plan.cells, { currency: 'USD' })
  const run = runFile(box, table, 'groups.xlsx', next, next, labels)
  if (typeof run === 'string') throw Error(run)
  expect(box.one('row', '0')!.values.group).toBe('g2')
  expect(box.one('table', 't')!.fields.find(f => f.id === 'group')!.options?.map(o => o.label)).toEqual(['Đèn', 'Quạt'])
})
it('#1606: multi-select missing filters with counts, exact filtered gap export, and CEO/deputy-only read-only supplier columns', () => {
  const now = Date.now()
  const box = shelf(3), base = box.one('table', 't')!
  const table = {
    ...base,
    fields: [
      ...base.fields,
      { id: 'barcode', name: 'Mã vạch', type: 'text' as const },
      { id: 'origin', name: 'Nơi sản xuất', type: 'text' as const },
      { id: 'weblink', name: 'Link web', type: 'url' as const },
      { id: 'model', name: 'Model', type: 'text' as const },
      { id: 'cost', name: 'Giá vốn', type: 'money' as const, currency: 'VND' },
    ],
    sell: { ...base.sell!, model: 'model' },
    stock: { ...base.stock!, cost: 'cost' },
  }
  box.put('table', table)
  box.put('house', { ...box.one('house', 'house')!, currency: 'VND', zone: 'Asia/Ho_Chi_Minh', lang: 'vi' })
  // Row 0: has everything including cost, supplier offer, receipt, article.
  box.patch('row', '0', { values: { ...box.one('row', '0')!.values, barcode: '8930000000019', origin: 'Việt Nam', cover: '24 tháng', weblink: 'https://example.test/p0', model: 'M0', cost: 250000 }, article: { state: 'done', day: '2026-12-20' } })
  // Row 1: missing barcode & origin (has warranty, model, link), NO cost/receipt -> blanks must stay empty, never "0".
  box.patch('row', '1', { values: { ...box.one('row', '1')!.values, cover: '12 tháng', weblink: 'https://example.test/p1', model: 'M1' } })
  // Row 2: missing only barcode (has origin).
  box.patch('row', '2', { values: { ...box.one('row', '2')!.values, origin: 'Nhật Bản', model: 'M2' } })

  // Matched supplier offer for row 0 (buying list: prices=false, with quote price & timestamp).
  const supTable = { id: 'sup-t', name: 'NCC', icon: 'Truck', one: 'NCC', order: 2, by: 'me', at: now, fields: [{ id: 'sn', name: 'Tên', type: 'text' as const }], views: [] }
  box.put('table', supTable)
  box.put('row', { id: 'sup-a', table: 'sup-t', order: 0, values: { sn: 'NCC Mẫu' }, by: 'me', at: now, made: now })
  box.put('supply', {
    id: 'list-a', seller: 'sup-a', name: 'Bảng NCC', currency: 'VND', prices: false, changes: [], stopped: [], reads: [], by: 'me', at: now, read: now,
    lines: [{ code: 'SP-0', name: 'Light 0', has: true, price: 200000, left: 5 }],
  } as unknown as Supply)
  box.put('pair', { id: 'pair sup-a SP-0', seller: 'sup-a', code: 'SP-0', steps: [{ id: 'st1', to: 'held', row: '0', how: 'hand', by: 'me', at: now }], by: 'me', at: now })
  // Two received purchases for row 0; newest day wins (220000 VND).
  box.put('buy', { id: 'b-old', number: 'PN-1', from: 'sup-a', who: 'NCC Mẫu', state: 'in', day: '2026-12-01', currency: 'VND', lines: [{ id: 'l1', stock: '0', words: 'Light 0', count: 2, price: 190000 }], steps: [], by: 'me', at: now - 1000 })
  box.put('buy', { id: 'b-new', number: 'PN-2', from: 'sup-a', who: 'NCC Mẫu', state: 'in', day: '2026-12-28', currency: 'VND', lines: [{ id: 'l2', stock: '0', words: 'Light 0', count: 3, price: 220000 }], steps: [], by: 'me', at: now })

  // Roles: CEO (me), Deputy, and plain Content Staff (no supplier/cost access).
  const deputyRole: Role = { id: 'r-dep', name: 'Phó GĐ', icon: 'Shield', at: now, by: 'me', order: 1, deputy: true, opens: ['goods'], parts: {}, tables: { t: { sees: 'all', change: true } } }
  const staffRole: Role = { id: 'r-staff', name: 'Nội dung', icon: 'FileText', at: now, by: 'me', order: 2, opens: ['goods'], parts: {}, tables: { t: { sees: 'all', change: true } } }
  box.put('role', deputyRole)
  box.put('role', staffRole)
  box.put('person', { id: 'dep', name: 'Bình', email: 'binh@example.test', role: 'Phó GĐ', team: '', access: 'member', roles: ['r-dep'], color: 'blue', order: 1 } as unknown as Person)
  box.put('person', { id: 'staff', name: 'Chi', email: 'chi@example.test', role: 'Nội dung', team: '', access: 'member', roles: ['r-staff'], color: 'green', order: 2 } as unknown as Person)

  // Multi-select filter: barcode + origin -> only row 1; counts match catalogue.
  const all = thingsOf(box)
  const counts = missingCountsOf(all)
  expect(counts.barcode).toBe(2)
  expect(counts.origin).toBe(1)
  expect(counts.warranty).toBe(1)
  expect(counts.link).toBe(1)
  expect(counts.article).toBe(2)
  const parsed = parseGoodsQuery(new URLSearchParams('gaps=barcode&gaps=origin'))
  expect(parsed.picks.gaps).toEqual(['barcode', 'origin'])
  const filtered = sift(all, 'all', '', parsed.picks)
  expect(filtered.map((o) => o.id)).toEqual(['1'])

  // Filtered gap sheet carries EXACTLY the filtered missing columns (barcode, origin — NOT warranty/link).
  const onlyIds = gapFilterFieldIds(table, parsed.picks)
  const plan = gapSheet(filtered, table, 'vi', () => true, onlyIds)
  expect(plan.fields.map((f) => f.id)).toEqual(['barcode', 'origin'])
  expect(plan.rows.map((r) => r.id)).toEqual(['1'])

  // Staff fills in the blanks -> preview -> apply -> single undo.
  box.me = 'staff'
  expect(mayExportSupplierCols(box)).toBe(false)
  expect(supplierExportPack(box, all, 'vi').heads).toEqual([])
  const hiddenRights = { hideSuppliers: true, hideCost: true }
  expect(parseGoodsQuery(new URLSearchParams('gaps=supplier&gaps=buyingPrice&gaps=barcode'), hiddenRights).picks.gaps).toEqual(['barcode'])
  const hiddenCounts = missingCountsOf(all, hiddenRights)
  expect(hiddenCounts.supplier).toBe(0)
  expect(hiddenCounts.buyingPrice).toBe(0)
  plan.cells[1]![plan.offset] = '8930000000026'
  plan.cells[1]![plan.offset + 1] = 'Hàn Quốc'
  const preview = readFile(all, table, plan.cells, { currency: 'VND' })
  expect(preview.lines[0]?.does).toBe('change')
  const run = runFile(box, table, 'missing.xlsx', preview, preview)
  if (typeof run === 'string') throw Error(run)
  expect(box.one('row', '1')!.values.barcode).toBe('8930000000026')
  expect(box.one('row', '1')!.values.origin).toBe('Hàn Quốc')
  expect(takeBack(box, run.id)).toBe(1)
  expect(box.one('row', '1')!.values.barcode).toBeUndefined()

  // CEO & Deputy get the 6 read-only supplier/buying-price columns; blank means unknown, NEVER 0.
  for (const who of ['me', 'dep']) {
    box.me = who
    expect(mayExportSupplierCols(box)).toBe(true)
    const pack = supplierExportPack(box, all, 'vi')
    expect(pack.heads).toEqual([
      'Tên nhà cung cấp (chỉ đọc)',
      'Mã nhà cung cấp (chỉ đọc)',
      'Giá nhập hiện tại (chỉ đọc)',
      'Ngày báo giá (chỉ đọc)',
      'Giá nhập phiếu gần nhất (chỉ đọc)',
      'Giá vốn nhập tay (chỉ đọc)',
    ])
    const row0 = pack.cellsFor(all.find((t) => t.id === '0')!)
    expect(row0[0]).toBe('NCC Mẫu')
    expect(row0[1]).toBe('SP-0')
    expect(row0[2]).toBe('200000')
    expect(row0[3]).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(row0[4]).toBe('220000')
    expect(row0[5]).toBe('250000')
    const row1 = pack.cellsFor(all.find((t) => t.id === '1')!)
    expect(row1).toEqual(['', '', '', '', '', ''])

    // Re-importing exported file with read-only supplier columns attached never writes cost or supplier.
    const withCols = [
      [...asFile(all, table)[0]!, ...pack.heads],
      ...asFile(all, table).slice(1).map((r, i) => [...r, ...pack.cellsFor(all[i]!)]),
    ]
    withCols[2]![withCols[0]!.length + 5] = '999999'
    const reRead = readFile(all, table, withCols, { currency: 'VND' })
    expect(reRead.lines.every((l) => l.does === 'same')).toBe(true)
  }
})
