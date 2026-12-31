import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { newId, type Case, type CaseDeed, type Change, type Flow, type FlowStep, type Person } from '../workspace/src/base/model.ts'
import { flowAsks } from '../workspace/src/flow/asks.ts'
import { givenTo } from '../workspace/src/flow/acts.ts'
import { casesBySubject, casesOfKind, kindCounts } from '../workspace/src/flow/read.ts'
import { formOf, newCase, standOf, wrongCase, wrongDeed } from '../workspace/src/flow/run.ts'
import { validAnswers, validSteps } from '../workspace/src/flow/validation.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import { asSeen, told } from '../workspace/src/server/sight.ts'

const worker = (id: string, more:Partial<Person>={}):Person => ({id, name:id, role:'', team:'', email:'', access:'member',...more})
const step:FlowStep = { id:'collect',words:'Details',returnToLastDoer:false,who:['b','c'],fill:[{id:'tel',words:'Phone',ask:'words',personal:true},{id:'item',words:'Item',ask:'words'}] }
const yes:FlowStep = {id:'review',words:'Review',yes:true,returnToLastDoer:false,who:['*owners'],fill:[]}
const flow: Flow = {id:'receive',name:'Receive',icon:'',by:'a',order:1,at:1,steps:[step,yes],opens:[]}
const data = {...bare({}, {id:'a'}),person:[worker('a',{access:'owner'}),worker('b'),worker('c'),worker('d'),worker('bot',{agent:true})],flow:[flow]}
const box = new Box(memorySource(),data)
const start = newCase(flow,'d','Request',{of:'row',id:'r'},1)
const answer = (value:unknown) => ({value,by:'b',at:1})
const done:CaseDeed = {id:'first',did:'done',step:step.id,by:'b',at:2,attempt:1,stage:0,answers:{tel:answer('private-value'),item:answer('box')}}
const no:CaseDeed = {id:'second',did:'no',step:yes.id,by:'a',at:3,attempt:1,stage:1,why:'Check again'}
const atReview = {...start,trail:[done]}
const returned = {...start,trail:[done,no]}
const edit = (was:Case,deed:CaseDeed):Change => ({id:newId(),item:was.id,of:'case',was,now:{...was,trail:[...was.trail,deed]},by:deed.by,at:4})
describe('case rules at the write boundary',()=>{
  it('admits only one winner and accepts a sibling while approval waits',async()=>{
    const path=mkdtempSync(join(tmpdir(),'daily-case-'))
    const sibling={...step,id:'parallel',beside:true,fill:[]}, one={...atReview,steps:[step,yes,sibling]}
    const os=await serve({keep:sqliteKeep(path),first:()=>({...data,case:[start, {...one,id:'parallel'}]})})
    try {
      const results=await Promise.allSettled([os.write('b',[edit(start,done)]),os.write('c',[edit(start,{...done,id:'other',by:'c'})])])
      expect(results.map(r=>r.status)).toEqual(['fulfilled','rejected'])
      expect(results[1]).toMatchObject({reason:{status:409}})
      expect(os.box.one('case',start.id)?.trail).toHaveLength(1)
      const before={...one,id:'parallel'}
      await os.write('b',[edit(before,{...done,id:'sibling',step:'parallel',stage:1,answers:{}})])
      await os.write('a',[edit(before,{...no,did:'yes',why:undefined})])
      expect(standOf(os.box.one('case','parallel')!).state).toBe('done')
    } finally {await os.close();rmSync(path,{recursive:true,force:true})}
  })
  it('pins a decision to the attempt and stage, with role or named redo and draft carryover',()=>{
    const turn=standOf(returned).open[0]!
    expect(turn.n).toBe(2);expect(turn.holds).toBeUndefined()
    expect(formOf(returned,turn)).toEqual(done.answers)
    expect(wrongDeed(box,returned,{...done,id:'again'})).toBe('gone')
    expect(wrongDeed(box,returned,{...done,id:'again',attempt:2,stage:1})).toBe('gone')
    const held={...returned,steps:[{...step,returnToLastDoer:true},yes]}
    expect(standOf(held).open[0]?.holds).toBe('b')
    expect(wrongDeed(box,held,{...done,id:'again',by:'c',attempt:2})).toBe('taken')
    expect(wrongDeed(box,held,{...done,id:'again',by:'b',attempt:2})).toBeUndefined()
    expect(wrongDeed(box,atReview,{...no,why:' '})).toBe('why')
    expect(wrongDeed(box,{...atReview,by:'a'},no)).toBe('own')
  })
  it('keeps both buttons in Approvals tied to the attempt shown to the reviewer',()=>{
    const scoped=new Box(memorySource(),{...data,case:[atReview]})
    const [approval]=flowAsks(scoped,'en')
    expect(approval?.facts).toEqual([['Item','box']])
    expect(approval?.line).toContain('cannot be undone')
    const redone={...returned,trail:[...returned.trail,{...done,id:'redo',at:4,attempt:2}]}
    scoped.put('case',redone)
    approval!.yes!.run()
    approval!.refuse!('Old decision')
    expect(scoped.one('case',start.id)?.trail).toEqual(redone.trail)
    flowAsks(scoped,'en')[0]!.yes!.run()
    expect(scoped.one('case',start.id)?.trail.at(-1)).toMatchObject({did:'yes',attempt:2,stage:1})
  })
  it('refuses unknown or private agent drafts, approval drafts and invalid templates',()=>{
    const change=(one:Case,key:string,field:string,by:string)=>wrongCase(box,one,{...one,drafts:{[key]:{[field]:{...answer('x'),by}}}},by)
    expect(change(start,'collect.1','other','b')).toBe('empty')
    expect(change(start,'collect.1','tel','bot')).toBe('empty')
    expect(change(start,'collect.1','item','bot')).toBeUndefined()
    expect(change(atReview,'review.1','item','bot')).toBe('empty')
    expect(validSteps([step,yes])).toBe(true)
    expect(validSteps([step,{...yes,who:['a']}])).toBe(false)
    for(const field of [{id:'supplier_price'},{words:'Margin'},{sendToAi:true}]) expect(validSteps([{...step,fill:[{...step.fill[0]!,...field}]}])).toBe(false)
    expect(validSteps([step,step])).toBe(false)
  })
  it('checks real dates and safe nonnegative minor units',()=>{
    const form:FlowStep={...step,fill:[{id:'day',words:'Date',format:'date',ask:'words'},{id:'amount',words:'Amount',format:'money',ask:'number'}]}
    expect(validAnswers(form,{day:answer('2028-02-29'),amount:answer(0)})).toBe(true)
    expect(validAnswers(form,{day:answer('2026-02-30')})).toBe(false)
    for(const value of [-1,1.5,Number.MAX_SAFE_INTEGER+1]) expect(validAnswers(form,{amount:answer(value)})).toBe(false)
  })
  it('strips the private value from outsider, agent, approval, partial sync and cross-module reads',()=>{
    const one={...atReview,drafts:{'collect.1':done.answers!}}
    const scoped=new Box(memorySource(),{...data,case:[one]})
    const turn=standOf(one).open[0]!
    for(const payload of [asSeen(scoped,'d','case',one),asSeen(scoped,'bot','case',one),told(scoped,'d','case',one,{drafts:one.drafts}),givenTo(one,turn),casesBySubject(scoped,'row',['r']),casesOfKind(scoped,flow.id,10,4)]) {
      expect(JSON.stringify(payload)).not.toContain('private-value');expect(JSON.stringify(payload)).toContain('box')
    }
    expect(JSON.stringify(asSeen(scoped,'b','case',one))).toContain('private-value')
    expect(kindCounts(new Box(memorySource(),{...data,case:[returned]}),flow.id,1,4)).toEqual({yes:0,no:1})
  })
})
