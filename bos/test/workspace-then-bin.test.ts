import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { newId, type Change, type Held, type Person, type Row, type Table } from '../workspace/src/base/model.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { DAY, daysLeft, financial, type BinView } from '../workspace/src/then/bin.ts'
import { recovery } from '../workspace/src/then/recovery.ts'

const folder = () => mkdtempSync(join(tmpdir(),'daily-bin-'))
let os: Served, path: string
afterEach(async () => { if (os) await os.close(); if (path) rmSync(path,{recursive:true,force:true}) })
const user = (id: string): Person => ({ id,name:id,role:'',team:'',email:'',access:'member' })
const table: Table = { id:'jobs',name:'Jobs',by:'a',at:1,order:1,one:'Job',icon:'',fields:[{id:'job',name:'Job',type:'text'}],views:[] }
const row = (id: string): Row => ({ id,table:table.id,values:{job:'hidden value'},at:1,by:'a',made:1,order:1 })
async function open(more: Held = {}) {
  path = folder()
  const keep = sqliteKeep(path), data = bare({name:'Office'},{id:'a',name:'Owner'})
  os = await serve({keep, who:r => r.headers.get('x-user'),first:() => ({...data,person:[...data.person!,user('b'),user('c')],table:[table],row:[row('one'),row('two')],...more})})
  return keep
}
const api = (who: string, body?: object) => os.fetch(new Request('http://unit.test/api/bin',{method:body?'POST':'GET',headers:{'x-user':who,origin:'http://unit.test','content-type':'application/json'},body:body && JSON.stringify(body)}))
const view = async (who='a') => (await (await api(who)).json()) as BinView
const edit = (of: Change['of'], was: NonNullable<Change['was']>, now: Change['now'] = null): Change => ({of,was,now,item:was.id!,id:newId(),by:'a',at:1})
describe('the shared bin',() => {
  it('uses the deletion instant and refuses at the deadline',() => {
    expect(daysLeft(11,30,11+30*DAY-60000)).toBe(1)
    expect(daysLeft(11,30,11+30*DAY)).toBe(0)
  })
  it('returns a table and every row under the original keys in a single turn',async () => {
    await open()
    await os.write('a',[edit('row',row('one')),edit('row',row('two')),edit('table',table)])
    const {rows} = await view()
    expect(rows).toHaveLength(1); expect(rows[0]).toMatchObject({of:'table',count:3})
    const restore = () => api('a',{action:'restore',id:rows[0]!.id})
    expect((await Promise.all([restore(),restore()])).map(r=>r.status).sort()).toEqual([200,409])
    expect(os.box.one('table','jobs')).toEqual(table)
    expect(os.box.all('row')).toEqual([row('one'),row('two')])
  })
  it('refuses a partial undo, restores under the same IDs and allows another deletion',async () => {
    await open()
    await os.write('a',[edit('row',row('one')),edit('row',row('two')),edit('table',table)])
    const before = (await view()).rows[0]!
    await expect(os.write('a',[{...edit('table',table),was:null,now:table}])).rejects.toMatchObject({status:409})
    expect(os.box.one('table','jobs')).toBeUndefined()
    expect((await api('a',{action:'restore',id:before.id})).status).toBe(200)
    await os.write('a',[edit('row',row('one'))])
    expect((await view()).rows.map(r=>r.state).sort()).toEqual(['restored','waiting'])
    expect((await api('a',{action:'restore',id:before.id})).status).toBe(409)
  })
  it('shares titles by consent, refuses direct edits and self approval, reopens after a no',async () => {
    await open()
    const was = row('one'), now = {...was,bin:Date.now()}
    await os.write('a',[edit('row',was,now)])
    expect((await view('b')).rows).toHaveLength(0)
    const policy = {days:7,team:true,automatic:true}
    expect((await api('b',{action:'settings',policy})).status).toBe(403)
    expect((await api('a',{action:'settings',policy})).status).toBe(200)
    const list = await view('b'), id = list.rows[0]!.id
    expect(JSON.stringify(list)).not.toContain('hidden value')
    await expect(os.write('b',[edit('row',now,was)])).rejects.toMatchObject({status:403})
    expect((await api('b',{action:'ask',id})).status).toBe(200)
    await api('b',{action:'ask',id})
    expect(os.box.all('notice').filter(n=>n.to==='a' && n.by==='b')).toHaveLength(1)
    expect((await api('b',{action:'approve',id})).status).toBe(403)
    expect((await api('a',{action:'reject',id})).status).toBe(200)
    expect((await view()).rows[0]?.state).toBe('waiting')
    await api('b',{action:'ask',id})
    expect((await api('a',{action:'approve',id})).status).toBe(200)
    expect(os.box.one('row','one')?.bin).toBeUndefined()
  })
  it('recovers a pre-existing nested deletion and keeps independently deleted pages in the bin',async () => {
    const page = bare().doc![0]!, bin = Date.now()
    await open({doc:[{...page,id:'root',by:'a',bin},{...page,id:'child',by:'a',parent:'root',bin},{...page,id:'older',by:'a',parent:'root',bin:bin-1}]})
    const {rows} = await view()
    expect(rows.map(r=>r.count)).toEqual([2,1])
    expect((await api('a',{action:'restore',id:rows[0]!.id})).status).toBe(200)
    expect(os.box.all('doc').filter(d=>d.bin).map(d=>d.id)).toEqual(['older'])
  })
  it('rejects ledger kinds and a stock child without removing its parent',async () => {
    expect(financial('bill',row('one'))).toBe(true)
    const child = {...row('one'),coming:{by:'a',n:5,at:1}}
    await open({row:[child]})
    await expect(os.write('a',[edit('row',child),edit('table',table)])).rejects.toMatchObject({status:409})
    expect(os.box.one('table','jobs')).toEqual(table)
    expect((await view()).rows).toHaveLength(0)
  })
  it('purges outstanding requests only after expiration and keeps a tombstone',async () => {
    const keep = await open()
    await os.write('a',[edit('row',row('one'))])
    await api('a',{action:'settings',policy:{days:7,team:true,automatic:true}})
    const {id,at} = (await view()).rows[0]!
    await api('b',{action:'ask',id})
    const bin = recovery(os.box,keep,class extends Error { constructor(_code: number, message: string) { super(message) } },async()=>{})
    expect(await bin.purge(true,at+6*DAY)).toBe(0)
    expect(await bin.purge(true,at+8*DAY)).toBe(1)
    expect((await view()).rows[0]).toMatchObject({state:'purged',item:'one',by:'a'})
    expect((await api('a',{action:'approve',id})).status).toBe(409)
  })
})
