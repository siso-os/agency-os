import { expect, it } from 'vitest'
import { shelf } from './offers.test.ts'
import { thingsOf, canSell } from './list.ts'
import { giveAxes } from './kinds.ts'
import { catalogue, takeBack } from './runs.ts'
import { shortOf } from './colours.ts'
import { planSplit, splitProduct, awaitingPrice } from './split.ts'
import type { Change } from '../base/model.ts'
import { validReceipts } from './receipt-guard.ts'

function setup() {
  const box=shelf(3)
  giveAxes(box,box.one('table','t')!,['Size'],'Family')
  box.patch('row','0',{values:{...box.one('row','0')!.values,name:'Shirt red / blue',stock:7},priceSign:{field:'price',id:'prior',large:false}})
  const axis=box.one('table','t')!.sell!.options![0]!
  return {box,axis}
}
const list=[['Small','L001'],['Medium'],['Large','NEW']]
it('previews without writing, preserves the chosen identity, matches and leaves new variants awaiting a price',()=>{
  const {box,axis}=setup(), all=thingsOf(box)
  expect(shortOf(box,all).map(s=>[s.one.id,s.found.colours,s.found.doubt])).toEqual([['0',['Red','Blue'],'loose']])
  const proposal=planSplit(all,'0',axis,list,1)
  expect(proposal.lines.map(l=>l.action)).toEqual(['match','keep','create'])
  expect(box.all('productRun')).toHaveLength(0)
  expect(splitProduct(box,proposal)).toBe(true)
  expect(box.one('row','0')).toMatchObject({priceSign:{id:'prior'},values:{price:19,code:'L000',stock:7,[axis]:'Medium'}})
  expect(box.one('row','1')!.values).toMatchObject({name:'Light 1',code:'L001',price:19,[axis]:'Small'})
  const fresh=awaitingPrice(box,thingsOf(box))
  expect(fresh.map(o=>o.code)).toEqual(['NEW'])
  expect(canSell(fresh[0]!)).toBe(false)
  expect(fresh[0]!.row.values.stock).toBeUndefined()
  expect(box.undo()).not.toBe('done')
  const run=catalogue(box)[0]!
  expect(takeBack(box,run.id)).toBe(3)
  expect(thingsOf(box)).toHaveLength(3)
  expect(box.one('row','0')!.values.name).toBe('Shirt red / blue')
  expect(awaitingPrice(box,thingsOf(box))).toEqual([])
})
it('rejects duplicates, ambiguous matches, missing selections and a stale preview',()=>{
  const {box,axis}=setup(), all=thingsOf(box)
  for(const rows of [[['S'],[' s ']], [['S'],['M','L000']], [['S'],['M','X'],['L','x']], [['S']]]) {
    expect(planSplit(all,'0',axis,rows,0).stop).toBeTruthy()
  }
  expect(planSplit(all,'0',axis,list,-1).stop).toBeTruthy()
  const plan=planSplit(all,'0',axis,list,1)
  box.patch('row','2',{values:{name:'Other',code:'l001'}})
  expect(planSplit(thingsOf(box),'0',axis,list,1).stop).toBeTruthy()
  expect(splitProduct(box,plan)).toBe(false)
  expect(box.all('productRun')).toHaveLength(0)
})
it('blocks the entire reversal after use, even for a selected old row and on the server',()=>{
  const {box,axis}=setup(), steps:Change[][]=[]
  box.heed(step=>steps.push(step),true)
  splitProduct(box,planSplit(thingsOf(box),'0',axis,list,1))
  const id=catalogue(box)[0]!.id, made=awaitingPrice(box,thingsOf(box))[0]!.id
  const prior=box.one('row','2')!
  box.patch('row','2',{values:{...prior.values,link:[made]}})
  expect(catalogue(box)[0]!.lines.find(l=>l.row===made)?.state).toBe('used')
  expect(takeBack(box,id,['0'])).toBe(0)
  const other=setup().box
  for(const c of steps[0]!) other.put(c.of,c.now!)
  expect(takeBack(other,id,['0'])).toBe(1)
  const back=other.one('productRun',id.slice(6))!
  const inverse=steps[0]!.filter(c=>c.of==='productRun'||c.item==='0').map(c=>({...c,was:c.now,now:c.of==='productRun'?back:other.one('row','0')!}))
  expect(validReceipts(box,inverse)).toBe(false)
})

import { axesOf, gather, gatherStops, removeVariant } from './kinds.ts'
import { variantRows } from './left.ts'
it('folds non-adjacent variants once, expands in order and leaves singletons as product rows',()=>{
  const {box,axis}=setup(), all=thingsOf(box), some=[all[0]!,all[2]!]
  gather(box,all,some,axesOf(some[0]!.table)[0]!,{'0':'S','2':'L'})
  const fresh=thingsOf(box), rows=variantRows(fresh,new Set())
  expect(rows).toHaveLength(2)
  const first=rows[0]!
  if(!('members' in first)) throw new Error('Missing group')
  expect(first.members.map(o=>o.id)).toEqual(['0','2'])
  expect(variantRows(fresh,new Set([first.key])).map(r=>'members' in r?'group':r.id)).toEqual(['group','0','2','1'])
  expect(variantRows([fresh[2]!],new Set())).toEqual([fresh[2]])
  expect(box.one('row','2')!.values[axis]).toBe('L')
})
it('groups existing singletons and removes a member without changing commercial fields, with undo',()=>{
  const {box,axis}=setup(), field=axesOf(thingsOf(box)[0]!.table)[0]!, family=box.one('table','t')!.sell!.family!
  box.patch('row','0',{values:{...box.one('row','0')!.values,[family]:'old'}})
  const all=thingsOf(box), two=all.slice(0,2), values={'0':'S','1':'L'}
  expect(gatherStops(two,field,values,all)).toBeUndefined()
  expect(gatherStops(two,field,{'0':'Đỏ','1':'do'},all)?.stop).toBe('same')
  gather(box,all,two,field,values)
  expect(gatherStops(thingsOf(box).slice(0,2),field,values,thingsOf(box))?.stop).toBe('family')
  const original=box.one('row','0')!.values
  expect(original).toMatchObject({...two[0]!.row.values,[family]:expect.any(String),[axis]:'S'})
  expect(removeVariant(box,'0')).toBe(true)
  const {[family]:_removed,...rest}=original
  expect(box.one('row','0')!.values).toEqual(rest)
  const run=catalogue(box).find(r=>r.kind==='ungroup')!
  expect(takeBack(box,run.id)).toBe(1)
  expect(box.one('row','0')!.values).toEqual(original)
})
