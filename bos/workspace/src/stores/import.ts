// origin: siso build. Only the public identity is carried across. A row never imports inventory, customers or instructions.
import { newId, type Reached } from '../base/model.ts'
import type { Box } from '../base/box.ts'
import { readWebsite, wordsOf } from '../website/read.ts'
import { tradeOf } from '../website/trade.ts'
import { version } from './updates.ts'
import type { Draft, Store } from './kinds.ts'

export function addressOf(value: unknown) {
  if (typeof value !== 'string' || !value || value.length > 500 || /[\s@\\?#]/.test(value)) return
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : 'https://'+value)
    const name = url.hostname.replace(/^www\./, '').replace(/\.$/, '')
    if (!url.port && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(name)) return name
  } catch { return }
}
export const textOk = (v: unknown): v is string => typeof v === 'string' && v.length <= 150 && !!v.trim() && !/^[=+@-]|[<>\x00-\x1f]/.test(v.trim())
const colour = (c: unknown): c is string => typeof c === 'string' && /^#[a-f\d]{6}$/i.test(c)
const logoOk = (v: unknown): v is string => typeof v === 'string' && /^https:\/\//.test(v) && !!addressOf(v)
const fields = ['title','address','client','trade','house','country','city','slug','factoryId','kit','street','area']
export function valid(s: Store) {
  return (!('house' in s) || version(s.house)) && Number.isSafeInteger(s.at) && Object.keys(s).every(k => fields.includes(k) || ['id','by','at','colours','logo','history'].includes(k)) &&
    [s.title,s.address,s.client,s.trade].every(textOk) && addressOf(s.address) === s.address &&
    fields.every(k => !(k in s) || textOk(s[k as keyof Store])) && (!('logo' in s) || logoOk(s.logo)) &&
    Array.isArray(s.colours) && s.colours.length <= 6 && s.colours.every(colour) && Array.isArray(s.history) && !s.history.length
}
type Row = {line:number; draft?:Draft; why?:'bad'|'duplicate'|'formula'|'large'}
const plain = (v:unknown) => typeof v === 'string' ? v.trim() : ''
function cells(line:string) {
  const out:string[] = []
  let part = '', quoted = false
  for (let i=0; i<line.length; i++) {
    const c=line[i]!
    if (c === '"' && quoted && line[i+1] === '"') { part+='"'; i++ }
    else if (c === '"') quoted=!quoted
    else if (!quoted && (c===',' || c==='\t')) { out.push(part.trim()); part='' }
    else part+=c
  }
  return quoted ? [] : [...out,part.trim()]
}
type Fields = Record<string,unknown>
const obj = (x:unknown): Fields => x && typeof x==='object' && !Array.isArray(x) ? x as Fields : {}
export function rowsOf(source:string, known:readonly Store[]): Row[] {
  const raw=source.trim(), seen=new Set(known.map(s=>s.address))
  if (raw.length > 2_000_000) return [{line:1,why:'large'}]
  let list:unknown[], headers=['address','name','client','colour','trade','house'], start=1
  const json=/^[{[]/.test(raw)
  if (json) {
    try { const got: unknown=JSON.parse(raw); list=Array.isArray(got)?got:[got] }
    catch { list=raw.split(/\r?\n/).map(line=>{try{return JSON.parse(line)}catch{return null}}) }
  } else {
    const lines=raw ? raw.split(/\r?\n/).map(cells) : []
    if (lines[0]?.some(k=>/^(address|website|url|canonical)$/i.test(k))) { headers=lines.shift()!.map(k=>k.toLowerCase()); start++ }
    list=lines.map(parts=>parts.some(p=>/^[=+@-]/.test(p)) ? false : Object.fromEntries(headers.map((k,i)=>[k,parts[i]])))
  }
  return list.slice(0,1001).map((item,i):Row=>{
    const line=i+start, r=obj(item), b=obj(r.business), token=obj(r.tokens)
    if(i===1000) return {line,why:'large'}
    if(item===false) return {line,why:'formula'}
    if(json && (r.schema!=='site.json/1'|| !textOk(b.name))) return {line,why:'bad'}
    const address=addressOf(r.canonical || r.website || r.url || r.address)
    if(!address) return {line,why:'bad'}
    if(seen.has(address)) return {line,why:'duplicate'}
    const title=plain(b.name)||plain(r.name)||address.split('.')[0]!
    const palette=r.colour || r.color || token.colours || token.palette
    const colours=(Array.isArray(palette)?palette:[palette]).filter(colour).slice(0,6)
    const logo=r.logo || b.logo
    const draft:Draft={address,title,client:plain(r.client)||title,trade:plain(b.category)||plain(r.trade)||'shop',colours,
      ...(logoOk(logo)?{logo}:{}), ...(plain(r.house)?{house:plain(r.house)}:{})}
    if(json) for(const [k,v] of Object.entries({factoryId:r.id,slug:r.slug,country:r.country,city:r.city,kit:r.kit,street:b.address,area:b.area})) {
      if(textOk(v)) Object.assign(draft,{[k]:v})
    }
    if(!valid({...draft,id:'',at:1,by:'',history:[]})) return {line,why:'bad'}
    seen.add(address)
    return {line,draft}
  })
}
export async function enrich(draft:Draft, reach:(at:string)=>Promise<Reached>) {
  const page=await reach('https://'+draft.address+'/'), seen=readWebsite(await wordsOf(page),page.at)
  const logo=seen.marks.map(m=>m.url).find(logoOk), trade=tradeOf(seen.words)
  const title=draft.title===draft.address.split('.')[0] && textOk(seen.name) ? seen.name : draft.title
  return {...draft,title,client:draft.client===draft.title?title:draft.client,
    colours:draft.colours.length?draft.colours:seen.colours.filter(colour).slice(0,6),
    ...(logo && !draft.logo ? {logo}:{}), ...(trade && draft.trade==='shop'?{trade:trade.id}:{})}
}
export function make(box:Box, draft:Draft) {
  if(box.all('stores').some(s=>s.address===draft.address)) return
  const one={...draft,id:newId(),by:box.me,at:Date.now(),history:[]}
  if(valid(one)) return box.put('stores',one)
}
