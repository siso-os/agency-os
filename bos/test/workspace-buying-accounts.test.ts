import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { bare } from '../workspace/src/bare.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { openSeal } from '../workspace/src/server/seal.ts'
import { recent } from '../workspace/src/buying/accounts.ts'
import { bankRequest } from '../workspace/src/buying/account-api.ts'
import { writes } from '../workspace/src/buying/server.ts'

function setup() {
  const box = new Box(memorySource(),bare()), data = new Map<string,string>()
  const keep = { secrets: { get: async (key: string) => data.get(key) ?? null, put: async (key: string,value: string) => { data.set(key,value) }, list: async () => [], take: async () => null } }
  const seal = openSeal('test-only'.repeat(5))
  const seller = 'supplier-row'
  box.put('row',{id:seller,table:box.all('table')[0]!.id,order:1,by:box.me,at:1,made:1,values:{}})
  box.put('role',{...draftOf(box,'accounts',false),id:'finance',order:1,by:box.me,at:1})
  box.put('person',{...box.one('person',box.me)!,id:'books',access:'member',roles:['finance']})
  box.put('person',{...box.one('person',box.me)!,id:'stock',access:'member'})
  const bank = () => box.one('supplierBank',seller)!
  const send = (input: object, who = 'books') => bankRequest(box,who,keep,seal,{seller,revision:bank()?.revision ?? '',...input})
  const save = (number:string,id?:string) => send({action:'save',details:{bank:'Test bank',number,holder:'Test holder'},id})
  return {box,bank,send,save,data}
}
describe('supplier payment instructions', () => {
  it('protects account data, stamps an edit with server time and alerts the other owners using only four digits',async () => {
    const {box,bank,send,save,data} = setup()
    expect((await send({action:'save'},'stock')).status).toBe(403)
    expect((await save('00111111')).status).toBe(200)
    const id = bank().primary!
    expect(id).toBeTruthy()
    expect(recent(bank())).toBeUndefined()
    expect((await save('00222222',id)).status).toBe(200)
    expect(recent(bank())).toBe(0)
    expect(recent(bank(),bank().at+30*86400000)).toBeUndefined()
    expect((await send({action:'read',id},'stock')).status).toBe(403)
    expect(await (await send({action:'read',id})).json()).toMatchObject({number:'00222222'})
    expect(box.all('notice').at(-1)).toMatchObject({to:box.me,by:'books',words:expect.stringContaining('2222')})
    expect(JSON.stringify([bank(),box.all('notice'),...data.values()])).not.toContain('00222222')
    expect((await send({action:'toggle',id,revision:''})).status).toBe(409)
    expect(writes.supplierBank!({} as never)).toBe('server')
  })
  it('enforces uniqueness, one active default and reversible deactivation',async () => {
    const {bank,send,save} = setup()
    await save('00000001')
    const first = bank().primary!
    expect((await save('0000-0001')).status).toBe(409)
    await save('00000002')
    const second = bank().accounts[1]!.id
    expect(recent(bank())).toBe(0)
    expect((await send({action:'toggle',id:first})).status).toBe(409)
    await send({action:'default',id:second})
    await send({action:'toggle',id:first})
    expect(bank().primary).toBe(second)
    expect(bank().accounts[0]?.active).toBe(false)
    expect((await send({action:'default',id:first})).status).toBe(422)
    await send({action:'toggle',id:first})
    expect(bank().accounts[0]?.active).toBe(true)
    await send({action:'days',days:7})
    expect(recent(bank(),bank().at+7*86400000)).toBeUndefined()
  })
})
