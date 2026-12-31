import { describe, expect, it } from 'vitest'
import { compare, facts, identity, maxAge, normalized, readings } from '../workspace/src/prices/rivals.ts'
import type { Theirs } from '../workspace/src/goods-stalls/others.ts'

const judged = { fit: 'same' as const, points: [], unsaid: [] }
const product = { name: 'Kettle KT82 2.000ml', brand: '2GRIP', codes: ['KT82'] }
const row = (shop: string, cents?: number, previous?: number): Theirs => {
  const last = { cents, at: 20, currency: 'USD', by: 'me' }
  return { one: { id: shop, shop, row: 'item', at: 1, by: 'me', seen: [{ ...last, at: 10, cents: previous }, last] }, last, judged }
}

describe('rival identity', () => {
  it('keeps size codes, brands and electrical ratings out of models and generations', () => {
    const parsed = facts('2GRIP 3B 28x28cm 37x29 L14cm D24cm KT82 II 220 V vi','2GRIP 3B')
    expect(parsed.models).toEqual(['KT82'])
    expect(parsed.generation).toEqual(['II'])
    expect(facts('KT82 V 110 V','').generation).toEqual(['V'])
    expect(identity({...product,name:'KT82 II'},{title:'2GRIP KT82 III'},judged).fit).toBe('other')
    expect(normalized('2.000ml')).toBe('2000ml')
    expect(identity(product,{title:'2GRIP KT82 2L'},judged).fit).toBe('same')
  })
  it('refuses missing brand, name alone, size codes, short barcodes and accessories', () => {
    for (const title of ['KT82 Kettle','2GRIP Kettle','2GRIP 28x28cm','2GRIP KT82 2L spare part','2GRIP KT82 mini']) {
      expect(identity(product,{title},judged).fit).toBe('ask')
    }
    expect(identity({...product,brand:''},{title:'KT82'},judged).fit).toBe('ask')
    expect(identity({...product,codes:['123']},{code:'123'},judged).fit).toBe('ask')
    expect(identity(product,{title:'2GRIP KT82',tier:'daily'},judged).fit).toBe('ask')
  })
  it('excludes a conflicting mapped variant even on reviewed links', () => {
    const said = { same:true, by:'me', at:1 }
    for (const variant of ['KT83', '500 ml', '2GRIP KT82 1L']) expect(identity(product,{variant,said},judged).fit).toBe('other')
    expect(identity(product,{variant:'Default Title',said},judged).fit).toBe('same')
  })
})

describe('rival position', () => {
  it('uses independent fresh shops and sets aside the odd one at the boundary', () => {
    const group = [row('A',100),row('B',105),row('C',250)]
    expect(compare(group,103)).toMatchObject({high:105,rank:2, count:[group[0],group[1]],outliers:[group[2]]})
    expect(compare([row('A',50,120),row('B',100),row('C',100)],105)).toMatchObject({rank:3,undercut:[],outliers:[{one:{shop:'A'}}]})
    expect(compare([row('A',50),row('B',100),row('C',100)],105,60).count).toHaveLength(3)
    expect(compare([row('A',100),row('a',99),row('C',250)],105).outliers).toEqual([])
    expect(compare([row('A',100),row('B'),{...row('C',80),quiet:'old'}],undefined)).not.toHaveProperty('rank')
  })
  it('does not infer a drop from an out-of-stock or replaced listing', () => {
    expect(compare([row('A',95)],100).undercut).toEqual([])
    const a = row('A',95,120)
    expect(compare([a],100).undercut).toEqual([a])
    a.last!.newLink = true
    expect(readings(a.one)).toEqual([a.last])
    expect(compare([a],100).undercut).toEqual([])
    expect((['daily','weekly','monthly'] as const).map(tier => maxAge({...a.one,tier})/3600000)).toEqual([36,192,768])
  })
})
