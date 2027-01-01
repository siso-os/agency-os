import { describe, expect, it } from 'vitest'
import { hold, takeHeld } from '../workspace/src/supply/hold.ts'
import { readInto } from '../workspace/src/supply/lists.ts'
import { compare, decide, stoppedItems } from '../workspace/src/supply/review.ts'
import type { Supply, SupplyLine } from '../workspace/src/supply/kinds.ts'
import { signed, plainly } from '../workspace/src/supply/server.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { bare } from '../workspace/src/bare.ts'
import { SECOND } from './supply-fixture.ts'

const rows = (n: number): SupplyLine[] => Array.from({ length: n }, (_, i) => ({ code: 'C' + i, name: 'Cup ' + i, price: 100, left: 9 }))
const base: Supply = { id: 'list', seller: 'factory', name: 'Cups', currency: 'EUR', way: 'file', lines: rows(100), read: 1, by: 'me', at: 1, reads: [], changes: [] }
function read(one: Supply, lines: SupplyLine[], replaceList?: boolean, prices = false) {
  return readInto(one, { lines, map: {code:'Code'}, odd: [], currency:'EUR', prices }, { by:'me', at: (one.read ?? 0) + 1, replaceList })
}
describe('a supplier update', () => {
  it('holds individual increases and decreases, even if a supplier puts the decimal point in the wrong place', () => {
    const input = rows(105)
    ;[110,130,145,70,69].forEach((price, i) => { input[i]!.price = price })
    input[2]!.left = 12
    const list = read(base,input)
    expect(list.lines).toHaveLength(105)
    expect(list.lines.slice(0,5).map(l => l.price)).toEqual([110,130,100,70,100])
    expect(list.lines[2]!.left).toBe(12)
    expect(list.heldPrices).toMatchObject([{code:'C2',now:145,status:'pending'},{code:'C4',now:69,status:'pending'},...[100,101,102,103,104].map(n => ({code:'C'+n,now:100,hold:'no-reference'}))])
    // The five new codes have no cost to compare with. A setting looser than the rule counts as the rule.
    expect(read({...base,priceHoldPct:50},input).heldPriceCount).toBe(7)
    expect(read({...base,priceHoldPct:5},input).heldPriceCount).toBe(10)
  })
  it('keeps the shelf on a partial update and remembers the first missing day only on replacement', () => {
    expect(compare(base,rows(90)).isPartialList).toBe(false)
    const list = read(base,rows(85))
    expect(list.reads.at(-1)?.replaceList).toBe(false)
    expect(list.lines).toHaveLength(100)
    expect(list.lines[99]?.seenAt).toBe(1)
    const promo = read(base,[{code:'C0',name:'Cup',price:95}],false,true)
    expect(promo.prices).toBeFalsy()
    expect(promo.lines[0]).toMatchObject({price:95,left:9,seenAt:1})
    const stopped = read(list,rows(85),true), again = read(stopped,rows(85),true)
    expect(stoppedItems(again, ()=>'ourCup',()=>false)[0]).toMatchObject({code:'C85',price:100,stoppedSince:3,askSupplier:true})
    expect(stoppedItems(again, ()=>'ourCup',()=>true)[0]?.askSupplier).toBe(false)
    expect(read(again,rows(100)).stopped).toEqual([])
  })
  it('also keeps missing codes when approving a short delivery, using prices from the server',()=>{
    const box = new Box(memorySource(),bare())
    const held = hold(base,{lines:[{code:'C1',name:'Cup',price:200}],currency:'EUR',odd:[],map:{},prices:true},[{what:'few',was:100,now:1}],{at:2,by:'server'})
    held.reads.at(-1)!.fileId = 'delivered'
    box.put('supply',{...held,held:{...held.held!,lines:[{code:'C1',name:'Cup'}]}})
    const approval = takeHeld(box,base.id)!
    expect(approval.lines).toHaveLength(100)
    const result = signed.supply!('me',held,approval,box)!
    expect(result.reads.at(-1)).toMatchObject({fileId:'delivered',replaceList:false})
    expect(result.lines[0]).toMatchObject({code:'C1',left:9,price:100})
    expect(result.heldPrices).toMatchObject([{code:'C1',now:200}])
  })
  it('settles each pending id once, supersedes old decisions, and remembers a refusal', () => {
    const input = rows(100); input[0]!.price = 200
    const list = read(base,input), ids = [list.heldPrices![0]!.id]
    const accepted = decide(list,ids,true,SECOND,4,'Asked them')
    expect(decide(accepted.next,ids,true,SECOND,5,'Asked them')).toMatchObject({done:0,skipped:1,next:{changes:[{what:'price',was:100,now:200}]}})
    const kept = decide(list,ids,false,SECOND,4,'A slip of the pen').next
    expect(read(kept,input).heldPriceCount).toBe(0)
    const latest = read(list,input)
    expect(latest.heldPrices?.[0]?.status).toBe('superseded')
    expect(decide(latest,ids,true,SECOND,6,'Asked them').done).toBe(0)
  })
  it('recomputes a forged price on the server and strips reviews for ordinary staff', () => {
    const box = new Box(memorySource(), bare({name:'Shop',currency:'EUR'}))
    const input = rows(100); input[0]!.price = 200
    const fake = { ...read(base,input), lines: input, heldPrices: [] }
    const result = signed.supply!('me',base,fake,box)!
    expect(result.lines[0]?.price).toBe(100)
    const visible = plainly.supply!(result,result,{here:box,who:'staff',me:undefined,paysFor:()=>false})
    expect(visible.heldPrices).toBeUndefined()
    expect(visible.stopped).toBeUndefined()
    expect(visible.heldPriceCount).toBe(1)
  })
  it('accepts first prices automatically when acceptFirstPrice is set, while still holding swings and currency changes', () => {
    const start: Supply = {
      ...base,
      acceptFirstPrice: true,
      lines: [
        ...rows(3),
        { code: 'UNPRICED', name: 'No cost yet', left: 2 },
        { code: 'ZERO', name: 'Zero cost', price: 0, left: 1 },
      ],
    }
    const incoming: SupplyLine[] = [
      { code: 'C0', name: 'Cup 0', price: 120, left: 9 },
      { code: 'C1', name: 'Cup 1', price: 145, left: 9 },
      { code: 'C2', name: 'Cup 2', price: 100, left: 9 },
      { code: 'UNPRICED', name: 'No cost yet', price: 250, left: 2 },
      { code: 'ZERO', name: 'Zero cost', price: 300, left: 1 },
      { code: 'NEW', name: 'Brand new', price: 500, left: 4 },
    ]
    const list = read(start, incoming)
    expect(list.acceptFirstPrice).toBe(true)
    const priceOf = (code: string) => list.lines.find(l => l.code === code)?.price
    expect(priceOf('C0')).toBe(120)
    expect(priceOf('C1')).toBe(100)
    expect(priceOf('UNPRICED')).toBe(250)
    expect(priceOf('ZERO')).toBe(300)
    expect(priceOf('NEW')).toBe(500)
    expect(list.heldPriceCount).toBe(1)
    expect(list.heldPrices).toMatchObject([{ code: 'C1', was: 100, now: 145, hold: 'price-swing', status: 'pending' }])
    // Currency change is still held even when acceptFirstPrice is true.
    const moved = readInto(start, { lines: [{ code: 'C0', name: 'Cup 0', price: 100 }], map: { code: 'Code' }, odd: [], currency: 'USD', prices: false }, { by: 'me', at: 3, replaceList: true })
    expect(moved.heldPrices).toMatchObject([{ code: 'C0', was: 100, wasCurrency: 'EUR', now: 100, currency: 'USD', hold: 'currency-changed', status: 'pending' }])
    expect(moved.lines[0]?.price).toBeUndefined()
  })
})
