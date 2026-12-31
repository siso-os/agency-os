#!/usr/bin/env node
// Write a non-indexed site record and a practice shop from the desk's Download draft.
// node bos/bin/stores.mjs <draft.json> <new folder> [country city [public-house-folder]]
import { cpSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

export function exportStore(draft, dir, country=draft.country??'xx', city=draft.city??'unknown', folder) {
  const {title:name,address,trade,logo}=draft
  const ok = s => typeof s==='string' && /^[a-z0-9][a-z0-9-]*$/.test(s)
  if (typeof address!=='string' || !/^(?:[a-z0-9-]+\.)+[a-z]{2,63}$/.test(address) ||
    typeof name!=='string' || !name.trim() || !/^[a-z]{2}$/.test(country) || !ok(city)) throw Error('Check draft name, address, country and city')
  const key=createHash('sha256').update(address).digest('hex').slice(0,10)
  const slug= draft.slug ?? (address.replace(/\./g,'-').slice(0,50)+'-'+key)
  const id=draft.factoryId??[country,city,slug].join('-')
  const kit=draft.kit??'storefront-pattern'
  if (!ok(slug) || slug.length>63 || /^(sites|www|claim)$/.test(slug) || slug.endsWith('-') || !/^[a-z]{2}-[a-z0-9-]+$/.test(id) ||
    !ok(kit) || kit==='custom') throw Error('Check site ID, slug and kit. Custom code needs its own build.')
  const colours=draft.colours.filter(c=>/^#[a-f0-9]{6}$/i.test(c))
  const canonical='https://'+address+'/'
  const site={schema:'site.json/1',id,slug,country,city,kit,status:'held',index:false,canonical,seed:parseInt(key.slice(0,7),16),
    business:{name,category:trade,kind_en:trade,kind_vi:trade,district:'',maps_url:'',address:draft.street??'',area:draft.area??''},tokens:{colours},logo,source:{dataset:'agency-os',record:address}}
  const shop={name,title:name,about:trade,origin:canonical.slice(0,-1),currency:'GBP',practice:'Draft. No orders or payments.',
    fonts:[],test:{id:'draft',goal:'bag'},mark:'name',wordmark:'name',menu:[{say:'Shop',to:'/shop/'}],kinds:[],sets:[],guides:{},house:[],
    foot:{say:name,links:[],note:'Draft'},returns:'Draft',delivery:[{id:'draft',say:'Draft',when:'Unavailable',price:0}],
    home:[{kind:'grid',title:name,to:'/shop/',items:[]}]}
  // Only an operator-supplied public build folder. Never resolve a client-controlled path or copy the house database.
  const write=(file,value)=>writeFileSync(join(dir,file),JSON.stringify(value,null,2)+'\n')
  if (folder && (!draft.house || basename(resolve(folder))!==draft.house || lstatSync(folder).isSymbolicLink()))
    throw Error('Choose the public shop folder named after this house.')
  mkdirSync(dir)
  mkdirSync(join(dir,'site'))
  mkdirSync(join(dir,'shop'))
  write('site/site.json',site)
  if (folder) {
    const filter=path=>{
      if (lstatSync(path).isSymbolicLink()) throw Error('A public shop folder must contain no links.')
      return true
    }
    const config=join(folder,'shop.json')
    filter(config)
    const front=JSON.parse(readFileSync(config,'utf8'))
    for (const part of ['products.json','shelf.json','media','art','fonts','theme.css'])
      cpSync(join(folder,part),join(dir,'shop',part),{recursive:true,filter})
    write('shop/shop.json',{...front,name,origin:shop.origin,practice:shop.practice})
    return
  }
  for(const part of ['media','art','fonts']) mkdirSync(join(dir,'shop',part))
  write('shop/shop.json',shop)
  write('shop/products.json',[])
  write('shop/shelf.json',{})
  write('shop/media/photos.json',{})
  writeFileSync(join(dir,'shop/theme.css'),':root { --face: system-ui; --accent: '+(colours[0]??'#174237')+'; }\n')
  const escaped=name.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  writeFileSync(join(dir,'shop/art/name.svg'),'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 40"><text y="30" font-size="24">'+escaped+'</text></svg>')
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const [, , source, dir, country, city, folder]=process.argv
  if(!source || !dir) throw Error('node bos/bin/stores.mjs <draft.json> <new folder> [country city [public-house-folder]]')
  exportStore(JSON.parse(readFileSync(source,'utf8')),dir,country,city,folder)
  console.log('Wrote site/site.json and shop/ in '+dir+(folder ? ' (practice only)' : '. Supply the public house folder to build the shop.'))
}
