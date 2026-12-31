import { afterEach, expect, it } from 'vitest'
import { AT, ON, shop } from '../../../test/workspace-apps-kit.ts'
import { came, shutAll } from '../../../test/workspace-ways-kit.ts'
import { shelf } from './offers.test.ts'
import { postSpecs } from './spec-write.ts'
import { decide, undoOffers } from './offers.ts'

afterEach(shutAll)
const product=(sku:string)=>({sku,ref:'PDF page 3',facts:{power:{value:1.8,unit:'kW'},price:120,brand:'new',fee:'10',cover:null}})
it('a write_specs key submits attributed proposals only, without account-wide or automatic product writes',async()=>{
  const fixture=shelf(2),os=await shop(ON,{table:fixture.all('table'),row:fixture.all('row')})
  const owner=os.box.all('person').find(p=>p.access==='owner')!,user=await came(os,owner.id)
  const grant=await user.say<{key:string;id:string}>('POST','/api/apps',{what:'write_specs',name:'Facts'})
  expect(grant.status).toBe(200)
  const send=(key:string,path='/goods/specs',dry_run=false)=>os.fetch(new Request(AT+path,{method:'POST',headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify({dry_run,products:[product('L000'),product('L001')]})}),'10.7.7.7')
  const other=await user.say<{key:string}>('POST','/api/apps',{what:'goods',name:'Photos'})
  expect((await send(other.key)).status).toBe(403)
  expect((await send(grant.key,'/mcp')).status).toBe(403)
  expect(await (await send(grant.key,undefined,true)).json()).toMatchObject({dry_run:true,proposed:2,skipped:8})
  expect(os.box.all('factOffer')).toHaveLength(0)
  const result=await send(grant.key)
  expect(result.status).toBe(200)
  expect(await result.json()).toMatchObject({proposed:2,skipped:8})
  const proposals=os.box.all('factOffer')
  expect(proposals).toHaveLength(2)
  expect(proposals[0]).toMatchObject({source:'external',submitted:{key:grant.id},by:owner.id,value:1800})
  expect(os.box.one('row','0')!.values.power).toBeUndefined()
  expect(await (await send(grant.key)).json()).toMatchObject({proposed:0})
  await user.say('DELETE','/api/apps/'+grant.id)
  expect((await send(grant.key)).status).toBe(403)
},60000)
it('takes up to 500 distinct products, preserving later edits after human batch review',async()=>{
  const box=shelf(500),products=box.all('row').map(r=>product(String(r.values.code)))
  expect((await postSpecs(box,'grant',{products:[...products,product('L501')]})).status).toBe(400)
  expect((await postSpecs(box,'grant',{products:[products[0],products[0]]})).status).toBe(400)
  expect(await (await postSpecs(box,'grant',{products})).json()).toMatchObject({proposed:500})
  const pending=box.all('factOffer'), batch=pending[0]!.submitted!.batch
  decide(box,pending.slice(0,100).map(o=>o.id),'accepted')
  decide(box,pending.slice(100).map(o=>o.id),'accepted')
  box.patch('row','1',{values:{...box.one('row','1')!.values,power:2000}})
  expect(undoOffers(box,batch,true)).toEqual({restored:499,kept:1})
  expect(box.one('row','1')!.values.power).toBe(2000)
  expect((await (await postSpecs(box,'grant',{products:[product('L001')]})).json())).toMatchObject({proposed:0})
},30000)
