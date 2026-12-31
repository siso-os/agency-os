import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Rival, Row, Table } from '../workspace/src/base/model.ts'
import { defaults, goodLimits, transition, type PositionState } from '../workspace/src/prices/alerts.ts'
import { observed, priceClock } from '../workspace/src/prices/observe.ts'
import { wrongPrice } from '../workspace/src/prices/guard.ts'

const day = 86400000
const look = (prev: PositionState | undefined, time: number, low: number, sources = 1, checked = time) =>
  transition(prev, time, 100, checked, { low, sources, shop: 'Market' })

describe('rival alert delivery', () => {
  it('first look is quiet, one alert per change, widening bypasses quiet time', () => {
    const first = look(undefined,day,94)
    expect(first.sent).toEqual({})
    const normal = look(first,day+1,100), start = look(normal,day+2,94)
    expect(start.sent.lower).toMatchObject({ sent:day+2,points:600 })
    const held = look(start,day*2,93)
    expect(held.sent).toEqual(start.sent)
    expect(held.since).toBe(start.since)
    const wider = look(held,day*2+1,88)
    expect(wider.sent.lower?.sent).toBe(day*2+1)
    expect(look(wider,day*2+1,88)).toEqual(wider)
  })
  it('re-entry is quiet until the delivery window ends, not extended by held changes', () => {
    const first = look(undefined,1,100), sent = look(first,2,90)
    const back = look(sent,day,100), quiet = look(back,6*day,90)
    expect(quiet.sent.lower!.sent).toBe(2)
    expect(look(look(quiet,7*day,100),8*day,90).sent.lower!.sent).toBe(8*day)
    expect(look(first,2,105).zone).toBe('level')
    expect(look(first,2,105,2).sent.higher!.sent).toBe(2)
  })
  it('posts one stale-price reminder per episode instead of a market alert', () => {
    const stale = look(undefined,10*day,80,1,1)
    expect(stale.sent.stale?.sent).toBe(10*day)
    expect(stale.sent.lower).toBeUndefined()
    expect(look(stale,11*day,70,1,1).sent).toEqual(stale.sent)
    expect(look(look(stale,12*day,100),21*day,60,1,12*day).sent.stale?.sent).toBe(21*day)
    expect(goodLimits({...defaults,quiet:-1})).toBe(false)
    expect(goodLimits({...defaults,outlier:91})).toBe(false)
  })
})

it('the server computes delivery from the verified book, ignores forged state and starts a fresh link quietly', () => {
  const table: Table = { id:'goods',name:'Items',one:'Item',order:0,icon:'',views:[],by:'me',at:1,
    fields:[{id:'name',type:'text',name:'Item'},{id:'price',type:'money',name:'Price'}],sell:{price:'price'} }
  const row: Row = { id:'one',table:'goods',values:{name:'Lamp',price:100},by:'me',order:0,made:1,at:1 }
  const box = new Box(memorySource(),{...bare(),table:[table],row:[row]})
  const rival: Rival = { id:'r',shop:'Market',row:'one',by:'me',at:1,said:{same:true,by:'me',at:1},seen:[{cents:10000,at:1,by:'me',currency:'USD'}] }
  const first = observed(box,box,null,rival,1)
  expect(first.position?.zone).toBe('level')
  const next = { ...first,seen:[...first.seen,{cents:9000,at:2,by:'me',currency:'USD'}] }
  expect(observed(box,box,first,next,2).position?.sent.lower?.sent).toBe(2)
  expect(observed(box,box,first,{...next,url:'https://market.example/new'},2).position?.sent).toEqual({})
  expect(observed(box,box,first,{...first,position:look(undefined,999,10)},2)).toEqual(first)
  expect(priceClock(box,'staff',row,{...row,priceCheckedAt:20},20).priceCheckedAt).toBeUndefined()
  expect(priceClock(box,'me',row,{...row,priceCheckedAt:11},20).priceCheckedAt).toBe(20)
  expect(wrongPrice(box,[{of:'row',by:'staff',at:1,item:'one',id:'x',was:row,now:{...row,rivalRules:defaults}}])).toBe('owner')
})
