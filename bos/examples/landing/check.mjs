import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {landing,origins} from '../../workspace/src/outside/sections/sections.ts'
const load = page=>JSON.parse(readFileSync(new URL(page+'.json', import.meta.url),'utf8'))
const shop=load('shop'),agency=load('agency'),cafe=load('cafe')
const host={demo:false,picture:id=>'/img/'+id,product:id=>'/s/products/'+id,subscribe:'/n/#get',booking:'/front/book'}
const render=(page,opts={})=>landing(page,{...host,...opts}).body
assert.equal(Object.keys(origins).length,12)
assert.match(render(shop),/href="\/s\/products\/lamp"/)
assert.match(render(shop),/action="\/n\/#get" method="post"/)
assert.match(render(shop),/name="mail"/)
assert.match(render(agency),/href="\/front\/book"/)
assert.throws(()=>render(shop,{product:undefined}),/Missing shop/)
assert.throws(()=>render(shop,{subscribe:undefined}),/Missing newsletter/)
assert.throws(()=>render(agency,{booking:undefined}),/Missing booking/)
assert.throws(()=>render(shop,{picture:()=>'//remote.invalid'}),/local route/)
assert.throws(()=>render(agency,{booking:'javascript:alert(1)'}),/local route/)
assert.throws(()=>render(shop,{subscribe:'//remote.invalid'}),/local route/)
for (const changes of [{v:2},{kind:'popup'},{plan:'"bad'},{id:'letters'},{id:'bad id'},{photo:{asset:'../private',alt:'x'}},{action:{target:'gone',label:'x'}}]){
  const p=structuredClone(shop)
  Object.assign(p.sections[0],changes)
  assert.throws(()=>render(p))
}
shop.sections[0].title='<script>"&'
assert.match(render(shop),/&lt;script&gt;&quot;&amp;/)
assert.doesNotMatch(render(shop),/<script/i)
assert.match(render(cafe),/Cà phê sớm/)
assert.doesNotMatch(render(cafe),/hearth-|moon-|<script|<form/)
console.log('Renderer assertions passed for 12 kinds, private media paths, unsupported versions, broken links, escape rules and host routes.')

