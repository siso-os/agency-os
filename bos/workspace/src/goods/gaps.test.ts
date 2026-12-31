import type { Change } from '../base/model.ts'
import { validOfferBatch } from './offer-guard.ts'
import { expect, it } from 'vitest'
import { readXlsx } from '../sheets-in/xlsx.ts'
import { gapBook, gapSheet, nearChoice, openGzip, newLabels, withLabels } from './gaps.ts'
import { asCsv, readFile, runFile, takeBack } from './file.ts'
import { thingsOf } from './list.ts'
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
