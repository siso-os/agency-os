#!/usr/bin/env node
// node bos/bin/stores-static.mjs <desk business.db> <fronts> <new output> [siso checkout]
// Each <fronts>/<store>/ has a published/ mirror and <tag>/shop/ or <tag>/site/ from stores.mjs.
// Only the current ring is read. No keys, remote requests, writes to the agency or promotion of the ring.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

function inventory(dir) {
  const map=new Map()
  for(const file of readdirSync(dir,{recursive:true,withFileTypes:true})) {
    if(file.isSymbolicLink()) throw Error('Static trees may not contain links')
    const path=join(file.parentPath,file.name)
    if(file.isFile()) map.set(path.slice(dir.length+1),createHash('sha256').update(readFileSync(path)).digest('hex'))
  }
  return map
}
function current(db) {
  const last=db.prepare("SELECT value FROM items WHERE kind='storeRun' ORDER BY json_extract(value,'$.at') DESC LIMIT 1").get()
  return last && JSON.parse(last.value)
}
const version=dir=>JSON.parse(readFileSync(join(dir,'agency-release.json'),'utf8')).version
const allowed=s=>typeof s==='string' && /^[a-zA-Z0-9][\w.+-]{0,63}$/.test(s)
export function dryRing(file,fronts,output,repo=resolve(import.meta.dirname,'../../../..')) {
  const db=new DatabaseSync(file,{readOnly:true}), factory=join(repo,'agency/factory/sites/bin')
  const env={PATH:process.env.PATH,LANG:'C.UTF-8',HOME:output}
  const run=(command,args)=>execFileSync(command,args,{env,encoding:'utf8',stdio:['ignore','pipe','pipe']})
  try {
    const wave=current(db)
    if(wave?.state!=='running') throw Error('No active ring')
    mkdirSync(output)
    const results=[]
    for(const job of wave.results) {
      const id=job.store
      if(job.ring!==wave.ring || job.state!=='sent' || !allowed(id) || !allowed(job.to)) continue
      const input=join(fronts,id), source=join(input,job.to), live=join(input,'published')
      if(!existsSync(source)) continue
      const stillAssigned=()=>{
        const now=current(db), row=db.prepare("SELECT value FROM items WHERE kind='stores' AND id=?").get(id)
        const store=row && JSON.parse(row.value)
        return now?.id===wave.id && now.state==='running' && now.ring===wave.ring &&
          now.results.some(r=>r.store===id && r.state==='sent' && r.from===job.from && r.to===job.to) &&
          store?.house && !store.hold && store.signal?.version===job.from && version(live)===job.from
      }
      if(!stillAssigned()) {results.push({id,skipped:true});continue}
      const before=inventory(live), out=join(output,id), shop=join(source,'shop'), site=join(source,'site')
      if(existsSync(shop)===existsSync(site)) throw Error('Choose one builder per store')
      if(existsSync(shop)) run(process.execPath,[join(repo,'packages/shop/bin/shop.mjs'),'build',shop,out])
      else {
        const records=readdirSync(site)
        if(records.length!==1 || records[0]!=='site.json') throw Error('One site record per store')
        const record=JSON.parse(readFileSync(join(site,'site.json'),'utf8'))
        if(!allowed(record.kit) || record.kit==='custom' || (record.pages_project && !allowed(record.pages_project))) throw Error('Use a factory kit')
        const scratch=join(output,'.factory-'+id)
        run(process.execPath,[join(factory,'build.mjs'),'--sites',site,'--out',scratch,'--layout','pages'])
        const pages=readdirSync(scratch,{withFileTypes:true}).filter(f=>f.isDirectory() && !f.name.startsWith('_') && f.name!=='claim')
        if(pages.length!==1) throw Error('Expected one complete Pages folder')
        renameSync(join(scratch,pages[0].name),out)
        rmSync(scratch,{recursive:true,force:true})
      }
      writeFileSync(join(out,'agency-release.json'),JSON.stringify({version:job.to}))
      const after=inventory(out)
      const changed=[...after].filter(([path,hash])=>before.get(path)!==hash).map(([path])=>path)
      const removed=[...before.keys()].filter(path=>!after.has(path))
      if(!stillAssigned() || JSON.stringify([...before])!==JSON.stringify([...inventory(live)])) throw Error('The store moved while building')
      // The publisher also checks the account when credentials exist. A path under a fresh directory guarantees its offline dry-run branch.
      const plan=run('python3',[join(factory,'deploy.py'),'--input',out,'--shard',id,'--dry-run','--credentials',join(output,'.no-credentials')])
      results.push({id,from:job.from,to:job.to,changed,removed,plan:plan.trim()})
    }
    writeFileSync(join(output,'plan.json'),JSON.stringify({run:wave.id,ring:wave.ring,results},null,2))
    return results
  } finally { db.close() }
}
if(process.argv[1] && realpathSync(process.argv[1])===realpathSync(fileURLToPath(import.meta.url))) {
  const args=process.argv.slice(2).map(p=>resolve(p))
  if(args.length<3 || args.length>4) throw Error('Give the desk database, fronts, a new output folder and optionally the repo')
  for(const row of dryRing(...args)) console.log(row.id,row.skipped?'skipped':row.changed.length+' changed, '+row.removed.length+' removed. '+row.plan)
}
