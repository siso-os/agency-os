import { describe, expect, it } from 'vitest'
import { commissionFile } from '../workspace/src/pay/commission-file.ts'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Held, Order, Payment, PayPart, PayRun, Person, Share, Week } from '../workspace/src/base/model.ts'
import { asSeen, mayWrite } from '../workspace/src/server/sight.ts'
import { countMonth, sharesOf } from '../workspace/src/pay/run.ts'
import { validRule } from '../workspace/src/pay/commission.ts'

const stamp = (day: string) => Date.parse(day+'T12:00:00Z')
const by = { by:'seller', at:stamp('2026-01-15') }, currency = 'USD'
const person = (id: string): Person => ({ id,name:id,role:'',team:'',email:'',access:'member' })
const rule: Share = { id:'rule',from:'2026-01-01',bps:1000,by:'me',at:1 }
const sale: Order = { ...by,id:'o',number:'1',who:'Buyer',state:'over',currency,steps:[{ ...by,id:'s',to:'over' }],
  lines:[{ id:'l',words:'Service',price:10100,count:1,tax:'0' }],came:{ first:{ at:1,source:'AD1',medium:'paid' } } }
const bill: Bill = { ...by,id:'b',number:'2',way:'in',currency,state:'paid',who:'Buyer',lines:sale.lines,tax:'0',
  sent:'2026-01-15',due:'2026-01-29',paid:'2026-01-15' }
const receipt: Payment = { ...by,id:'p',dir:'in',for:'rest',order:'o',way:'transfer',amount:10100,currency,at:stamp('2026-01-28') }
const split: Share = { ...rule,owners:[{ source:'ad1',who:'lead' }] }
const box = (more: Held = {}) => {
  const start = bare({ currency,zone:'UTC' })
  return new Box(memorySource(),{ ...start,person:[...start.person!,person('seller'),person('lead')],share:[rule],order:[sale],payment:[receipt],...more })
}

describe('cash commission', () => {
  it('excludes COD in transit, offsets, paid stamps, partial receipts and reversals even with a linked bill', () => {
    const rows: Held = { bill:[{ ...bill,order:'o' }],transit:[{ ...by,id:'t',order:'o',how:'carrier',on:'2026-01-15',currency,cents:10100 }] }
    const counted = (payment: Payment[]) => sharesOf(box({ ...rows,payment }))
    expect(counted([])).toEqual([])
    expect(counted([{ ...receipt,offset:'balance' }])).toEqual([])
    expect(counted([{ ...receipt,amount:10099 }])).toEqual([])
    expect(counted([receipt,{ ...receipt,id:'back',dir:'back',turns:'p' }])).toEqual([])
    expect(counted([receipt,{ ...receipt,id:'back',dir:'back',amount:1 }])).toEqual([])
    expect(counted([{ ...receipt,bill:'b' }])).toMatchObject([{ counts:'2026-01-28',cents:1010 }])
  })
  it('dates a standalone client invoice to its last receipt and credits the assigned person on net revenue', () => {
    const invoice = { ...bill,lines:[{ ...sale.lines[0]!,tax:'10' }],tax:'10',paid:undefined,state:'sent' as const }
    const client = { ...rule,id:'client',invoice:true as const,recipient:'lead',bps:500 }
    const rows: Held = { order:[],bill:[invoice],share:[rule,client] }
    const payment = { ...receipt,order:undefined,bill:'b',amount:10100 }
    expect(sharesOf(box({ ...rows,bill:[bill],payment:[] }))).toEqual([])
    // An ordinary share takes the day it was marked paid, where nobody keeps the payments.
    expect(sharesOf(box({ ...rows,bill:[bill],share:[rule],payment:[] }))).toMatchObject([{ counts:bill.paid }])
    expect(sharesOf(box({ ...rows,bill:[bill],share:[rule],payment:[{ ...payment,amount:1 }] }))).toEqual([])
    expect(sharesOf(box({ ...rows,payment:[payment] }))).toEqual([])
    expect(sharesOf(box({ ...rows,payment:[{ ...payment,id:'rest',amount:1010,on:'2026-02-01' },payment] })))
      .toMatchObject([{ seller:'lead',base:10100,cents:505,counts:'2026-02-01' }])
  })
  it('uses the sale rate even when payment comes after a new rule, and splits only a paid lead once', () => {
    const shares = (r: Share, order = sale) => sharesOf(box({ order:[order],share:[r,{ ...r,id:'later',bps:5000,from:'2026-01-18' }] }))
    expect(shares({ ...split,earned:true })).toMatchObject([{ seller:'seller',cents:707 },{ seller:'lead',cents:303 }])
    expect(shares({ ...split,owners:[{ source:'ad1',who:'seller' }] })).toMatchObject([{ seller:'seller',cents:1010 }])
    const organic = { ...sale,came:{ first:{ at:1,source:'ad1' } } }
    expect(shares(split,organic)).toHaveLength(1)
    expect(shares({ ...split,allSources:true },organic)).toHaveLength(2)
  })
  it('returns absorb every last cent of the original split across multiple months', () => {
    const order = { ...sale,lines:[{ ...sale.lines[0]!,price:17,count:3 }],back:[1,2,3].map(n =>
      ({ ...by,id:'r'+n,at:stamp('2026-0'+(n+1)+'-10'),lines:[{ line:'l',count:1 }] })) }
    const parts = sharesOf(box({ order:[order],share:[split,{ ...rule,id:'later',bps:9000,from:'2026-02-01' }],payment:[{ ...receipt,amount:51 }] }))
    expect(parts.slice(0,2).map(p => p.cents)).toEqual([4,1])
    for (const who of ['seller','lead']) expect(parts.filter(p => p.seller === who).reduce((n,p) => n+p.cents,0)).toBe(0)
  })
  it('shows trial amounts without paying them and does not restart the trial on a new rate', () => {
    const share = [{ ...rule,trial:2 },{ ...rule,id:'second',from:'2026-03-01',trial:2 }]
    expect(countMonth(box({ share }),'2026-01').lines).toMatchObject([{ due:0,parts:[{ trial:1010,cents:0 }] }])
    const order = [{ ...sale,steps:[{ ...sale.steps[0]!,at:stamp('2026-03-10') }] }]
    expect(countMonth(box({ share,order }),'2026-03').lines[0]?.due).toBe(1010)
  })
  it('refuses invalid and duplicate source settings at the write boundary', () => {
    const here = box()
    for (const now of [{ ...split,trial:25 },{ ...split,sales:101 },{ ...rule,bps:0.1 },{ ...split,owners:[...split.owners!,{ source:' AD1 ',who:'lead' }] }]) {
      expect(validRule(here,now)).toBe(false)
      expect(mayWrite(here,'me',{ of:'share',was:null,now })).not.toBe(true)
    }
  })
})

it('redacts old and new profit bases and rates on rules, monthly slips and weekly approvals', () => {
  const profit = { ...split,earned:true as const }, revenue = { ...rule,id:'revenue' }
  const here = box({ share:[profit,revenue] })
  const open: PayPart = { is:'share',share:'revenue',base:900,bps:500,cents:45,many:1 }
  const parts: PayPart[] = [{ is:'share',share:'rule',base:3210,bps:1000,cents:321,many:3,group:'private' },
    { is:'back',earned:true,base:-200,bps:1000,cents:-20,many:1 },open]
  const line = { who:'seller',sum:346,before:0,due:346,parts }
  const run: PayRun = { ...by,id:'2026-01.1',month:'2026-01',n:1,state:'yes',once:[],lines:[line,{ ...line,who:'lead' }] }
  const safe = [open,{ is:'share',earned:true,many:4,cents:301 }]
  expect(asSeen(here,'seller','payrun',run).lines).toEqual([{ ...line,parts:safe }])
  expect(asSeen(here,'me','payrun',run)).toEqual(run)
  const week: Week = { ...by,id:'seller 2026-01-12',who:'seller',monday:'2026-01-12',state:'yes',minutes:0,bps:1000,
    pay:{ parts,sum:346,months:{ '2026-01':346 },terms:[],shares:[profit] } }
  const visible = asSeen(here,'seller','week',week)
  expect(visible.pay?.parts).toEqual(safe)
  expect(visible.pay?.shares).toEqual([])
  expect(visible.bps).toBeUndefined()
  const shown = asSeen(here,'seller','share',profit)
  expect(shown.bps).toBeUndefined()
  expect(shown.owners).toBeUndefined()
})

it('only exports a finished, agreed month to the owner, with trial accrual and no profit basis', () => {
  const source = box({ share:[{ ...rule,earned:true,trial:2 }] })
  const month = '2026-01', run: PayRun = { ...by,id:month+'.1',month,n:1,state:'yes',once:[],lines:countMonth(source,month).lines }
  const here = box({ payrun:[run] })
  expect(commissionFile(here,'seller',month,'2026-02-01')).toBeUndefined()
  expect(commissionFile(here,'me',month,'2026-01-31')).toBeUndefined()
  expect(commissionFile(box({ payrun:[{ ...run,state:'asked' }] }),'me',month,'2026-02-01')).toBeUndefined()
  const csv = commissionFile(here,'me',month,'2026-02-01')
  expect(csv).toContain('2026-01,seller,seller,USD,1010,0,0')
  expect(csv).not.toContain('10100')
})

it('does not include a future bank date in this month’s pay', () => {
  const here = box({ payment:[{ ...receipt,on:'2026-01-30' }] })
  expect(countMonth(here,'2026-01',[],stamp('2026-01-29')).lines).toEqual([])
  expect(countMonth(here,'2026-01',[],stamp('2026-01-30')).lines[0]?.due).toBe(1010)
})
