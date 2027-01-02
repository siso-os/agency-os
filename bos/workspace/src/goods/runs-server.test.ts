import { afterEach, expect, it } from 'vitest'
import { Box } from '../base/box.ts'
import { memorySource } from '../base/browser.ts'
import type { Change, Held, Row, Table } from '../base/model.ts'
import { fillIn } from './many.ts'
import { catalogue, takeBack } from './runs.ts'
import { draftOf } from '../roles/ready.ts'
import { came, open, shutAll, team } from '../../../test/workspace-ways-kit.ts'

afterEach(shutAll)
const table:Table = {id:'stock',name:'Products',one:'Product',icon:'',order:1,by:'ann',at:1,views:[],
  fields:[{id:'name',type:'text',name:'Name'},{id:'brand',type:'text',name:'Brand'},{id:'price',type:'money',name:'Price'}],
  sell:{price:'price',brand:'brand'}}
const row:Row[] = ['pen','pencil'].map((id,order)=>({id,order,table:table.id,at:1,by:'ann',made:1,values:{name:id,brand:'Old'}}))
it('accepts a product editor over HTTP, denies a read-only colleague and refuses a stale inverse',async()=>{
  const first = ():Held => ({...team(),table:[table],row})
  const os = await open(undefined,{first}), box = new Box(memorySource(),first())
  for (const [id,change] of [['bob',true],['cy',false]] as const) {
    os.box.put('role',{...draftOf(os.box,'warehouse',false),id,order:1,by:'ann',at:1,tables:{stock:{sees:'all',change,add:change,drop:change}}})
    os.box.patch('person',id,{roles:[id]})
  }
  await os.box.settled()
  const editor = await came(os,'bob'), reader = await came(os,'cy')
  const steps:Change[][] = []
  box.me='bob'
  box.heed(step=>steps.push(step),true)
  fillIn(box,row.map(r=>({id:r.id,field:'brand',typed:'New'})),'USD',true)
  const edit = steps[0]!
  expect((await reader.put(...edit)).status).toBeGreaterThanOrEqual(400)
  expect((await editor.put(...edit.filter(c=>c.of==='productRun'))).status).toBe(409)
  expect(await editor.put(...edit)).toMatchObject({status:200})
  const id = catalogue(box)[0]!.id
  expect(takeBack(box,id,['pen'])).toBe(1)
  expect((await reader.put(...steps[1]!)).status).toBeGreaterThanOrEqual(400)
  expect(await editor.put(...steps[1]!)).toMatchObject({status:200})
  expect(os.box.one('row','pen')!.values.brand).toBe('Old')
  expect(takeBack(box,id)).toBe(1)
  os.box.patch('row','pencil',{values:{name:'pencil',brand:'Later'}})
  await os.box.settled()
  expect((await editor.put(...steps[2]!)).status).toBeGreaterThanOrEqual(400)
  expect(os.box.one('row','pencil')!.values.brand).toBe('Later')
})

import { thingsOf } from './list.ts'
import { planSplit, splitProduct } from './split.ts'
const variants:Table={...table,fields:[...table.fields,...['code','family','size'].map(id=>({id,type:'text' as const,name:id}))],
  sell:{...table.sell!,code:'code',family:'family',options:['size']}}
async function shop() {
  const first=():Held=>({...team(),table:[variants],row})
  const os=await open(undefined,{first}), box=new Box(memorySource(),first())
  for(const [id,change] of [['bob',true],['cy',false]] as const) {
    os.box.put('role',{...draftOf(os.box,'warehouse',false),id,order:1,by:'ann',at:1,tables:{stock:{sees:'all',change,add:change,drop:change}}})
    os.box.patch('person',id,{roles:[id]})
  }
  await os.box.settled()
  const editor=await came(os,'bob'), reader=await came(os,'cy'), steps:Change[][]=[]
  box.put('role',os.box.one('role','bob')!)
  box.patch('person','bob',{roles:['bob']})
  box.me='bob'
  box.heed(step=>steps.push(step),true)
  return {os,box,editor,reader,steps}
}
it('checks split permissions, code collisions and dependent rows against the live shop',async()=>{
  const {os,box,editor,reader,steps}=await shop(), deputy=(on:boolean)=>{for(const b of [os.box,box]) b.patch('role','bob',{deputy:on})}
  // Whoever may change products is not yet somebody who may make several out of one.
  expect(splitProduct(box,planSplit(thingsOf(box),'pen','size',[['S'],['M','P2']],0))).toBe(false)
  deputy(true)
  steps.length=0
  expect(splitProduct(box,planSplit(thingsOf(box),'pen','size',[['S'],['M','P2']],0))).toBe(true)
  expect((await reader.put(...steps[0]!)).status).toBeGreaterThanOrEqual(400)
  os.box.patch('role','bob',{deputy:false})
  await os.box.settled()
  expect((await editor.put(...steps[0]!)).status).toBeGreaterThanOrEqual(400)
  os.box.patch('role','bob',{deputy:true})
  os.box.patch('row','pencil',{values:{name:'Pencil',code:'p2'}})
  await os.box.settled()
  expect((await editor.put(...steps[0]!)).status).toBe(409)
  os.box.patch('row','pencil',{values:{name:'Pencil',code:'P3'}})
  await os.box.settled()
  expect(await editor.put(...steps[0]!)).toMatchObject({status:200})
  const made=thingsOf(box).find(o=>o.code==='P2')!
  os.box.patch('row','pencil',{values:{name:'Pencil',link:[made.id]}})
  await os.box.settled()
  expect(takeBack(box,catalogue(box)[0]!.id,['pen'])).toBe(1)
  expect((await editor.put(...steps[1]!)).status).toBe(409)
  expect(os.box.one('row','pen')!.values.size).toBe('S')
})

import { axesOf, gather, removeVariant } from './kinds.ts'
it('allows a product editor to group, remove and restore but refuses a reader over HTTP',async()=>{
  const {os,box,editor,reader,steps}=await shop(), all=thingsOf(box)
  gather(box,all,all,axesOf(variants)[0]!,{pen:'Medium',pencil:'Fine'})
  expect((await reader.put(...steps[0]!)).status).toBeGreaterThanOrEqual(400)
  expect((await editor.put(...steps[0]!)).status).toBe(200)
  expect(removeVariant(box,'pen')).toBe(true)
  expect((await reader.put(...steps[1]!)).status).toBeGreaterThanOrEqual(400)
  expect((await editor.put(...steps[1]!)).status).toBe(200)
  expect(os.box.one('row','pen')!.values.family).toBeUndefined()
  expect(takeBack(box,catalogue(box).find(r=>r.kind==='ungroup')!.id)).toBe(1)
  expect((await editor.put(...steps[2]!)).status).toBe(200)
  expect(os.box.one('row','pen')!.values.family).toBe(os.box.one('row','pencil')!.values.family)
})
