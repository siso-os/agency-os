import { createServer } from 'node:http'
import { expect, it, vi } from 'vitest'
import { running } from '../workspace/src/server/running.ts'
import { doorOf, house } from './running/house.ts'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { bare } from '../workspace/src/bare.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import { Browser, came, edit } from './workspace-ways-kit.ts'
import { defaultRules } from '../workspace/src/calendar/sources.ts'
import { openSure } from '../workspace/src/server/sure.ts'
import { wireOf } from '../workspace/src/server/own.ts'

it('uses the existing login and its session for the same person only', async () => {
  let active = true, attempts = 0
  const app = createServer(async (req, res) => {
    if (req.url === '/login') {
      let body = ''
      for await (const chunk of req) body += chunk
      attempts++
      const {username, password} = JSON.parse(body)
      if (!active || username !== 'seller' || password !== 'fixture-only') {
        res.writeHead(username === 'locked' ? 429 : 401).end(body)
        return
      }
      res.setHeader('set-cookie', 'sid=fixture-session; HttpOnly; Path=/')
      res.end('{}')
      return
    }
    if (!active || req.headers.cookie !== 'sid=fixture-session' || req.headers['x-pass']) return void res.writeHead(401).end()
    if (req.url === '/me') return void res.end(JSON.stringify({ username: 'seller', access: 'owner' }))
    res.writeHead(403).end()
  })
  await new Promise<void>(resolve => app.listen(0,'127.0.0.1',resolve))
  const at = 'http://127.0.0.1:' + (app.address() as import('node:net').AddressInfo).port
  const team = await house({ shop: doorOf(running({ at, login: { signIn: '/login', current: '/me', cookie: 'sid' } })) })
  try {
    const enter = (name: string, word = 'fixture-only') => team.get('/api/door/word', { cookie: '', 'content-type':'application/json' }, {method:'POST',body:JSON.stringify({name,word})})
    const wrong = await enter('seller','wrong')
    expect(wrong.status).toBe(403)
    expect((await enter('unknown')).body).toBe(wrong.body)
    expect((await enter('locked')).status).toBe(429)
    const signed = await enter('seller')
    expect(signed.status).toBe(200)
    expect(JSON.stringify([wrong,signed])).not.toMatch(/fixture-only|fixture-session|wrong"/)
    const cookie = String(signed.headers['set-cookie']).split(';')[0]!
    const hello = () => team.get('/api/hello',{cookie}).then(r=>JSON.parse(r.body).who)
    expect(await hello()).toBe(JSON.parse(signed.body).who)
    expect(team.os.box.one('person',await hello())?.access).toBe('member')
    expect(JSON.parse((await enter('seller')).body).who).toBe(await hello())
    const owner = team.os.box.all('person').find(person => person.access === 'owner')!
    team.os.box.put('person', { ...owner, email: 'SELLER' })
    expect((await enter('seller')).status).toBe(200)
    expect(team.os.box.all('person').filter(person => person.access === 'owner')).toEqual([{...owner,email:'SELLER'}])
    expect(JSON.stringify(team.os.box.all('person'))).not.toContain('fixture-only')
    for (const path of ['/api/users','/api/gia-von','/api/gia-von/bang']) {
      expect((await team.get('/api/own/shop'+path,{cookie:cookie+'; sid=other','x-pass':'other'})).status).toBe(403)
    }
    active = false
    expect((await enter('seller')).body).toBe(wrong.body)
    expect(attempts).toBe(7)
    expect(await hello()).toBeNull()
    active = true
    expect(await hello()).toBeNull()
  } finally { await team.shut(); app.close() }
})

it('requires the second step before issuing a session and consumes the pending login', async () => {
  const app = createServer(async (req,res) => {
    if (req.url === '/login') return void res.setHeader('set-cookie','pending=fixture; HttpOnly').end('{}')
    if (req.url === '/code' && req.headers.cookie === 'pending=fixture') {
      let data = ''
      for await (const chunk of req) data += chunk
      if (JSON.parse(data).pin === '123456') return void res.setHeader('set-cookie','sid=completed; HttpOnly').end('{}')
    }
    if (req.url === '/me' && req.headers.cookie === 'sid=completed') return void res.end('{"username":"seller"}')
    res.writeHead(401).end()
  })
  await new Promise<void>(resolve => app.listen(0,'127.0.0.1',resolve))
  const at = 'http://127.0.0.1:' + (app.address() as import('node:net').AddressInfo).port
  try {
    const login = running({ at, login: { signIn:'/login', current:'/me', cookie:'sid', second:{path:'/code',cookie:'pending',field:'pin'} } }).whole.login!
    const pending = await login('seller','fixture-only')
    if (typeof pending === 'number' || !('challenge' in pending)) throw Error('expected a challenge')
    expect(await login('other','','123456',pending.challenge)).toBe(401)
    expect(await login('seller','','111111',pending.challenge)).toBe(401)
    expect(await login('seller','','123456',pending.challenge)).toMatchObject({username:'seller'})
    expect(await login('seller','','123456',pending.challenge)).toBe(401)
  } finally { app.close() }
})

async function rehearsal(run: (ctx: Awaited<ReturnType<typeof setup>>) => Promise<void>) {
  const ctx = await setup()
  try { await run(ctx) } finally { await ctx.close() }
}
async function setup() {
  const dir = mkdtempSync(join(tmpdir(),'login-check-'))
  const state = { on:true, second:false, logoutStatus:200, delay:0, loginStatus:200, leaveDelay:0, unavailable:false, status: 200, seen: [] as string[], addresses: [] as string[], checks: [] as string[], logout: 0, rotate: false }
  const app = createServer(async (req,res) => {
    const cookies = req.headers.cookie ?? ''
    state.seen.push(cookies)
    if (req.url === '/login') {
      if(state.loginStatus!==200) return void res.writeHead(state.loginStatus).end()
      state.addresses.push(String(req.headers['x-forwarded-for']))
      if(state.second) return void res.setHeader('set-cookie','pending=fixture').end('{}')
      res.setHeader('set-cookie',['sid=sample-session; HttpOnly','device=sample-device; HttpOnly; Path=/login'])
      return void res.end('{}')
    }
    if(req.url==='/code' && cookies==='pending=fixture') return void res.setHeader('set-cookie','sid=sample-session').end('{}')
    if (req.url === '/logout') { await new Promise(r=>setTimeout(r,state.leaveDelay)); if(state.unavailable) return void res.writeHead(502).end(); state.logout++; return void res.writeHead(state.logoutStatus).end('{}') }
    if (req.url === '/me') {
      if(state.delay) await new Promise(r=>setTimeout(r,state.delay))
      state.checks.push(String(req.headers['x-session-check']))
      if(state.status !== 200) return void res.writeHead(state.status).end()
      return void res.end('{"username":"staff"}')
    }
    if(state.rotate) res.setHeader('set-cookie','sid=reissued; HttpOnly')
    res.end('{}')
  })
  await new Promise<void>(resolve => app.listen(0,'127.0.0.1',resolve))
  const at = 'http://127.0.0.1:' + (app.address() as import('node:net').AddressInfo).port
  const config = {signIn:'/login',current:'/me',cookie:'sid',signOut:'/logout',device:'device',owner:'',second:{path:'/code',cookie:'pending',field:'pin'}}
  let keep = sqliteKeep(dir)
  const open = () => serve({keep,seal:'fixture-only-sealing-key'.repeat(2),hands:async()=>new Response('ok'),first:()=>bare({lang:'en'}),own:{shop:doorOf(running(state.on?{at,login:config}:{at}))}})
  let os = await open(), cookie = ''
  const call = (path:string, post=false, extra='', from='192.0.2.10') => os.fetch(new Request('http://workspace.test/api/'+path,{
    headers:{origin:'http://workspace.test',cookie:[cookie,extra].filter(Boolean).join('; '),'x-forwarded-for':'192.0.2.99','content-type':'application/json'},
    ...(post ? {method:'POST',body:JSON.stringify({name:'staff',word:'sample-word'})}:{})
  }),from)
  async function login(extra='') {
    const r=await call('door/word',true,extra)
    cookie=r.headers.getSetCookie().find(x=>x.startsWith('bos='))?.split(';')[0] ?? ''
    return r
  }
  const who=async()=> (await (await call('hello')).json()).who
  const post=(path:string,body:object)=>os.fetch(new Request('http://workspace.test/api/'+path,{method:'POST',headers:{origin:'http://workspace.test',cookie,'content-type':'application/json'},body:JSON.stringify(body)}),'192.0.2.10')
  return {state,config,call,login,who,post,at,get keep(){return keep},get os(){return os},
    async restart(){await os.close(); keep=sqliteKeep(dir); os=await open()},
    async close(){await os.close();app.close();rmSync(dir,{recursive:true,force:true})}}
}
it('uses only the server address and isolates simulated address budgets',()=>rehearsal(async c=>{
  await c.login()
  expect(c.state.addresses).toEqual(['192.0.2.10'])
  const {openTries}=await import('../workspace/src/server/tries.ts')
  const budget=await openTries(c.keep,'ways')
  for(let i=0;i<40;i++) await budget.take('counter-'+i,'192.0.2.10')
  expect((await budget.take('staff','192.0.2.10')).wait).toBeGreaterThan(0)
  await new Promise(resolve=>setImmediate(resolve))
  await c.restart()
  expect((await c.call('door/word',true)).status).toBe(429)
  expect((await c.call('door/word',true,'','192.0.2.11')).status).toBe(200)
  expect(c.state.addresses).toEqual(['192.0.2.10','192.0.2.11'])
}))
it('survives unavailable identity until the grace period expires',()=>rehearsal(async c=>{
  await c.login()
  const id=await c.who()
  c.state.status=502
  expect(await c.who()).toBe(id)
  const clock=vi.spyOn(Date,'now').mockReturnValue(Date.now()+901000)
  try { expect(await c.who()).toBeNull() } finally {clock.mockRestore()}
}))
it('revalidates a sealed session after a workspace restart',()=>rehearsal(async c=>{
  await c.login()
  const id=await c.who(), count=c.state.checks.length
  expect(JSON.stringify(await c.keep.secrets.list(''))).not.toMatch(/sample-session|sample-word/)
  await c.restart()
  expect(c.state.checks.length).toBe(count)
  expect(await c.who()).toBe(id)
}))
it('keeps preferences and device cookies without accepting session changes',()=>rehearsal(async c=>{
  const first=await c.login()
  const device=first.headers.getSetCookie().find(x=>x.includes('sample-device'))?.split(';')[0]
  expect(device).toBeTruthy()
  await c.login(device)
  expect(c.state.seen).toContain('device=sample-device')
  c.state.rotate=true
  const r=await c.call('own/shop/page',false,'lang=vi; sid=ignored')
  expect(c.state.seen.some(pair => pair.includes('lang=vi') && pair.includes('sid=sample-session'))).toBe(true)
  expect(c.state.seen.join()).not.toContain('ignored')
  expect(r.headers.getSetCookie().join()).not.toContain('reissued')
  await c.call('own/shop/page')
  expect(c.state.seen.at(-1)).toContain('sid=sample-session')
}))
it('marks passive checks and closes the upstream session on local sign-out',()=>rehearsal(async c=>{
  await c.login()
  await c.who()
  await c.call('door/leave',true)
  await vi.waitFor(()=>expect(c.state.logout).toBe(1))
  expect(c.state.checks.at(-1)).toBe('passive')
}))
it('ties the configured first owner to the existing owner once',()=>rehearsal(async c=>{
  c.config.owner='staff'
  await c.restart()
  await c.login()
  expect(await c.who()).toBe('me')
  expect(c.os.box.all('person')).toHaveLength(1)
}))
it('reserves the same person before creation so an interrupted first login can resume',()=>rehearsal(async c=>{
  const put=c.os.box.put.bind(c.os.box)
  const spy=vi.spyOn(c.os.box,'put').mockImplementationOnce((...args)=>{put(...args);throw Error('simulated interruption')})
  await c.login().catch(()=>{})
  spy.mockRestore()
  await c.os.box.settled()
  await c.restart()
  await c.login()
  expect(c.os.box.all('person').filter(x=>x.name==='staff')).toHaveLength(1)
}))

it('permits only the owner emergency link and rejects pre-switch member sessions',()=>rehearsal(async c=>{
  await c.login()
  const member=await c.who()
  const open=async(id:string)=>c.post('door',{link:(await c.os.link(id)).split('/').at(-1)})
  expect((await open('me')).ok).toBe(true)
  expect((await open(member)).ok).toBe(false)
  c.state.on=false; await c.restart()
  const before=await open(member)
  expect(before.ok).toBe(true)
  const cookie=before.headers.getSetCookie()[0]!.split(';')[0]!
  c.state.on=true; await c.restart()
  const response=await c.os.fetch(new Request('http://workspace.test/api/hello',{headers:{cookie}}))
  expect((await response.json()).who).toBeNull()
}))
it('denies member app keys while the business app controls access',()=>rehearsal(async c=>{
  await c.login()
  const h=c.os.box.one('house','house')!
  c.os.box.put('house',{...h,apps:{on:true,plain:true}} as typeof h)
  const r=await c.post('apps',{what:'all',name:'fixture'})
  expect(r.status).toBe(403)
  expect((await r.json()).why).toMatch(/owner/i)
}))
it('ignores editable emails when the server names an owner',()=>rehearsal(async c=>{
  c.config.owner='staff'
  c.os.box.put('person',{id:'other',name:'staff',email:'staff',team:'',role:'',access:'member'})
  expect((await c.login()).ok).toBe(true)
  expect(await c.who()).toBe('me')
}))
it('does not debit a password attempt for upstream failures',()=>rehearsal(async c=>{
  c.state.loginStatus=502
  const r=await c.login()
  expect(r.status).toBe(503)
  expect((await r.json()).why).toMatch(/company.*not.*respond/i)
  expect(JSON.parse(await c.keep.secrets.get('limits/ways')??'[]')).toHaveLength(0)
}))
it('uses the full check after the grace period',()=>rehearsal(async c=>{
  await c.login()
  const id=await c.who()
  c.state.delay=400
  const clock=vi.spyOn(Date,'now').mockReturnValue(Date.now()+901000)
  try {expect(await c.who()).toBe(id)} finally {clock.mockRestore()}
}))
it('moves a late owner binding onto the existing owner',()=>rehearsal(async c=>{
  await c.login()
  expect(await c.who()).not.toBe('me')
  c.config.owner='staff'
  await c.restart()
  expect((await c.login()).ok).toBe(true)
  expect(await c.who()).toBe('me')
}))
it('ends local access before a slow upstream logout completes',()=>rehearsal(async c=>{
  await c.login()
  c.state.leaveDelay=500
  await c.call('door/leave',true)
  expect(c.state.logout).toBe(0)
  expect(await c.who()).toBeNull()
}))
it('retires the previous session and retries logout after an outage',()=>rehearsal(async c=>{
  await c.login()
  c.state.unavailable=true
  await c.login()
  expect((await c.keep.secrets.list('session/')).length).toBe(1)
  await new Promise(resolve=>setTimeout(resolve,100))
  c.state.unavailable=false
  await vi.waitFor(()=>expect(c.state.logout).toBe(1),{timeout:4500})
}))
it('removes stored tickets when app login is switched off',()=>rehearsal(async c=>{
  await c.login()
  c.state.on=false; await c.restart()
  expect((await c.keep.secrets.list('app-ticket/')).length).toBe(0)
}))
it('keeps new app identities distinct from editable email addresses',()=>rehearsal(async c=>{
  const code=await c.post('door/word',{name:'staff',word:'fixture',code:'expired'})
  expect((await code.json()).why).toMatch(/code/i)
  c.os.box.put('person',{id:'taken',name:'Other',email:'staff',team:'',role:'',access:'member'})
  expect((await c.login()).status).toBe(200)
  expect(await c.who()).not.toBe('taken')
}))
it('uses the existing app for sensitive actions and disallows local passwords',()=>rehearsal(async c=>{
  await c.login()
  expect((await c.call('sure',true)).status).toBe(200)
  expect(c.state.addresses.length).toBe(2)
  await vi.waitFor(()=>expect(c.state.logout).toBe(1))
  expect((await c.call('way/word',true)).status).toBe(403)
}))
it('marks the app device cookie secure over HTTPS',()=>rehearsal(async c=>{
  const r=await c.os.fetch(new Request('https://workspace.test/api/door/word',{method:'POST',headers:{origin:'https://workspace.test','content-type':'application/json'},body:JSON.stringify({name:'staff',word:'sample-word'})}))
  expect(r.headers.getSetCookie().find(line=>line.startsWith('bosAppDevice='))).toMatch(/;\s*Secure/i)
}))
async function existingKey(c: Awaited<ReturnType<typeof setup>>) {
  await c.login()
  const member=await c.who()
  c.state.on=false; await c.restart()
  const h=c.os.box.one('house','house')!
  c.os.box.put('house',{...h,apps:{on:true,plain:true}} as typeof h)
  await c.os.box.settled()
  const opened=await c.post('door',{link:(await c.os.link(member)).split('/').at(-1)})
  const cookie=opened.headers.getSetCookie()[0]!.split(';')[0]!
  const made=await c.os.fetch(new Request('http://workspace.test/api/apps',{method:'POST',headers:{cookie,origin:'http://workspace.test','content-type':'application/json'},body:JSON.stringify({name:'fixture',what:'all'})}))
  expect(made.status).toBe(200)
  const {key}=await made.json()
  const read=()=>c.os.fetch(new Request('http://workspace.test/mcp',{method:'POST',headers:{authorization:'Bearer '+key,'content-type':'application/json',accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',method:'tools/list',id:1})}))
  expect((await read()).status).toBe(200)
  return { member, read }
}
it('retires an app session when its browser opens the owner emergency link',()=>rehearsal(async c=>{
  await c.login()
  const r=await c.post('door',{link:(await c.os.link('me')).split('/').at(-1)})
  expect(r.status).toBe(200)
  expect(await c.who()).toBeNull()
}))

it('requires the app code at entry but accepts password confirmation in that session',()=>rehearsal(async c=>{
  c.state.second=true
  const b=new Browser(c.os)
  expect((await b.enter('staff','example')).code).toBe(true)
  expect(await b.who()).toBeNull()
  expect((await b.enter('staff','example','123456')).who).toBeTruthy()
  expect((await b.ask('POST','/api/sure',{word:'example'})).status).toBe(200)
}))
it('directs emergency owners to app login without spending attempts',()=>rehearsal(async c=>{
  const b=await came(c.os,'me')
  for(const lang of ['en','vi'] as const){
    c.os.box.put('house',{...c.os.box.one('house','house')!,lang})
    const r=await b.say<{why:string}>('POST','/api/sure',{word:'example'})
    expect(r.status).toBe(409)
    expect(r.why).toMatch(lang==='vi'?/đăng nhập/:/company app/)
  }
  expect(await c.keep.secrets.get('limits/sure')).toBeFalsy()
}))
it('uses app MFA only for app sessions when the house already requires it',()=>rehearsal(async c=>{
  c.os.box.put('house',{...c.os.box.one('house','house')!,twoStep:'all'})
  await c.login()
  expect(await c.who()).toBeTruthy()
  expect(await (await came(c.os,'me')).who()).toBeNull()
}))
it('refunds only the failed service call among concurrent confirmations at the same instant',()=>rehearsal(async c=>{
  const sure=await openSure({keep:c.keep,ways:{guarded:()=>true,hasStep:async()=>false,shows:async()=>false},say:en=>en,turned:()=>{}},()=>100)
  let fail!: (error: Error) => void
  const pending=new Promise<boolean>((_,reject)=>{fail=reject})
  const first=sure.prove('a','staff',{word:''},()=>pending)
  await expect(sure.prove('b','staff',{word:''})).rejects.toBeTruthy()
  fail(Error('offline'))
  await expect(first).rejects.toThrow('offline')
  expect(JSON.parse((await c.keep.secrets.get('limits/sure'))!)).toEqual([['staff',[100]]])
}))
it.each([302,404])('ends logout retries on %i',status=>rehearsal(async c=>{
  c.state.logoutStatus=status
  await c.login()
  await c.call('sure',true)
  await vi.waitFor(()=>expect(c.state.logout).toBe(1))
  await new Promise(resolve=>setTimeout(resolve,1100))
  expect(c.state.logout).toBe(1)
}))
it('closes live pages on demotion without waiting for another request',()=>rehearsal(async c=>{
  await c.login()
  const id=await c.who(), boss=await came(c.os,'me')
  const person=c.os.box.one('person',id)!
  expect((await boss.put(edit('person',person,{...person,access:'owner'}))).status).toBe(200)
  const link=await came(c.os,id)
  const reader=(await link.ask('GET','/api/follow')).body!.getReader()
  let closed=false
  const read=async()=>{while(!(await reader.read()).done){} closed=true}
  const done=read()
  try {
    expect((await boss.put(edit('person',c.os.box.one('person',id)!,person))).status).toBe(200)
    await vi.waitFor(()=>expect(closed).toBe(true),{timeout:500})
  } finally {await reader.cancel();await done}
}))
it('ends pre-switch phone alerts alongside the old browser',()=>rehearsal(async c=>{
  await c.login()
  const id=await c.who()
  c.state.on=false; await c.restart()
  const b=await came(c.os,id)
  expect(await b.who()).toBe(id)
  const session=JSON.parse((await c.keep.secrets.list('session/'))[0]![1]).id
  await c.keep.secrets.put('phone/test',JSON.stringify({id:'test',person:id,session}))
  c.state.on=true; await c.restart()
  expect(await c.keep.secrets.list('phone/')).toEqual([])
}))
it('disables browser, link, AI key, Telegram, WhatsApp, calendar, phone alerts and live pages for one member',()=>rehearsal(async c=>{
  const {member:id,read}=await existingKey(c)
  for(const way of ['telegram','whatsapp']) {
    await c.keep.secrets.put('chat/'+way,JSON.stringify({id:way,person:id,way,to:'test',at:1,heard:1,told:[]}))
  }
  c.os.box.put('house',{...c.os.box.one('house','house')!,chats:{from:['telegram','whatsapp'],most:50000}})
  c.os.box.put('agenda',{...defaultRules,phone:true})
  const subscription='k'.repeat(43)
  c.os.box.put('feed',{id,from:[],subscription})
  await c.os.box.settled()
  c.state.on=true; await c.restart()
  expect((await read()).status).toBe(403)
  await c.login()
  expect(await c.who()).toBe(id)
  const session=JSON.parse((await c.keep.secrets.list('session/'))[0]![1]).id
  await c.keep.secrets.put('phone/test',JSON.stringify({id:'test',person:id,session}))
  await c.restart()
  for(const way of ['telegram','whatsapp']) expect.soft((await c.post('chats',{way})).status,way).toBe(403)
  const link=(await c.os.link(id)).split('/').at(-1)
  const reader=(await c.call('follow')).body!.getReader()
  c.state.status=401
  expect(await c.who()).toBeNull()
  expect(await c.keep.secrets.list('chat/')).toEqual([])
  await vi.waitFor(async()=>expect(await c.keep.secrets.list('phone/')).toEqual([]))
  expect((await read()).status).toBe(403)
  expect((await c.post('door',{link})).status).toBe(410)
  expect((await c.call('cal/ics/'+subscription)).status).toBe(403)
  while(!(await reader.read()).done){}
}))

it('cancels an open app connection when the member is disabled',()=>rehearsal(async c=>{
  const b=new Browser(c.os)
  await b.enter('staff','example')
  const connection=wireOf(await b.ask('GET','/api/own/shop/socket',undefined,{origin:'http://team.test',upgrade:'websocket'}))
  expect(connection).toBeTruthy()
  c.state.status=401
  expect(await b.who()).toBeNull()
  expect(connection?.signal?.aborted).toBe(true)
}))

it('signs in to an app that calls the name by another word and says who is in deeper down', async () => {
  let live = false
  const sent: unknown[] = []
  const app = createServer(async (req, res) => {
    if (req.url === '/login') {
      let body = ''
      for await (const chunk of req) body += chunk
      const given = JSON.parse(body); sent.push(Object.keys(given))
      if (given.email?.toLowerCase() !== 'ann@made-up.invalid' || given.password !== 'fixture-only') return void res.writeHead(401).end()
      live = true
      return void res.setHeader('set-cookie', 'sid=fixture; HttpOnly; Path=/').end('{}')
    }
    if (req.url === '/out') { live = false; return void res.end('{}') }
    if (!live || req.headers.cookie !== 'sid=fixture') return void res.writeHead(401).end()
    res.end('{"data":{"user":{"email":"ann@made-up.invalid"}}}')
  })
  await new Promise<void>(resolve => app.listen(0, '127.0.0.1', resolve))
  const at = 'http://127.0.0.1:' + (app.address() as import('node:net').AddressInfo).port
  const config = { signIn: '/login', current: '/me', cookie: 'sid', signOut: '/out', field: 'email', who: 'data.user.email' }
  const team = await house({ shop: doorOf(running({ at, login: config })) })
  try {
    const signed = await team.get('/api/door/word', { cookie: '', 'content-type': 'application/json' }, { method: 'POST', body: JSON.stringify({ name: 'Ann@made-up.invalid', word: 'fixture-only' }) })
    expect(signed.status).toBe(200)
    expect(sent).toEqual([['email', 'password']])
    expect(team.os.box.one('person', JSON.parse(signed.body).who)?.name).toBe('ann@made-up.invalid')
    const cookie = String(signed.headers['set-cookie']).split(';')[0]!
    await team.get('/api/door/leave', { cookie }, { method: 'POST' })
    await vi.waitFor(() => expect(live).toBe(false))
  } finally { await team.shut(); app.close() }
  expect(() => running({ at, login: { ...config, who: 'data..email' } })).toThrow('Invalid app login fields')
  expect(() => running({ at, login: { ...config, field: 'password' } })).toThrow('Invalid app login fields')
})
