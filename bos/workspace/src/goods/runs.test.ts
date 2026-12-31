import { expect, it } from 'vitest'
import { shelf } from './offers.test.ts'
import { keepHaul } from './file.ts'
import { fillIn } from './many.ts'
import { thingsOf } from './list.ts'
import { applyRun, preview, reverse } from '../prices/batch.ts'
import { decide, propose } from './offers.ts'
import { judge, sees } from '../server/sight.ts'
import { validOfferBatch } from './offer-guard.ts'
import type { Change } from '../base/model.ts'
import { catalogue, takeBack } from './runs.ts'

function filled() {
  const box = shelf(3), steps: Change[][] = []
  box.heed(step => steps.push(step), true)
  fillIn(box, ['0','1','2'].flatMap(id => ['cover','brand'].map(field => ({id,field,typed:'Oak'}))), 'USD', true)
  return {box, steps}
}
it('records one press, undoes selected products once, leaves later edits alone as a unit', () => {
  const {box,steps} = filled()
  expect(steps).toHaveLength(1)
  const [run] = catalogue(box)
  expect(run!.lines).toHaveLength(3)
  expect(run!.lines[0]!.cells).toContainEqual({field:'brand',was:'Lights',now:'Oak'})
  expect(takeBack(box,run!.id,['0'])).toBe(1)
  expect(takeBack(box,run!.id,['0'])).toBe(0)
  box.patch('row','1',{values:{...box.one('row','1')!.values,cover:'Edited'}})
  expect(takeBack(box,run!.id)).toBe(1)
  expect(box.all('row').map(r=>[r.values.brand,r.values.cover])).toEqual([['Lights',undefined],['Oak','Edited'],['Lights',undefined]])
  expect(catalogue(box)[0]!.lines.map(l=>l.state)).toEqual(['undone','changed','undone'])
})
it('validates the original cells and inverse against the server snapshot and rejects expiry', () => {
  const {box,steps} = filled(), start = shelf(3), run = catalogue(box)[0]!
  expect(validOfferBatch(start,steps[0]!)).toBe(true)
  expect(validOfferBatch(start,steps[0]!.filter(c=>c.of!=='row'))).toBe(false)
  expect(catalogue(box,run.at+604800000)).toEqual([])
  expect(takeBack(box,run.id,[],run.at+604800000)).toBe(0)
  const prior = box.all('productRun')[0]!
  expect(takeBack(box,run.id,['0'])).toBe(1)
  const before = filled().box
  before.put('productRun',prior)
  const other = {...box.one('person','me')!, id:'other',access:'guest' as const}
  before.put('person',other)
  expect(sees(before,other.id,'productRun',prior)).toBe(false)
  expect(judge(before,other.id,{of:'productRun',was:prior,now:box.one('productRun',prior.id)!})).not.toBe(true)
  expect(validOfferBatch(before,steps[1]!.filter(c=>c.of!=='row'))).toBe(false)
})
it('keeps price checks on each subset and supports a second selection', () => {
  const box = shelf(), {run} = preview(box, thingsOf(box),'price',[{code:'L000',cents:2000},{code:'L001',cents:2100}],'Review',false,()=>true)
  expect(applyRun(box,run)).toBeUndefined()
  const id = catalogue(box)[0]!.id
  expect(takeBack(box,id,['1'])).toBe(1)
  expect(box.all('row').map(r=>r.values.price)).toEqual([20,19])
  expect(takeBack(box,id)).toBe(1)
  expect(box.all('row').map(r=>r.values.price)).toEqual([19,19])
  expect(takeBack(box,id)).toBe(0)
})
it('uses the suggestion decision for each selected product', () => {
  const box = shelf()
  const offers = propose(box,['0','1'].map(row=>({row,field:'power',source:'supplier',ref:'A',value:1500})))
  decide(box,offers.map(o=>o.id),'accepted')
  expect(takeBack(box,catalogue(box)[0]!.id,['1'])).toBe(1)
  expect(box.all('row').map(r=>r.values.power)).toEqual([1500,undefined])
})
it('takes back a supplier match only while the exact decision is current', () => {
  const box = shelf(), at = Date.now()
  for (const row of ['0','1']) box.put('pair',{id:'pair s '+row,seller:'s',code:row,by:'me',at,steps:[{id:'held'+row,row,to:'held',at,by:'me',batch:'b'}]})
  const id = catalogue(box)[0]!.id
  expect(takeBack(box,id,['0'])).toBe(1)
  const pair = box.one('pair','pair s 1')!
  box.patch('pair',pair.id,{steps:[...pair.steps,{id:'later',row:'1',by:'me',to:'kept',at}]})
  expect(takeBack(box,id)).toBe(0)
  expect(box.all('pair').map(p=>p.steps.at(-1)!.to)).toEqual(['off','kept'])
})
it('groups a multi-part import and leaves its remaining products available after a partial undo',()=>{
  const box = shelf()
  for (const row of ['0','1']) keepHaul(box,{table:'t',file:'shelf.csv',with:'file-id',at:Date.now(),
    lines:[{row,was:{brand:'Old'},now:{brand:'Lights'}}]})
  const [run] = catalogue(box)
  expect(run!.lines).toHaveLength(2)
  expect(takeBack(box,run!.id,['1'])).toBe(1)
  expect(takeBack(box,run!.id,['1'])).toBe(0)
  expect(takeBack(box,run!.id)).toBe(1)
  expect(box.all('row').map(r=>r.values.brand)).toEqual(['Old','Old'])
})
it('refuses the inverse of a price batch after seven days even outside the list',()=>{
  const box=shelf()
  const {run}=preview(box,thingsOf(box),'price',[{code:'L000',cents:2000}],'Review',false,()=>true)
  run.at -= 604800001
  expect(applyRun(box,run)).toBeUndefined()
  expect(applyRun(box,reverse(run,'me'))).toBe('invalid')
})
