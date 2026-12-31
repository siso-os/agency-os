import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { openLists } from '../workspace/src/server/lists.ts'
import type { KeptFile } from '../workspace/src/server/sql.ts'
import { CHUNK, MAX_FILE, transfer, type Send } from '../workspace/src/supply/archive.ts'
import { fileRequests } from '../workspace/src/supply/archive-api.ts'
import type { SupplyMap } from '../workspace/src/supply/kinds.ts'
import { letAllIn } from './supply-fixture.ts'

const map: SupplyMap = {code:'Code',name:'Name',price:'Price',note:'Other'}
const csv = 'Code;Name;Price;Other\r\n1;Cup;20;35\r\n2;Pot;15;17\r\n3;Jug;10;14\r\n'
function setup() {
  const box = new Box(memorySource(),bare())
  box.put('supply',{id:'test',seller:'row',currency:'USD',way:'file',name:'Prices',at:1,by:'me',lines:[],reads:[],changes:[]})
  const store = new Map<string,KeptFile>()
  const keep = { file: async (id:string) => store.get(id) ?? null, putFile: async (id:string,file:KeptFile) => { store.set(id,file) } }
  const call = fileRequests(box,keep,()=>true)
  const one = ()=>box.one('supply','test')!
  const send: Send = (body)=>call('me',{ source:'test',previous:one().reads.at(-1)?.id,...body })
  const run = async (action: string, more: object = {})=>{
    const file = one().originals?.at(-1)?.id
    const version = ['map','reread'].includes(action) ? (await (await send({action:'columns',file})).json()).version : undefined
    return send({ action, file,version,...more })
  }
  const upload = async (text: string) => {
    const token = await transfer(send,new File([text],'quarter.csv',{ type:'text/csv' }))
    return run('commit',{token,map,scales:{price:1},tab:'quarter'})
  }
  return { box,one,run,call,send,store,upload,keep }
}
describe('original supplier files',()=>{
  it('keeps bytes once, maps without applying and runs the corrected list once',async ()=>{
    const {box,one,run,upload,store} = setup()
    expect((await upload(csv)).status).toBe(200)
    letAllIn(box)
    expect((await upload(csv)).status).toBe(200)
    const fileId = one().originals![0]!.id
    expect(store.size).toBe(1)
    expect(one().originals).toHaveLength(1)
    const { columns,version } = await (await run('columns')).json()
    expect(columns[3]).toEqual({index:3,header:'Other',samples:['35','17','14']})
    expect((await run('map',{map:{...map,sell:'Other'},scales:{}})).status).toBe(422)
    expect((await run('map',{map:{code:'Code',name:'Name',price:'Other'},scales:{price:1}})).status).toBe(200)
    expect((await run('reread',{version})).status).toBe(409)
    expect((await run('map',{version,map,scales:{price:1}})).status).toBe(409)
    expect(one().lines[1]!.price).toBe(1500)
    expect((await run('reread')).ok).toBe(true)
    expect(one().lines[1]!.price).toBe(1700)
    expect(one().lines[0]!.price).toBe(2000)
    expect(one().heldPriceCount).toBe(2)
    expect(one().reads.every(r=>r.fileId===fileId)).toBe(true)
    expect(await (await run('reread')).json()).toEqual({skipped:true})
    expect(one().reads).toHaveLength(3)
    expect(await (await run('download')).text()).toBe(csv)
    expect(one().fileEvent?.kind).toBe('supply_file_downloaded')
  })
  it('keeps a delivered attachment and links repeated deliveries to one blob',async ()=>{
    const {box,one,run,keep,store} = setup(), key = 'x'.repeat(24)
    box.patch('supply','test',{daily:true,drop:key})
    const {drop} = openLists({box,keep,reach:undefined,inTurn:fn=>fn()})
    const form = new FormData()
    form.append('sheet',new File([csv],'mail.csv',{ type:'text/csv' }))
    for (let i=0;i<2;i++) {
      const request = new Request('https://example.org/',{method:'POST',body:form})
      expect(await drop(request,key,async r=>new Uint8Array(await r.arrayBuffer()))).toBe(202)
    }
    expect(store.size).toBe(1)
    expect(one().originals).toMatchObject([{name:'mail.csv',by:'server'}])
    expect(one().reads.map(r=>r.fileId)).toEqual([one().originals![0]!.id,one().originals![0]!.id])
    expect(await (await run('download')).text()).toBe(csv)
  })
  it('diffs stored inputs, including prices that have not been accepted',async ()=>{
    const {upload,one,run} = setup()
    await upload(csv)
    const file = one().originals![0]!.id
    await upload('Code;Name;Price;Other\n1;Cup;42;9\n2;Pot;13;11\n4;Tin;35;7')
    expect(await (await run('diff',{file,other:one().originals![1]!.id})).json()).toMatchObject({counts:{added:1,removed:1,priceUp:1,priceDown:1}})
  })
  it('enforces the byte cap, chunk offsets and ownership and never exposes samples or bytes to cost-blind staff',async ()=>{
    const {box,call,run,send,upload,one} = setup()
    box.put('table',{...box.all('table')[0]!,stock:{field:'count',moves:[]}})
    box.put('role',{...draftOf(box,'warehouse',false),id:'stock',order:1,by:'me',at:1})
    box.put('person',{...box.one('person','me')!,id:'helper',roles:['stock'],access:'member'})
    expect((await run('start',{size:MAX_FILE+1})).status).toBe(413)
    const token = await transfer(send,new File([new Uint8Array(CHUNK+1)],'big.csv'))
    expect((await call('helper',{action:'commit',token,source:'test'})).status).toBe(403)
    expect((await run('chunk',{token,data:'YQ==',offset:0})).status).toBe(409)
    await upload(csv)
    for (const action of ['columns','download','diff','reread','map']) expect((await call('helper',{action,file:one().originals![0]!.id,source:'test'})).status).toBe(403)
  })
})
