import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { newId, type Change, type Day, type Held, type Person } from '../workspace/src/base/model.ts'
import { combinedFile } from '../workspace/src/booking/feeds.ts'
import { dates, defaultRules, overlaps, phoneWindow, readBand, schedule, sources } from '../workspace/src/calendar/sources.ts'
import { HOUR, MINUTE } from '../workspace/src/calendar/times.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import { asSeen, mayWrite } from '../workspace/src/server/sight.ts'

const zone='Asia/Bangkok', start=Date.parse('2026-10-31T17:00:00Z'), end=start+HOUR
const person=(id:string):Person=>({id,name:id.toUpperCase(),access:'member',email:'',role:'',team:''})
const event:Day={id:'one',by:'b',title:'Team',people:['b'],start,end,tone:'info',kind:'event'}
const rules={...defaultRules,phone:true}
const data:Held={...bare({zone},{id:'a'}),person:[{...person('a'),access:'owner'},person('b'),person('c')],agenda:[rules],
  day:[event,{...event,id:'secret',title:'Private matter',private:true,people:['b','c']},{...event,id:'cancel',title:'Unavailable',resource:'van',cancelled:{by:'b',reason:'Moved'}}],
  leave:[{id:'away',who:'b',from:'2026-11-14',until:'2026-11-15',state:'yes',kind:'sick',note:'private note',at:start}],
  duty:[{id:'shift',by:'b',at:start,start,end,told:{start,end,at:start,who:'b',post:'p'}}],
  post:[{id:'p',name:'Shift early',order:1,who:['b'],needs:[],tone:'neutral',at:start,by:'b'}],
  order:[{id:'o',number:'01',by:'b',at:start,who:'customer',day:'2026-11-02',state:'ready',currency:'EUR',lines:[],steps:[],quote:{until:'2026-11-04',step:'sent',at:start},deposit:91827364}],
  row:[{id:'r',table:'tasks',order:1,values:{name:'Due today',due:'2026-11-01',who:'b',cost:91827364},by:'b',at:start,made:start}],
}
function as(who:string) {const box=new Box(memorySource(),data);box.me=who;return box}
describe('one calendar',()=>{
  it('includes the last local date, never a touching instant, and anchors months to the house clock',()=>{
    const span=dates('2026-11-14','2026-11-15',zone)
    expect(span.end).toBe(Date.parse('2026-11-15T17:00:00Z'))
    expect(overlaps(span.start,span.end,span.end-HOUR,span.end)).toBe(true)
    expect(overlaps(span.start,span.end,span.end,span.end+HOUR)).toBe(false)
    expect(overlaps(start,end,end,end+HOUR)).toBe(false)
    expect(phoneWindow(start,3,zone)).toEqual({from:start,until:Date.parse('2027-01-31T17:00:00Z')})
    expect(dates('2026-11-01','2026-11-01',zone).start).toBe(start)
    expect(schedule(as('b'),start-HOUR,start,rules).days).toHaveLength(0)
    expect(schedule(as('b'),start,end,rules).days).toHaveLength(2)
  })
  it('distinguishes absent, off, empty and failed readers and keeps other bands usable',()=>{
    expect(readBand(false).status).toBe('absent')
    expect(readBand(true,()=>{throw Error()})).toEqual({status:'off',days:[]})
    expect(readBand(false,()=>[])).toEqual({status:'ok',days:[]})
    const box=as('b'), all=box.all.bind(box)
    box.all=((kind:string)=>{if(kind==='leave')throw Error('internal details');return all(kind as 'order')}) as Box['all']
    const items=sources(box,start,Infinity,{...rules,off:['quotes']})
    expect(items.find(b=>b.id==='leave')).toMatchObject({status:'error',days:[]})
    expect(items.find(b=>b.id==='quotes')?.status).toBe('off')
    expect(items.find(b=>b.id==='deliver')?.days).toHaveLength(1)
    expect(JSON.stringify(items)).not.toContain('internal details')
  })
  it('redacts leave, excludes private events and money, and applies shift and leave switches before export',()=>{
    const file=(who:string)=>combinedFile(as(who),rules,start)
    const hidden=data.day![1]!
    expect(asSeen(as('c'),'c','day',hidden).title).toBe('Busy')
    expect(asSeen(as('a'),'a','day',hidden).title).toBe(hidden.title)
    expect(file('c')).toContain('SUMMARY:Away: B')
    expect(file('c')).not.toMatch(/Sick|Private matter|91827364|private note|Shift early|Unavailable/)
    expect(file('b')).toContain('SUMMARY:Sick leave: B')
    expect(file('a')).toContain('SUMMARY:Sick leave: B')
    expect(file('b')).toContain('SUMMARY:Shift early')
    expect(schedule(as('c'),start,end,{...rules,off:['days']}).days).toHaveLength(0)
    const nov15=dates('2026-11-15','2026-11-15',zone)
    expect(sources(as('c'),nov15.start,nov15.end,rules).find(b=>b.id==='leave')?.days).toHaveLength(1)
    expect(sources(as('c'),nov15.end,nov15.end+HOUR,rules).find(b=>b.id==='leave')?.days).toHaveLength(0)
    expect(file('b')).not.toContain('Shift Shift')
    expect(file('b')).toContain('DTEND;VALUE=DATE:20261116')
    expect(file('b')).toContain('Due today')
    expect(file('b')).toContain('Quote expires 01')
    expect(file('b')).toContain('Delivery 01')
    const other=combinedFile(as('c'),{...rules,ownLeave:true,teamShifts:true,off:['deliver']},start)
    expect(other).toContain('Shift early')
    expect(other).not.toMatch(/Away|Sick|Delivery/)
    expect(schedule(as('c'),start,end,rules).days.map(d=>d.title)).toEqual(['Team'])
    expect(mayWrite(as('c'),'c',{of:'day',was:event,now:null})).not.toBe(true)
    expect(mayWrite(as('c'),'c',{of:'agenda',was:rules,now:defaultRules})).not.toBe(true)
  })
  it('uses CRLF, escapes text and folds by UTF-8 bytes',()=>{
    const box=as('b')
    box.patch('day','one',{title:'Tiếng Việt 🌻'.repeat(16)+'\\,;\nend'})
    const file=combinedFile(box,rules,start)
    expect(file).toContain('\r\n ')
    expect(file.replaceAll('\r\n','')).not.toMatch(/[\r\n]/)
    expect(file.split('\r\n').every(line=>new TextEncoder().encode(line).length<=75)).toBe(true)
    expect(file.replaceAll('\r\n ','')).toContain('\\\\\\,\\;\\nend')
  })
  it('checks owner, membership, scoped view and revocation on every subscription refresh',async()=>{
    const path=mkdtempSync(join(tmpdir(),'daily-feed-')), now=Date.now(), key='x'.repeat(24)
    const os=await serve({keep:sqliteKeep(path),who:r=>r.headers.get('x-who'),first:()=>({...data,agenda:[],day:[{...event,start:now,end:now+MINUTE},{...event,id:'two',start:now,end:now+MINUTE,private:true,title:'Private matter'}]})})
    const edit=(of:Change['of'],now:NonNullable<Change['now']>,by='a'):Change=>({of,id:newId(),item:now.id,now,was:os.box.one(of,now.id)??null,at:Date.now(),by})
    const get=(part='',who='c')=>os.fetch(new Request('http://workspace.test/api/cal/ics'+part,{headers:{'x-who':who}}),'127.0.0.1')
    try {
      expect((await get()).status).toBe(403)
      await os.write('a',[edit('agenda',rules)])
      await os.write('c',[edit('feed',{id:'c',from:[],subscription:key},'c')])
      const res=await get('/'+key,'')
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')).toContain('text/calendar')
      const text=await res.text()
      expect(text).toContain('SUMMARY:Team')
      expect(text).not.toContain('Private matter')
      expect((await get('/'+'y'.repeat(24),'')).status).toBe(403)
      await os.write('c',[edit('feed',{id:'c',from:[]},'c')])
      expect((await get('/'+key,'')).status).toBe(403)
      await expect(os.write('a',[edit('day',{...event,id:'bad',by:'missing'})])).rejects.toMatchObject({status:400})
      await os.write('c',[edit('day',{...event,id:'self'},'c')])
      expect(os.box.one('day','self')?.by).toBe('c')
      await os.write('a',[edit('day',{...event,id:'colleague'})])
      expect(os.box.one('day','colleague')?.by).toBe('b')
    } finally {await os.close();rmSync(path,{recursive:true,force:true})}
  })
})
