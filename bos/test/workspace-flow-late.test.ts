import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Case, FlowStep, Person } from '../workspace/src/base/model.ts'
import { lateSteps } from '../workspace/src/flow/late.ts'
import { standOf, wrongDeed } from '../workspace/src/flow/run.ts'
import { validSteps } from '../workspace/src/flow/validation.ts'
import { lateFor } from '../workspace/src/flow/say.ts'

const user = (id:string, left?:number):Person=>({id,name:id,email:'',role:'',team:'',access:'member',left})
const step:FlowStep={id:'prepare',words:'Prepare',who:['b'],hours:1,fill:[],late:{after:30,tell:'*owners',takeover:'c'}}
const start:Case={id:'one',name:'Internal details',flow:'one',by:'b',made:0,at:0,trail:[],steps:[step]}
const box=(one=start,left?:number)=>new Box(memorySource(),{...bare(),person:[{...user('a'),access:'owner'},user('b'),user('c',left)],case:[one]})
const tick=(here:Box,minute=90)=>lateSteps(here,minute*60_000,()=>true)
describe('overdue case steps',()=>{
  it('stays silent unless configured, and never changes finished work',()=>{
    expect(tick(box({...start,steps:[{...step,late:undefined}]}))).toBe(0)
    expect(tick(box({...start,trail:[{id:'end',by:'b',did:'done',step:step.id,at:1}]}))).toBe(0)
  })
  it('notifies once per attempt at the configured minute and names one replacement',()=>{
    const here=box()
    expect(tick(here,89)).toBe(0)
    expect(tick(here)).toBe(1)
    expect(tick(here,91)).toBe(0)
    expect(here.all('notice').map(n=>n.to).sort()).toEqual(['a','b','c'])
    expect(JSON.stringify(here.all('notice'))).not.toContain(start.name)
    const one=here.one('case','one')!
    expect(standOf(one).open[0]?.holds).toBe('c')
    expect(wrongDeed(here,one,{id:'manual',by:'b',did:'late',step:step.id,at:1})).toBe('gone')
    expect(wrongDeed(here,one,{id:'finish',by:'b',did:'done',step:step.id,at:1})).toBe('taken')
  })
  it('does not hand over to a departed or out-of-scope person and never takes over an approval',()=>{
    const here=box(start,1)
    expect(tick(here)).toBe(1)
    expect(here.all('notice').map(n=>n.to)).toEqual(['a'])
    const other=box()
    expect(lateSteps(other,90*60_000,id=>id!=='c')).toBe(1)
    expect(standOf(other.one('case','one')!).open[0]?.holds).toBeUndefined()
    expect(validSteps([{...step,who:['*owners'],yes:true}])).toBe(false)
    expect(validSteps([{...step,late:{tell:'holder',after:-1}}])).toBe(false)
  })
  it('renews the reminder for a new attempt after a refusal',()=>{
    const here=box()
    tick(here)
    const one=here.one('case','one')!
    here.put('case',{...one,steps:[step,{id:'agree',words:'Agree',yes:true,who:['*owners'],fill:[]}],trail:[...one.trail,
      {id:'done',by:'c',did:'done',step:step.id,at:91*60_000},
      {id:'no',by:'a',did:'no',step:'agree',at:92*60_000,why:'Redo'}]})
    expect(tick(here,181)).toBe(0)
    expect(tick(here,182)).toBe(1)
    expect(here.one('case','one')!.trail.at(-1)?.attempt).toBe(2)
  })
})

it('says how late in the unit somebody would say', () => {
  const t = { minutesLate: 'min late', hoursLate: 'h late', daysLate: 'days late' }, minute = 60_000
  expect([40, 119, 540, 1620, 2 * 24 * 60, 11 * 24 * 60 + 30].map((n) => lateFor(n * minute, t))).toEqual(['40 min late', '119 min late', '9 h late', '27 h late', '2 days late', '11 days late'])
})
