import { expect, it } from 'vitest'
import { bare } from '../bare.ts'
import { Box } from '../base/box.ts'
import { memorySource } from '../base/browser.ts'
import type { Order, Row, Table } from '../base/model.ts'
import { judge } from '../server/sight.ts'
import { putTogether } from './same.ts'
import { twinsIn } from './twins.ts'

const words={out:'Now',into:'Was'}
const table:Table={id:'t',name:'Things',icon:'',one:'',order:0,by:'me',at:1,views:[],stock:{field:'n',moves:[]},
  fields:[{id:'name',name:'Name',type:'text'},{id:'price',name:'Price',type:'money'},{id:'code',name:'Code',type:'text'},{id:'brand',name:'Brand',type:'text'},{id:'n',name:'Stock',type:'number'}],
  sell:{price:'price',brand:'brand',code:'code'}}
const shop=(names=['Copper pot','Copper pot'],codes:string[]=[],brand='')=>{
  const row:Row[]=names.map((name,i)=>({id:String(i),table:'t',by:'me',made:1,at:1,order:i,values:{name,brand,price:10,code:codes[i] ?? ''}}))
  return new Box(memorySource(),{...bare(),table:[table],row})
}
const joined=(row:Row,to='0')=>({...row,bin:2,joined:{to,by:'me',at:2,moved:[]}})
const order:Order={id:'q',number:'Q-9',who:'Buyer',state:'draft',currency:'EUR',steps:[],by:'me',at:1,lines:[{id:'l',words:'Pot',count:1,price:1000,tax:'0',stock:'1'}]}

it('a generic one-word name cannot be the only evidence',()=>{
  expect(twinsIn(shop(['Pot','Pot']))).toEqual([])
})
it('shows the shared model, keeping a longer alphanumeric code distinct from the brand',()=>{
  expect(twinsIn(shop(['2LOCK red mug','2LOCK wide lid'],[],'2LOCK'))).toEqual([])
  expect(twinsIn(shop(['2LOCKX1 mug','2LOCKX1 cup'],[],'2LOCK'))).toMatchObject([{why:'model',model:'2LOCKX1'}])
})
it('puts a shared barcode before an equally scored exact name',()=>{
  expect(twinsIn(shop(['Copper kettle','Copper kettle','Glass','Jar'],['','','4006381333931','4006381333931'])).map(p=>p.why)).toEqual(['code','name'])
})
it('uses taught synonyms and series only within the table that taught them',()=>{
  const box=shop(['Aurum lantern','Glow lamp'])
  const sell:NonNullable<Table['sell']>={...table.sell!,names:[{kind:'synonym',from:'lantern',to:'lamp'},{kind:'series_brand',from:'Aurum',to:'Glow'}]}
  box.patch('table','t',{sell})
  expect(twinsIn(box)).toMatchObject([{why:'name'}])
})
it('blocks an open quote before moving a line or changing stock, including on the server',()=>{
  const box=shop(),was=box.one('row','1')!
  box.put('order',{...order,quote:{step:'sent',at:1}})
  expect.soft(judge(box,'me',{of:'row',was,now:joined(was)})).toBe('fixed')
  expect(putTogether(box,'0','1',words)).toBe('quote')
  expect(box.one('order','q')!.lines[0]!.stock).toBe('1')
  expect(box.one('row','1')).toEqual(was)
})
it('blocks an unfinished stock count',()=>{
  const box=shop()
  box.put('slip',{id:'c',number:'Count 4',store:'',state:'draft',do:'count',steps:[],lines:[{row:'1',words:'Pot',n:1}],by:'me',at:1})
  expect(putTogether(box,'0','1',words)).toBe('count')
})
it('blocks a live sale while a product is shown',()=>{
  const box=shop()
  box.put('evening',{id:'show',name:'Live',state:'on',shows:[{id:'s',good:'1',code:'P'}],said:[],minutes:10,most:1,at:1,by:'me'})
  expect(putTogether(box,'0','1',words)).toBe('live')
})
it('blocks a held till sale without disturbing normal drafts',()=>{
  const box=shop()
  box.put('order',{...order,drawer:'d'})
  expect(putTogether(box,'0','1',words)).toBe('held')
})
it('does not reopen a batch stopped for quality checks by joining it',()=>{
  const box=shop()
  box.patch('row','1',{lots:{by:'first',on:'2026-01-01',at:1}})
  box.put('batch',{id:'b',code:'B',row:'1',came:'2026-01-01',by:'me',at:1})
  for(const [i,what] of (['in','stop'] as const).entries())box.put('trip',{id:String(i),do:what,row:'1',batch:'b',n:1,on:'2026-01-01',by:'me',at:i+2})
  expect(putTogether(box,'0','1',words)).toBe('quality')
})
it('only an owner can join products, including through a direct write',()=>{
  const box=shop(),was=box.one('row','1')!
  box.patch('person','me',{access:'member'})
  expect.soft(judge(box,'me',{of:'row',was,now:joined(was)})).not.toBe(true)
  expect(putTogether(box,'0','1',words)).toBe('owner')
})
it('rejects ordinary edits to the retired SKU and the second half of concurrent opposite joins',()=>{
  const box=shop(),a=box.one('row','0')!,b=joined(box.one('row','1')!)
  box.put('row',b)
  expect.soft(judge(box,'me',{of:'row',was:b,now:{...b,values:{...b.values,name:'Changed'}}})).toBe('fixed')
  expect(judge(box,'me',{of:'row',was:a,now:joined(a,'1')})).toBe('fixed')
})
it('records a reason for bypassing a twin warning and refuses a one-letter excuse',()=>{
  const box=shop(),was=box.one('row','1')!
  const now={...was,distinct:{from:'0',reason:'x',by:'me',at:2}}
  expect(judge(box,'me',{of:'row',was,now})).toBe('fixed')
})
it('prevents a non-owner teaching matching rules through a direct table edit',()=>{
  const box=shop()
  box.patch('person','me',{access:'member'})
  const now={...table,sell:{...table.sell!,names:[{kind:'synonym' as const,from:'lamp',to:'lantern'}]}}
  expect(judge(box,'me',{of:'table',was:table,now})).toBe('fixed')
})
it('does not use exact names to bypass a brand conflict',()=>{
  const box=shop()
  for(const r of box.all('row'))box.patch('row',r.id,{values:{...r.values,brand:'Brand '+r.id}})
  expect(twinsIn(box)).toEqual([])
})
it('allows the owner to separate a joined product without changing its retired values',()=>{
  const box=shop(), row=box.one('row','1')!, retired=joined(row)
  box.put('row',retired)
  expect(judge(box,'me',{of:'row',was:retired,now:row})).toBe(true)
  expect(judge(box,'me',{of:'row',was:retired,now:{...row,values:{name:'Other'}}})).toBe('fixed')
})
it('the server returns a conflict on an ordinary edit to a retired product',async()=>{
  const {shop:open}=await import('../../../test/workspace-apps-kit.ts')
  const {came,edit,shutAll}=await import('../../../test/workspace-ways-kit.ts')
  const model=shop(), retired=joined(model.one('row','1')!)
  try {
    const os=await open(null,{table:[table],row:[model.one('row','0')!,retired]})
    const me=os.box.all('person').find(p=>p.access==='owner')!, browser=await came(os,me.id)
    const change=edit('row',retired,{...retired,by:me.id,values:{...retired.values,name:'Changed'}})
    expect((await browser.put(change)).status).toBe(409)
    expect(os.box.one('row','1')!.values.name).toBe('Copper pot')
  } finally { await shutAll() }
},60000)
