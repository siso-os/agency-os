import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve } from '../workspace/src/server/server.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Change, Row, Table } from '../workspace/src/base/model.ts'
import { thingsOf } from '../workspace/src/goods/list.ts'
import { applyRun, conflict, preview, reverse, unseal, wrongBatch } from '../workspace/src/prices/batch.ts'
import { wrongPrice } from '../workspace/src/prices/guard.ts'

const table: Table = { id: 't', name: 'Items', one: 'Item', order: 0, icon: '', by: 'me', at: 0, views: [],
  fields: [{ id: 'name', type: 'text', name: 'Item' }, { id: 'code', type: 'text', name: 'Code' }, ...['price','web','cost'].map(id => ({ id, type: 'money' as const, name: id }))],
  sell: { price: 'price', code: 'code', channels: [{ id: 'web', name: 'Web', field: 'web', less: 20 }] }, stock: { field: 'qty', moves: [], cost: 'cost' } }
function open() {
  const rows = ['A','B','C'].map((code, order): Row => ({ id: code, table: 't', by: 'me', at: 1, made: 0, order,
    values: { name: code, code, price: 100, cost: 50 }, priceRule: { floor: 7000, soft: true } }))
  const box = new Box(memorySource(), { ...bare(), table: [table], row: rows })
  const plan = (asked = [{code: 'A', cents: 9000}, {code: 'B', cents: 9500}], large = false) =>
    preview(box, thingsOf(box), 'web', asked, 'Sheet', large, () => true)
  return { box, plan }
}

describe('price runs', () => {
  it('previews without writes and holds floor breaches even with a label and large-change approval', () => {
    const { box, plan } = open()
    const {run, held} = plan([{code:'A',cents:6000},{code:'B', cents:9200}],true)
    expect(run.lines.map(l => l.row)).toEqual(['B'])
    expect(held).toEqual([{code:'A',why:'floor'}])
    expect(box.one('row','B')!.values.web).toBeUndefined()
    expect(box.all('priceRun')).toEqual([])
    expect(plan([{code:'A',cents:11000}]).held[0]?.why).toBe('large')
  })
  it('rejects ambiguous duplicate input, oversized lists and cells the actor cannot edit', () => {
    const {box,plan} = open()
    expect(plan([{code:'A', cents:9000},{code:'A', cents:9200}]).run.lines).toHaveLength(0)
    expect(plan(Array(2001).fill({code:'B', cents:9000})).held[0]?.why).toBe('many')
    expect(preview(box,thingsOf(box),'web',[{code:'A',cents:9000}], 'Increase',false,()=>false).held[0]?.why).toBe('may')
  })
  it('retains a single durable batch and removes an absent override on undo exactly once', () => {
    const {box,plan} = open(), {run} = plan()
    const steps: Change[][] = []
    box.heed(changes => steps.push(changes), true)
    expect(applyRun(box,run)).toBeUndefined()
    expect(steps).toHaveLength(1)
    expect(steps[0]).toHaveLength(3)
    expect(wrongBatch(open().box,steps[0]!)).toBe(false)
    expect(wrongPrice(box,steps[0]!)).toBeUndefined()
    expect(box.one('row','B')!.values.web).toBe(95)
    const again = new Box(memorySource(), { ...bare(), table: [table], priceRun: box.all('priceRun'), row: box.all('row') })
    const back = reverse(again.all('priceRun')[0]!, 'me')
    expect(applyRun(again, back)).toBeUndefined()
    expect(again.one('row','A')!.values).not.toHaveProperty('web')
    expect(thingsOf(again)[0]!.prices[1]!.cents).toBe(8000)
    expect(applyRun(again, back)).toBe('invalid')
    expect(again.all('priceRun').map(r => r.id)).toEqual([run.id,'UNDO-'+run.id])
  })
  it('refuses a missing line, a forged amount, or a changed preview at commit', () => {
    const {box,plan} = open(), {run} = plan()
    let step: Change[] = []
    box.heed(changes => { step = changes },true)
    applyRun(box,run)
    const clean = open().box
    expect(wrongBatch(clean,step.slice(0,-1))).toBe(true)
    const last = step[2]!.now as Row
    expect(wrongBatch(clean,[...step.slice(0,-1),{...step[2]!,now:{...last,values:{...last.values,web:99}}}])).toBe(true)
    clean.patch('row','A',{values:{price:110}})
    expect(conflict(clean,run)).toBe('moved')
  })
  it('does not touch any other row after a later edit, a rule change, or a higher floor', () => {
    const {box,plan} = open(), {run} = plan(), back = reverse(run,'me')
    applyRun(box,run)
    box.patch('row','A',{priceRule:{floor:8500}})
    expect(applyRun(box,back)).toBe('floor')
    box.patch('row','A',{priceRule:undefined})
    box.patch('table','t',{sell:{...table.sell!,channels:[{id:'web',field:'web',name:'Web',less:15}]}})
    expect(applyRun(box,back)).toBe('moved')
    box.patch('table','t',{sell:table.sell})
    const one = box.one('row','A')!
    const edited = unseal(box,one,{...one, values:{...one.values,web:95}})
    expect(edited.priceSign).toBeUndefined()
    box.put('row',{...edited,values:one.values})
    expect(applyRun(box,back)).toBe('moved')
    expect(box.one('row','B')!.values.web).toBe(95)
    expect(box.all('priceRun')).toHaveLength(1)
  })
})

it('identifies a held row by product name when there is no code', () => {
  const { box } = open(), all = thingsOf(box)
  const one = all[0]!
  expect(preview(box,all,'web',[{ one,code:'' }],'Review',false,() => true).held[0]?.code).toBe(one.name)
})

it('keeps one whole price change and one whole reversal across server restarts', async () => {
  const { box,plan } = open(), { run } = plan()
  const folder = mkdtempSync(join(tmpdir(),'price-run-'))
  const first = () => ({ ...bare(),table:[table],row:box.all('row') })
  let server = await serve({ keep:sqliteKeep(folder),first })
  try {
    let edits: Change[] = []
    box.heed(changes => { edits = changes },true)
    applyRun(box,run)
    await expect(server.write('me',edits.slice(0,-1))).rejects.toThrow()
    expect(server.box.all('priceRun')).toEqual([])
    await server.write('me',edits)
    await server.write('me',edits)
    expect(server.box.all('priceRun')).toHaveLength(1)
    await server.close()
    server = await serve({ keep:sqliteKeep(folder),first })
    expect(server.box.one('row','B')?.values.web).toBe(95)
    applyRun(box,reverse(server.box.one('priceRun',run.id)!,'me'))
    await server.write('me',edits)
    expect(server.box.all('priceRun')).toHaveLength(2)
    expect(server.box.one('row','A')?.values.web).toBeUndefined()
    expect(server.box.one('row','B')?.values.web).toBeUndefined()
  } finally {
    await server.close()
    rmSync(folder,{ recursive:true,force:true })
  }
})
