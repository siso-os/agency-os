#!/usr/bin/env node
// npm run follow [-- --every 60] is one timer tick. npm start owns the running child and follows one atomic release pointer.
import { fork, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { constants, closeSync, copyFileSync, cpSync, existsSync, fstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { BACK_DIR, fetchRelease, TAG_RE } from './three.mjs'
import { readLock } from './laid.mjs'

const root = process.cwd(), data = resolve(process.env.DATA || 'data'), state = join(root, '.follow')
const self = fileURLToPath(import.meta.url), node = process.execPath
const read = file => JSON.parse(readFileSync(file,'utf8'))
const get = (name, fallback) => existsSync(join(state,name)) ? read(join(state,name)) : fallback
function save(name,value) {
  const path=join(state,name), temp=path+'.'+process.pid
  writeFileSync(temp,JSON.stringify(value),{mode:0o600,flush:true})
  renameSync(temp,path)
}
const active = () => get('live.json',{dir:root})
export function installation(dir) {
  const lock = readLock(dir), open = Object.keys(lock?.open ?? {}).length
  if (!open) return {version: lock?.kit}
  // Earlier updaters already stamped the target onto an unresolved installation.
  return {version: lock.pending ? lock.kit : 'partial', target: lock.pending ?? lock.kit, open}
}
const installed = dir => {
  const state = installation(dir)
  return state.open ? 'partial' : state.version
}
const entry = dir => join(dir,'dist-server/start.js')
const clean = () => {
  const { FOLLOW_KEY, ...env }=process.env
  return env
}
export function keyOf(folder=data) {
  if(process.env.FOLLOW_KEY) return process.env.FOLLOW_KEY
  const fd=openSync(join(folder,'follow.key'),constants.O_RDONLY|constants.O_NOFOLLOW)
  try {
    const file=fstatSync(fd)
    if(!file.isFile() || file.uid!==process.getuid() || (file.mode&0o777)!==0o600 || file.size>128) throw Error('Use a private 0600 key file')
    return readFileSync(fd,'utf8').trim()
  } finally { closeSync(fd) }
}
export async function health(port,version,requireShop=false) {
  const local='http://127.0.0.1:'+port
  const ask=path=>fetch(local+path,{headers:{connection:'close','x-shop':'1'},redirect:'manual',signal:AbortSignal.timeout(5000)})
  let up=false, checkout=false, shop=false
  try {
    const live=await ask('/health'), tag=await ask('/health?version=1')
    // Older servers never said. They must still pass both shop checks.
    const {version:running,shop:enabled=true}=await tag.json()
    if(!live.ok || await live.text()!=='ok' || !tag.ok || running!==version || typeof enabled!=='boolean') return {up,checkout,shop}
    if(!enabled) return {up:!requireShop,checkout:!requireShop,shop:false}
    shop=true
    const front=await ask('/s/')
    up=front.ok && !!(await front.text()).length
    let page=await ask('/s/checkout')
    if(page.status===303 && page.headers.get('location')==='/s/cart') page=await ask('/s/cart')
    checkout=page.ok && page.headers.get('content-type')?.includes('html')===true && !!(await page.text()).length
  } catch { /* not ready or not healthy */ }
  return {up,checkout,shop}
}
const healthy = result => result.up && result.checkout
function serve(dir,trial=false) {
  const env={...clean(),DATA:data,FOLLOW_VERSION:installed(dir),...(trial?{PORT:'0',HOST:'127.0.0.1',ADDRESS:''}:{})}
  // A pending candidate can answer health, but cannot claim a scheduled job before acceptance.
  if(trial) env.PROBE_ONLY='1'
  else if(get('pending.json')?.next===dir) env.WRITERS_PAUSED_FILE=join(state,'pending.json')
  return fork(entry(dir),[],{cwd:dir,env,stdio:['ignore',trial?'ignore':'inherit',trial?'ignore':'inherit','ipc']})
}
async function stop(child) {
  if(child.exitCode!==null || child.signalCode) return
  const ended=once(child,'exit')
  child.kill('SIGTERM')
  const timer=setTimeout(()=>child.kill('SIGKILL'),8000)
  try { await ended } finally { clearTimeout(timer) }
}
async function trial(requireShop) {
  const child=serve(root,true)
  try {
    const [{port}]=await Promise.race([once(child,'message'),once(child,'exit').then(()=>{throw Error('Startup failed')})])
    if(!healthy(await health(port,installed(root),requireShop))) throw Error('Checkout or health failed')
  } finally { await stop(child) }
}
// Keep one writer on the real database. A probe runs with a throwaway copy on a private network.
export function openState(folder=state) {
  mkdirSync(folder,{recursive:true,mode:0o700})
  // Ignore each entry here, including entire backups and releases. An unanchored *
  // also hides every source file from Tailwind when building inside a release.
  const ignore=join(folder,'.gitignore')
  if(!existsSync(ignore) || readFileSync(ignore,'utf8')==='*\n') {
    const temp=ignore+'.'+process.pid
    writeFileSync(temp,'/*\n')
    renameSync(temp,ignore)
  }
}
async function start(args) {
  const enrolled=existsSync(join(root,'own/follow.json'))
  if(!enrolled || args.length) {
    const dir=enrolled?active().dir:root
    const child=fork(entry(dir),args,{cwd:dir,execArgv:['--no-warnings'],env:{...clean(),DATA:data,APP_VERSION:installed(dir) ?? process.env.APP_VERSION},stdio:'inherit'})
    for(const sig of ['SIGTERM','SIGINT']) process.once(sig,()=>child.kill(sig))
    const [code]=await once(child,'exit')
    process.exitCode=code??1
    return
  }
  openState()
  let closing=false
  const end=()=>{closing=true}
  process.on('SIGTERM',end); process.on('SIGINT',end)
  while(!closing) {
    const {dir}=active(), child=serve(dir)
    child.once('message',({port})=>save('ready.json',{dir,port}))
    try {
      while(!closing && active().dir===dir) {
        if(child.exitCode!==null || child.signalCode) {
          // An unsuccessful switch can still be reversed by the follower on its next tick.
          const pending=get('pending.json')
          if(pending?.next!==dir) throw Error('House exited')
          save('live.json',pending.before)
          break
        }
        await wait(200)
      }
    } finally { await stop(child) }
  }
}
async function check(dir,waitForSwitch=false) {
  const end=Date.now()+(waitForSwitch?30000:0)
  do {
    const ready=get('ready.json')
    if(ready?.dir===dir) {
      const result=await health(ready.port,installed(dir))
      if(healthy(result) || !waitForSwitch) return result
    }
    if(!waitForSwitch || active().dir!==dir) break
    await wait(250)
  } while(Date.now()<end)
  return {up:false,checkout:false}
}
function run(command,args,cwd,env=clean(),timeout=900000) {
  return execFileSync(command,args,{cwd,env,timeout,encoding:'utf8',maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']})
}
function totals(dir) {
  const {at,currency,days}=JSON.parse(run(node,['--no-warnings',entry(dir),'store-totals'],dir,{...clean(),DATA:data}))
  return {at,currency,days:days.map(({day,orders,sales})=>({day,orders,sales}))}
}
// A health report never reads the order database unless the business opted in.
export function receipt(status, shareTotals, readTotals) {
  return shareTotals === true ? {...readTotals(), ...status} : status
}
export function reporter({desk,store},key) {
  const url=new URL('/in/stores',desk)
  if((url.protocol!=='https:' && !(url.protocol==='http:' && url.hostname==='127.0.0.1')) || url.username || url.password ||
    !/^[\w-]{24}$/.test(key) || !/^[\w-]+$/.test(store)) throw Error('Check the desk and store configuration')
  url.searchParams.set('id',store)
  return async body=>{
    const res=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{connection:'close',authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify(body)})
    if(!res.ok) throw Error('Report rejected')
    return res.json()
  }
}
async function stage({before,next,job,back},requireShop) {
  let phase='snapshot'
  try {
    const {snapshotOnce}=await import(pathToFileURL(join(root,'ops/restore/backup-sqlite.mjs')))
    const archiveDir=join(state,'backups'), copy=snapshotOnce({dataDir:data,archiveDir,keep:3})
    if(!back) {
      // A whole-house update takes the kit it is run from. Resolve and verify that exact tag first.
      phase='release'
      const kit=fetchRelease(job.to)
      if(!kit || read(join(kit,'RELEASE.json')).tag!==job.to) throw Error('Missing release')
      for(const part of readdirSync(before.dir)) {
        if(['.git','.follow','node_modules','dist','dist-server','data','own',BACK_DIR,'.os-kit-new','.online'].includes(part) || join(before.dir,part)===data) continue
        cpSync(join(before.dir,part),join(next,part),{recursive:true})
      }
      cpSync(join(root,'own'),join(next,'own'),{recursive:true})
      phase='update'
      const update=JSON.parse(run(node,['--no-warnings',join(kit,'bos/bin/update.mjs'),next,'--to',job.to,'--json'],next))
      if(update.dbStepAdded || update.clashes?.length || installed(next)!==job.to) throw Error('Manual update needed')
      // Use installed dependencies. A dependency change that needs an install fails the build without changing live modules.
      symlinkSync(realpathSync(join(root,'node_modules')),join(next,'node_modules'),'dir')
      phase='build'
      run('nice',['-n','15','npm','run','build'],next,{...clean(),DATA:join(next,'.trial'),RAYON_NUM_THREADS:'1'})
      // The app's one check, the same GitHub runs on a pull request, on the build that is about to go live: every page opened, nothing pressed
      // (pressing every button is done before a version is given out, not on a client's machine). Red stops the release.
      // Each of its steps has its own time limit, and the old version goes on serving while it runs.
      phase='check'
      const checkApp=join(next,'blocks/bos/bin/check-app.mjs')
      if(existsSync(checkApp)) {
        try { run('nice',['-n','15',node,'--no-warnings',checkApp,'--built','--json',join(state,'check.json')],next,{...clean(),DATA:join(next,'.trial')},3600000) }
        catch(error) { console.error(String(error.stdout ?? '').trim().split('\n').filter((line)=>/^(FAIL|NOT MEASURED|RED)/.test(line)).join('\n')); throw Error('The check is red') }
      }
    }
    if(installation(next).open) throw Error('Resolve open files before switching releases')
    const probe=mkdtempSync(join(state,'trial-'))
    const env={...clean(),DATA:probe}
    try {
      copyFileSync(join(archiveDir,copy.snapshot),join(probe,'business.db'))
      if(existsSync(join(archiveDir,'seal.key'))) copyFileSync(join(archiveDir,'seal.key'),join(probe,'seal.key'))
      phase='candidate checkout'
      run('bwrap',['--die-with-parent','--unshare-net','--unshare-pid','--ro-bind','/','/','--dev','/dev','--proc','/proc',
        '--tmpfs','/tmp','--bind',probe,probe,'--chdir',next,node,'--no-warnings',self,'--trial',...(requireShop?['--require-shop']:[])],next,env,60000)
    } finally { rmSync(probe,{recursive:true,force:true}) }
  } catch(error) {console.error('Rejected at '+phase); throw error}
}
// The updater can outlive either server. Record its decision in the existing
// house, never the probe copy. A failed observer cannot change that decision.
export async function versionEvent(dir, phase, version, folder=data) {
  const file = join(dir, 'src/server/foundation.ts'), store = join(folder, 'business.db')
  if (!existsSync(file) || !existsSync(store) || process.env.PROBE_ONLY === '1') return
  let db
  try {
    const host = await import(pathToFileURL(file).href)
    if (!host.activityTable) return
    db = new DatabaseSync(store)
    db.exec('PRAGMA busy_timeout=5000; BEGIN IMMEDIATE')
    db.exec(host.activityTable)
    await host.version(phase, version, { beside: work => work((sql, ...args) => db.prepare(sql).all(...args)) })
    db.exec('COMMIT')
  } catch { console.warn('Could not record version activity.') }
  finally { db?.close() }
}
async function follow(every) {
  const config=read(join(root,'own/follow.json')), post=reporter(config,keyOf())
  const report=async()=>{
    const {dir,run,failed}=active(), status=installation(dir)
    const live=await check(dir)
    const body={at:Date.now(),...status,up:live.up,checkout:live.checkout,...(run?{run,failed}:{})}
    const response=await post(receipt(body,config.shareTotals,()=>totals(dir)))
    save('last.json',Date.now())
    return {response,live,open:status.open}
  }
  async function revert({before,job,next}) {
    if(active().dir===next || active().dir===before.dir) {
      save('live.json',{...before,run:job.run,failed:true})
      await check(before.dir,true)
    }
    rmSync(join(state,'pending.json'),{force:true})
    await versionEvent(before.dir, 'rollback', job.to)
    await report()
    console.log('Previous version retained. Failure reported.')
  }
  const interrupted=get('pending.json')
  if(interrupted) return revert(interrupted)
  if(Date.now()-get('last.json',0)<every*1000) return
  const before=active(), {response:job,live,open}=await report()
  if(open) { console.error('Release on hold. Resolve '+open+' open files before updating.'); return }
  if(!job.run) return
  if(!healthy(live) || !TAG_RE.test(job.to) || installed(before.dir)!==job.from || active().dir!==before.dir) throw Error('Ineligible assignment')
  const previous=before.previous
  const back=previous && installed(previous)===job.to
  const next=back?previous:mkdtempSync(join(state,'release-')), pending={before,next,job,back:!!back}
  save('pending.json',pending)
  try {
    await versionEvent(before.dir, 'start', job.to)
    await stage(pending,live.shop)
    // Ask again after building. A hold, a stopped run, or a local move cancels this offer.
    const {response:again,live:still}=await report()
    if(installation(next).open || installed(next)!==job.to || !healthy(still) || installed(before.dir)!==job.from || active().dir!==before.dir ||
      again.run!==job.run || again.from!==job.from || again.to!==job.to) throw Error('Assignment changed')
    save('live.json',{dir:next,previous:before.dir,run:job.run,failed:false})
    const switched=await check(next,true)
    if(!healthy(switched) || ((live.shop || still.shop) && !switched.shop)) throw Error('Live check failed')
    await versionEvent(next, back ? 'rollback' : 'worked', back ? job.from : job.to)
  } catch(error) {
    if(['Assignment changed','Live check failed'].includes(error.message)) console.error('Rejected at '+error.message)
    return revert(pending)
  }
  rmSync(join(state,'pending.json'))
  await report()
  console.log('Now serving '+job.to)
}
async function main([mode,...args]) {
  // Signed receiver installations own the service, including the write barrier on restart.
  if(existsSync(join(data,'machine.owner'))) throw Error('Use the signed release service')
  if(mode==='--start') return start(args)
  if(mode==='--trial') return trial(args.includes('--require-shop'))
  const every=mode==='--every'?Number(args[0]??60):0
  if((mode && mode!=='--every') || args.length>1 || !Number.isSafeInteger(every) || every<0) throw Error('Use --every [seconds]')
  openState()
  // The kernel drops SQLite's write lock even on SIGKILL. The durable pending file survives.
  const lock=new DatabaseSync(join(state,'tick.db'))
  try { lock.exec('BEGIN IMMEDIATE'); await follow(every) } finally { lock.close() }
}
if(process.argv[1] && realpathSync(process.argv[1])===realpathSync(fileURLToPath(import.meta.url)))
  main(process.argv.slice(2)).catch(()=>{console.error('Store check failed. Verify configuration, release, build and checkout.');process.exitCode=1})
