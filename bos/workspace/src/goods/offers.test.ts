import { expect, it } from 'vitest'
import { bare } from '../bare.ts'
import { Box } from '../base/box.ts'
import { memorySource } from '../base/browser.ts'
import type { Change, Row, Table } from '../base/model.ts'
import { judge, sees } from '../server/sight.ts'
import { validOfferBatch, validReport } from './offer-guard.ts'
import { decide, gtin, propose, ranked, undoOffers, type Evidence } from './offers.ts'

export const shelf = (n = 2) => {
  const table: Table = { id:'t',name:'Goods',icon:'',one:'',order:0,by:'me',at:1,views:[],
    fields:[{id:'name',name:'Name',type:'text'},{id:'price',name:'Price',type:'money'},{id:'brand',name:'Brand',type:'text'},{id:'code',name:'Code',type:'text'},{id:'power',name:'Power',type:'number',fact:{unit:'W'}},{id:'cover',name:'Warranty',type:'text'},{id:'fee',name:'Supplier cost',type:'text'}],
    sell:{price:'price',code:'code',brand:'brand',facts:['power','cover','fee']}}
  const row: Row[] = Array.from({length:n},(_,i)=>({ id:String(i),table:'t',order:i,by:'me',at:1,made:1,values:{name:'Light '+i,code:'L'+String(i).padStart(3,'0'),price:19,brand:'Lights'} }))
  return new Box(memorySource(),{...bare(),table:[table],row})
}
const evidence: Evidence = {row:'0',field:'power',source:'supplier',ref:'Sheet A',value:'1.8 kW'}
it('ranks independent evidence, deduplicates and remembers a refusal across runs',()=>{
  const box = shelf()
  const offers = propose(box,[evidence,evidence,{...evidence,source:'brand'},{...evidence,source:'web'},{...evidence,source:'rival'}])
  expect(ranked(offers).map(o=>[o.source,o.confidence])).toEqual([['supplier',50],['brand',45],['web',35]])
  decide(box,[offers[0]!.id],'refused')
  expect(propose(box,[evidence])).toHaveLength(0)
  expect(decide(box,[offers[0]!.id],'accepted').applied).toHaveLength(0)
  expect(box.one('row','0')!.values.power).toBeUndefined()
})
it('protects human edits before and after acceptance and retains permanent provenance',()=>{
  const box=shelf(3), offers=propose(box,['0','1','2'].map(row=>({...evidence,row})))
  const put = (id:string) => box.patch('row',id,{values:{...box.one('row',id)!.values,power:2000}})
  put('2')
  const run = decide(box,offers.map(o=>o.id),'accepted')
  expect(run.skipped.map(o=>o.row)).toEqual(['2'])
  expect(box.one('row','0')!.values.power).toBe(1800)
  put('1')
  expect(undoOffers(box,run.batch)).toEqual({restored:1,kept:1})
  expect(box.all('row').map(r=>r.values.power)).toEqual([undefined,2000,2000])
  expect(undoOffers(box,run.batch)).toEqual({restored:0,kept:0})
  expect(box.one('factOffer',offers[0]!.id)).toMatchObject({ref:'Sheet A',value:1800,decision:{state:'accepted',by:'me'},undo:{kept:false}})
})
it('checks GTIN length, restricted circulation and digits without inferring an origin',()=>{
  for(const code of ['96385074','036000291452','4006381333931','10012345678902']) expect(gtin(code),code).toBe(true)
  for(const code of ['4006381333932','2001234567891','20000004','0200000000004','0400000000008','1234','A4006381333931']) expect(gtin(code),code).toBe(false)
})
it('rejects protected, invalid and unconfirmed facts and denies agent decisions or forged evidence',()=>{
  const box=shelf(), row=box.one('row','0')!
  box.put('person',{...box.one('person','me')!,id:'bot',agent:true})
  expect(propose(box,['price','fee','brand','code','group','stock'].map(field=>({...evidence,field,value:'2001234567891'})))).toHaveLength(0)
  expect(propose(box,[{...evidence,value:'9 L'},{...evidence,value:'$7',field:'cover'}])).toHaveLength(0)
  const [o]=propose(box,[evidence]), decision={by:'me',at:Date.now(),batch:'one',state:'accepted' as const}
  const edit = {of:'factOffer' as const,was:o!,now:{...o!,decision}}
  expect(judge(box,'me',edit)).toBe(true)
  expect(judge(box,'me',{...edit,app:'app'})).not.toBe(true)
  expect(judge(box,'me',{...edit,now:{...edit.now,ref:'fake'}})).toBe('fixed')
  const change: Change = {...edit,id:'c',item:o!.id,by:'me',at:1}
  expect(validOfferBatch(box,[change])).toBe(false)
  const changes: Change[] = [change,{...change,of:'row',item:row.id,was:row,now:{...row,values:{...row.values,power:1800}}}]
  expect(validOfferBatch(box,changes)).toBe(true)
  box.patch('row',row.id,{values:{...row.values,power:2500}})
  expect(validOfferBatch(box,changes)).toBe(false)
  expect(judge(box,'me',edit)).toBe('fixed')
  expect(sees(box,'me','factOffer',o!)).toBe(true)
})
it('keeps contact details and repeated reports out of the owner inbox',()=>{
  const box=shelf(), draft={id:'s',by:'me',page:'#/goods/0/field:power',words:'Check the package'}
  expect(validReport(box,draft)).toBe(true)
  for (const words of ['no','a@b.net','+1 555 0100','a'.repeat(301)]) expect(validReport(box,{...draft,words})).toBe(false)
  box.put('snag',{...draft,how:'said',state:'new',at:1})
  expect(validReport(box,{...draft,id:'s2'})).toBe(false)
})
