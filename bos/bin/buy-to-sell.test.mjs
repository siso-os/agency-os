// Signed-in shop requests with real SQLite, synthetic inventory and real page actions.
import { test } from 'node:test'
import { registerHooks, createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { work } from './lay.mjs'

const { serve } = await work('server/server.ts'), { sqliteKeep } = await work('server/keep.ts')
const { Box } = await work('base/box.ts'), { bare } = await work('bare.ts'), { NOWHERE } = await work('hands/trial.ts')
const { setUp } = await work('hands/shape.ts'), { KINDS } = await work('base/model.ts')
const { receive } = await work('buying/acts.ts'), { owedOn } = await work('buying/owed.ts')
const { bring, pay } = await work('order-rules/acts.ts'), { potFor } = await work('order-rules/pay.ts')
const { earnedOf } = await work('profit/earned.ts'), { slim } = await work('base/merge.ts')
const { hands } = await work('hands/mcp.ts'), { sees } = await work('server/sight.ts')
const { buyTheirs } = await work('supply/sells.ts')
const { conversionKey, decideQuote, reviewOf, step } = await work('order-rules/quotes.ts')
// lay stubs visual assets. Supply the same embedded font bytes as the PDF build.
registerHooks({ resolve(name, from, next) {
  if (!name.endsWith('.ttf?inline')) return next(name, from)
  const data = readFileSync(createRequire(import.meta.url).resolve(name.split('?')[0])).toString('base64')
  return { shortCircuit: true, url: 'data:text/javascript,export default "data:font/ttf;base64,' + data + '"' }
} })
const url = '/api/modules/orders/buy-for-sale', origin = 'https://shop.test'
const stock = 'stock.blue', cost = 9857
const settings = () => JSON.parse(readFileSync(new URL('settings-printing.json', import.meta.url)))
function seed() {
  const box = new Box(NOWHERE, bare()), file = settings()
  file.tables[1].rows[0].values.count = 0
  file.rules.agreedPrices = 'downToCost'
  file.roles.push({ ...file.roles[0], id: 'seller', name: 'Sales', hideSuppliers: false })
  file.rules.buyToSell.push('seller')
  setUp(box,file)
  const staff = (id,role,extra={}) => box.put('person',{ id, roles:[role], name:id, access:'member', email:'', team:'', role:'', ...extra })
  staff('private','junior')
  staff('retail','seller')
  staff('lead','manager')
  staff('excluded','manager',{ exception: { deny:['stock.cost'] } })
  staff('bot','seller',{ agent:true, boss:'private' })
  const base = { by:'me', at:1 }
  box.put('row',{ ...base, id:'vendor', table:'buyers', order:1, made:1, values:{ name:'Quiet Reed' } })
  box.put('supply',{ ...base, id:'list', seller:'vendor', name:'Quiet Reed', way:'file', currency:'VND', read:Date.now(), reads:[], changes:[],
    lines:[{ code:'TOPSECRET', name:'Blue', price:cost, left:8, unit:'sheet' },{ code:'FRESH', name:'Silver paper', price:4001, left:6 }] })
  box.put('pair',{ ...base, id:'pair', seller:'vendor', code:'TOPSECRET', steps:[{ ...base, id:'p', to:'held', row:stock }] })
  return box
}
async function start(t, initial=seed()) {
  const dir = mkdtempSync(join(tmpdir(),'manual-sale-'))
  const open = () => serve({ keep:sqliteKeep(dir), hands:(req,who,box)=>hands(req,who,box,sees), first:()=>Object.fromEntries(KINDS.map(k=>[k,initial.all(k)])) })
  let os = await open()
  t.after(async()=>{ await os.close(); rmSync(dir,{recursive:true,force:true}) })
  async function enter(who) {
    let cookie = ''
    const ask = async (path, body, status=200, headers={}) => {
      const answer = await os.fetch(new Request(origin+path,{method:body?'POST':'GET',headers:{ origin,cookie,...headers },body:body?JSON.stringify(body):undefined}),'127.0.0.1')
      if (answer.headers.has('set-cookie')) cookie = answer.headers.get('set-cookie').split(';')[0]
      const value = await answer.text()
      assert.ok([status].flat().includes(answer.status),`${path} gave ${answer.status}, not ${status}: ${value.slice(0,170)}`)
      return value ? JSON.parse(value) : {}
    }
    await ask('/api/door',{link:(await os.link(who)).split('/').at(-1)})
    return ask
  }
  return { enter, get box(){return os.box}, async restart(){await os.close();os=await open()} }
}
async function page(ask, act) {
  const tab = new Box(NOWHERE,(await ask('/api/all')).held), changes = []
  tab.heed(step=>changes.push(...step),true)
  act(tab)
  assert.ok(changes.length)
  const body = {changes:changes.map(c=>({...c,...slim(c.was,c.now)}))}
  await ask('/api/changes',body)
  return body
}
const choice = async ask => (await ask(url)).offers.find(o=>o.row===stock).id
const sale = (id, sellPrice=12000, count=2) => ({ action:'place',who:'Paper Finch',lines:[{choice:id,sellPrice,count}] })
const safe = value => assert.doesNotMatch(JSON.stringify(value), /(?:^|[^\w-])(?:9857|4001)(?![\w-])|TOPSECRET|Quiet Reed|vendor|FRESH/)
test('one manual order, deposit, split receipt, delivery, balance and actual batch profit', async t => {
  const os = await start(t), ask = await os.enter('private'), owner = await os.enter('me')
  const request = sale(await choice(ask)), {order} = await ask(url,request)
  assert.ok(order)
  assert.deepEqual(await ask(url,request),{order})
  assert.equal(os.box.all('buy').length,1)
  const [buy] = os.box.all('buy')
  assert.equal(buy.order,order)
  assert.equal(buy.placed.by,'private')
  assert.equal(buy.lines[0].price,cost)
  safe((await ask('/api/all')).held)
  const paid = amount => page(ask,tab=>assert.equal(typeof pay(tab,{order,way:'cash',amount}),'object'))
  await paid(5000)
  assert.equal(potFor(os.box,{order}).owes,19000)
  const part = await page(owner,tab=>assert.equal(receive(tab,buy.id,new Map([[buy.lines[0].id,1]])),undefined))
  await owner('/api/changes',part)
  const received = os.box.one('buy',buy.id), rest = os.box.one('buy',received.remainingBuy)
  assert.equal(owedOn(received,[],'2026-12-28').owes,cost)
  assert.ok(rest)
  assert.equal(rest.lines[0].count,1)
  const news = () => os.box.all('notice').filter(n=>n.on?.id===order && n.to==='private')
  assert.equal(news().length,1)
  assert.match(news()[0].words,/một phần/)
  await page(owner,tab=>assert.equal(receive(tab,rest.id),undefined))
  assert.equal(news().length,2)
  safe(news())
  await paid(19000)
  for (const next of ['ready','over']) await page(ask,tab=>assert.equal(bring(tab,order,next),undefined))
  assert.equal(os.box.one('order',order).state,'over')
  assert.equal(potFor(os.box,{order}).owes,0)
  const [fact] = earnedOf(os.box).facts.filter(f=>f.id===order)
  assert.equal(fact.net-fact.cost,4286)
  safe((await ask('/api/all')).held)
})
test('seller, hidden supplier, individual exclusion and helper get only permitted fields',async t=>{
  const os=await start(t)
  for(const who of ['private','retail','excluded','lead','me']) {
    const ask=await os.enter(who), {offers}=await ask(url)
    const line=offers.find(o=>o.row===stock)
    assert.equal(line.left,8)
    assert.equal(line.unit,'sheet')
    assert.equal(line.costCents,['lead','me'].includes(who)?cost:undefined)
    assert.equal(line.supplier,who==='private'?undefined:'Quiet Reed')
    if (who==='private') {
      assert.deepEqual(Object.keys(line).sort(),['id','left','name','read','row','unit'])
      safe(offers)
    }
  }
  const owner=await os.enter('me'), {key}=await owner('/api/keys',{agent:'bot'})
  const headers = { cookie:'', authorization:'Bearer '+key, 'content-type':'application/json' }
  safe(await owner(url,undefined,401,headers))
  const body=sale(await choice(await os.enter('private')))
  for (const action of ['options','check','place']) safe(await owner(url,{...body,action},401,headers))
  assert.equal(os.box.all('buy').length,0)
  const helper = await owner('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'find',arguments:{words:'Quiet Reed'}}},200,headers)
  assert.ok(helper.result)
  safe(helper)
})
test('refused previews and orders each write one private note and never reveal the floor',async t=>{
  const os=await start(t)
  for (const who of ['private','retail','excluded']) {
    const ask=await os.enter(who), body=sale(await choice(ask),8100)
    for (const [i,action] of ['check','place'].entries()) {
      const no=await ask(url,{...body,action},403)
      assert.match(no.why,/Dưới giá vốn/)
      safe(no)
      const notes=os.box.all('notice').filter(n=>n.to==='me'&&n.words.includes('8100')&&n.words.includes(who))
      assert.equal(notes.length,i+1)
      safe(notes)
    }
  }
  assert.equal(os.box.all('order').length,0)
  assert.equal(os.box.all('buy').length,0)
})

test('stale, expired, transferred and restarted choices fail alike and do not write a partial sale',async t=>{
  const os=await start(t), ask=await os.enter('private'), other=await os.enter('retail')
  const id=await choice(ask), body=sale(id), expected=await other(url,body,409)
  const list=os.box.one('supply','list'), excluded=await os.enter('excluded')
  const requests=[[ask,body],[other,sale(await choice(other))],[excluded,sale(await choice(excluded))]]
  safe(expected)
  assert.equal(expected.refresh,true)
  for (const patch of [{price:10001},{left:7},{left:0}]) {
    os.box.patch('supply','list',{lines:[{...list.lines[0],...patch},list.lines[1]]})
    await os.box.settled()
    for(const [seller,request] of requests) {
      for(const action of ['check','place']) assert.deepEqual(await seller(url,{...request,action},409),expected)
    }
  }
  os.box.put('supply',list)
  await os.box.settled()
  t.mock.method(Date,'now',()=>list.read+16*60_000)
  assert.deepEqual(await ask(url,body,409),expected)
  t.mock.restoreAll()
  const again=sale(await choice(ask))
  await os.restart()
  const back=await os.enter('private')
  await choice(back)
  assert.deepEqual(await back(url,again,409),expected)
  assert.equal(os.box.all('buy').length+os.box.all('order').length,0)
})

test('two sellers cannot reserve the same stock or leave half a mixed purchase',async t=>{
  const os=await start(t), a=await os.enter('private'), b=await os.enter('retail')
  const {offers}=await a(url,{action:'options'}), body=sale(offers.find(o=>o.row===stock).id,12000,5)
  body.lines.unshift({choice:offers.find(o=>!o.row).id,name:'Silver',count:1,sellPrice:5000})
  await a(url,{...body,action:'check'})
  await b(url,sale(await choice(b),12000,4))
  safe(await a(url,body,409))
  assert.equal(os.box.all('order').length,1)
  assert.equal(os.box.all('buy').length,1)
  assert.equal(os.box.all('productProposal').length,0)
  assert.equal((await a(url)).offers.find(o=>o.row===stock).left,4)
})

test('the till cap applies even above supplier cost, and only permitted roles can place',async t=>{
  const box=seed(), s=settings()
  s.rules.buyToSell=['junior']
  box.patch('house','house',{settings:s,till:{...box.one('house','house').till,agreedPrices:'countTowardCap'}})
  const os=await start(t,box), ask=await os.enter('private')
  await (await os.enter('lead'))(url,undefined,403)
  assert.equal((await (await os.enter('me'))(url)).offers.length,2)
  const id=await choice(ask)
  const cap=await ask(url,sale(id,10799),403)
  assert.deepEqual(await ask(url,sale(id,8100),403),cap)
  safe(cap)
  await ask(url,{...sale(id,10800),action:'check'})
  await ask(url,sale(id,10800))
  assert.equal(os.box.all('buy').length,1)
})

test('a proposed product has a real supplier price, private details and an owner decision',async t=>{
  const os=await start(t), ask=await os.enter('private'), owner=await os.enter('me')
  const fresh=(await ask(url)).offers.find(o=>!o.row)
  const make = sellPrice=>({action:'place',who:'Paper Finch',lines:[{choice:fresh.id,count:1,sellPrice,name:'Silver'}]})
  await ask(url,make(3900),403)
  await ask(url,make(5000))
  const [proposal]=os.box.all('productProposal')
  assert.equal(proposal.state,'pending')
  assert.equal(os.box.all('buy')[0].lines[0].price,4001)
  safe((await ask('/api/all')).held)
  await owner(url,{action:'decide_product',id:proposal.id,approved:true})
  const row=os.box.one('productProposal',proposal.id).createdRow
  assert.ok(row)
  assert.equal(os.box.all('buy')[0].lines[0].stock,row)
  assert.equal(os.box.one('order',proposal.order).lines[0].stock,row)
})

test('cancelling after a partial receipt tells the original buyer once about only the remainder',async t=>{
  const os=await start(t), ask=await os.enter('private'), owner=await os.enter('me')
  const {order}=await ask(url,sale(await choice(ask),12000,5)), [buy]=os.box.all('buy')
  await page(owner,tab=>assert.equal(receive(tab,buy.id,new Map([[buy.lines[0].id,2]])),undefined))
  const request=await page(owner,tab=>assert.equal(bring(tab,order,'cancelled','Customer changed plans'),undefined))
  await owner('/api/changes',request)
  const notes=os.box.all('notice').filter(n=>n.on?.id===order&&n.to==='private'&&n.words.includes('huỷ'))
  assert.equal(notes.length,1)
  assert.match(notes[0].words,/3 ×/)
  safe(notes)
  assert.equal(os.box.all('buy').find(b=>b.rest===buy.id).state,'draft')
})

function existing(id, channel, price = 12000) {
  return { id, number:'S'+id, who:'Paper Finch', channel, currency:'VND', state:'draft', steps:[], by:'private', at:1,
    lines:[{id:'paper', stock, words:'Blue paper', price, count:1, tax:'0'}] }
}
const attach = (choice,orderId,sellPrice=12000) => ({action:'place', orderId, lines:[{line:'paper',choice,count:1,sellPrice}]})
test('every sales channel keeps the customer and order, duplicate placements and automatic drafts stay out',async t=>{
  const { CHANNELS }=await work('order-rules/sales.ts')
  const box=seed()
  box.patch('house','house',{sellsTheirs:true})
  for (const channel of CHANNELS) box.put('order',existing(channel,channel))
  box.put('order',{ ...existing('waiting','web'),state:'confirmed' })
  assert.equal(buyTheirs(box),0)
  const os=await start(t,box), ask=await os.enter('private')
  for(const channel of CHANNELS){
    const body=attach(await choice(ask),channel)
    const result=await ask(url,body)
    assert.equal(result.order,channel)
    assert.equal(os.box.one('order',channel).who,'Paper Finch')
    assert.equal(os.box.one('order',channel).channel,channel)
    assert.equal(os.box.one('order',channel).state,'confirmed')
    await ask(url,attach(await choice(ask),channel),409)
  }
  assert.equal(os.box.all('buy').length,CHANNELS.length)
})
test('a quote approved without the supplier comparison asks the owner once more',async t=>{
  const { sentOnce }=await work('trade/versions.ts')
  const box=seed()
  for(const [id,by] of [['approved','me'],['edited','me'],['manager','lead'],['older','me']]){
    const order=existing(id,'chat',7000)
    order.quote={step:"talk",at:1}
    order.quote={step:'sent',at:1,...sentOnce(order,'private',1,'2026-01-01'),reviews:[{n:1,approved:true,by,at:2,...(id==='older'?{}:{customer:'Paper Finch'})}]}
    if(id==='edited') order.lines[0].price=6900
    box.put('order',order)
  }
  const os=await start(t,box), ask=await os.enter('private')
  await ask(url,attach(await choice(ask),'manager',7000),403)
  await ask(url,attach(await choice(ask),'edited',6900),409)
  for(const id of ['approved','older']) assert.equal((await ask(url,attach(await choice(ask),id,7000),403)).review,true)
  assert.equal(os.box.all('buy').length,0)
  await ask(url,{...attach(await choice(ask),'approved',7000),action:'review'})
  await page(await os.enter('me'),tab=>assert.equal(decideQuote(tab,'approved',true),undefined))
  await ask(url,attach(await choice(ask),'approved',7000))
  assert.equal(os.box.one('order','approved').quote.step,'yes')
  assert.equal(os.box.all('buy').length,1)
})
test('a priced supplier line takes precedence over a more expensive shelf',async t=>{
  const box=seed(), row=box.one('row',stock)
  box.patch('row',stock,{values:{...row.values,cost:16000}})
  const os=await start(t,box), ask=await os.enter('retail')
  await ask(url,sale(await choice(ask)))
  assert.equal(os.box.all('buy')[0].lines[0].price,cost)
})
test('settings reject unknown buyer roles and roles denied order entry',()=>{
  const s=settings()
  for(const id of ['missing','junior']) {
    s.roles[0].parts.orders.add=false
    s.rules.buyToSell=[id]
    assert.throws(()=>setUp(new Box(NOWHERE,bare()),s),/rules.buyToSell/)
  }
})

test('one notice per receipt even after undoing a full delivery',async t=>{
  const os=await start(t), ask=await os.enter('private'), owner=await os.enter('me')
  const {order}=await ask(url,sale(await choice(ask))), [buy]=os.box.all('buy')
  const tab=new Box(NOWHERE,(await owner('/api/all')).held), edits=[]
  tab.heed(step=>edits.push(...step),true)
  const save=async()=>{
    const changes=edits.splice(0).map(c=>({...c,...slim(c.was,c.now)}))
    assert.ok(changes.length)
    await owner('/api/changes',{changes})
  }
  assert.equal(receive(tab,buy.id),undefined)
  await save()
  assert.equal(tab.undo(),'done')
  await save()
  assert.equal(os.box.one('buy',buy.id).state,'draft')
  assert.equal(receive(tab,buy.id),undefined)
  await save()
  assert.equal(os.box.all('notice').filter(n=>n.to==='private'&&n.on?.id===order).length,2)
})

test('signed-in supplier choice at 20000 lines and 60000 purchases stays below 300 ms',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'supplier-size-')), keep=sqliteKeep(dir), box=seed()
  let os
  t.after(async()=>{await (os??keep).close();rmSync(dir,{recursive:true,force:true})})
  const list=box.one('supply','list')
  box.patch('supply','list',{lines:[...list.lines,...Array.from({length:19998},(_,i)=>({code:'item'+i,name:'Sheet '+i,left:10,price:5000}))]})
  await keep.beside(run=>{
    const put=(kind,item)=>run('INSERT INTO items (kind,id,value) VALUES (?,?,?)',kind,item.id,JSON.stringify(item))
    for(const kind of KINDS) for(const item of box.all(kind)) put(kind,item)
    for(let i=0;i<60000;i++) put('buy',{id:'b'+i,number:'P'+i,by:'me',at:1,from:'vendor',order:'o'+i,placed:{by:'me',at:1},state:'in',currency:'VND',lines:[{id:'line',stock,supplierCode:'item'+i,count:1,price:5000,words:'Sheet'}],steps:[]})
  })
  os=await serve({keep,first:()=>assert.fail('missing fixture')})
  const send=(path,body,cookie='')=>os.fetch(new Request(origin+path,{method:'POST',headers:{origin,cookie},body:JSON.stringify(body)}),'127.0.0.1')
  const login=await send('/api/door',{link:(await os.link('private')).split('/').at(-1)})
  const cookie=login.headers.get('set-cookie').split(';')[0]
  const timed=async body=>{
    const at=performance.now(), answer=await send(url,body,cookie), result=await answer.json(), ms=performance.now()-at
    t.diagnostic(body.action+' '+ms.toFixed(1)+' ms')
    assert.equal(answer.status,200,JSON.stringify(result).slice(0,150))
    assert.ok(ms<300,ms+' ms')
    return result
  }
  const {offers}=await timed({action:'options',rows:[stock]})
  assert.equal(offers.length,1)
  assert.equal(offers[0].row,stock)
  await timed({...sale(offers[0].id),action:'check'})
  await timed(sale(offers[0].id))
  const matches=await timed({action:'options',query:'sHeet 19',propose:true})
  assert.equal(matches.offers.length,20)
  assert.ok(matches.offers.every(o=>o.name.startsWith('Sheet ')&&o.name.includes('19')&&!o.row))
  assert.deepEqual((await timed({action:'options',query:'Sheet 19997',propose:true})).offers.map(o=>o.name),['Sheet 19997'])
  assert.equal((await timed({action:'options',propose:false})).offers.length,1)
})

test('only the owner sees the supplier comparison, a new price needs another decision', async t=>{
  const os=await start(t), ask=await os.enter('private'), owner=await os.enter('me')
  const request=sale(await choice(ask),8100)
  const no=await ask(url,{...request,action:'check'},403)
  assert.equal(no.review,true)
  const {order}=await ask(url,{...request,action:'review'})
  assert.deepEqual(await ask(url,{...request,action:'review'}),{order,pending:true})
  assert.equal(os.box.all('order').length,1)
  assert.equal(os.box.all('buy').length,0)
  const draft=()=>os.box.one('order',order)
  const attach=async()=>({...request,orderId:order,lines:[{...request.lines[0],line:draft().lines[0].id,choice:await choice(ask)}]})
  const pending=await attach()
  safe(await ask(url,pending,409))
  const privateView=async()=>{
    for(const path of ['/api/all','/api/k/order','/api/k/notice','/api/steps/'+order]) {
      const view=await ask(path)
      safe(view)
      assert.doesNotMatch(JSON.stringify(view),/supplierTerms|\b9991\b|\b3514\b/)
    }
    const {key}=await owner('/api/keys',{agent:'bot'})
    safe(await owner('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'open',arguments:{what:'order/'+order}}},200,{cookie:'',authorization:'Bearer '+key,'content-type':'application/json'}))
  }
  await privateView()
  const [term]=(await owner('/api/all')).held.notice.find(n=>n.supplierTerms).supplierTerms
  assert.deepEqual([term.price,term.cost,term.profit],[8100,9857,-3514])
  assert.equal(reviewOf(os.box,draft()).can('lead'),false)
  await page(owner,tab=>assert.equal(decideQuote(tab,order,true),undefined))
  assert.ok(reviewOf(os.box,draft()).approved)
  const list=os.box.one('supply','list')
  os.box.patch('supply','list',{lines:[{...list.lines[0],price:9991},list.lines[1]]})
  await os.box.settled()
  const stale=await ask(url,pending,409)
  assert.equal(stale.refresh,true)
  assert.match(stale.why,/duyệt lại/)
  const fresh=await attach(), changed=await ask(url,fresh,409)
  assert.match(changed.why,/thay đổi/)
  assert.equal(changed.review,true)
  assert.doesNotMatch(JSON.stringify(changed),/9991|9857/)
  await ask(url,{...fresh,action:'review'})
  assert.equal(os.box.all('buy').length,0)
  await page(owner,tab=>assert.equal(decideQuote(tab,order,true),undefined))
  await ask(url,fresh)
  assert.equal(os.box.all('buy')[0].lines[0].price,9991)
  assert.equal(draft().state,'confirmed')
  await privateView()
})

test('owner refusal leaves the quote unpurchased and the seller sees the decision',async t=>{
  const box=seed()
  box.put('order',existing('ready','chat',8100))
  const os=await start(t,box), ask=await os.enter('private'), owner=await os.enter('me')
  const body=attach(await choice(ask),'ready',8100)
  await ask(url,{...body,action:'review'})
  await page(owner,tab=>assert.equal(decideQuote(tab,'ready',false),undefined))
  assert.match((await ask(url,body,409)).why,/từ chối/)
  assert.equal(os.box.all('buy').length,0)
  safe((await ask('/api/all')).held)
})

test('a former owner loses the supplier comparison even on old notices',async t=>{
  const box=seed()
  box.patch('person','lead',{access:'owner'})
  const os=await start(t,box), ask=await os.enter('private'), lead=await os.enter('lead')
  await ask(url,{...sale(await choice(ask),8100),action:'review'})
  const notes=async()=> (await lead('/api/all')).held.notice
  assert.ok((await notes()).some(n=>n.supplierTerms))
  os.box.patch('person','lead',{access:'member',roles:['junior']})
  await os.box.settled()
  assert.ok(!(await notes()).some(n=>n.supplierTerms))
  safe(await lead('/api/k/notice'))
})

test('reservations survive a restart, follow the partial receipt and expire with a newer list',async t=>{
  const os=await start(t), seller=await os.enter('private'), owner=await os.enter('me')
  await seller(url,sale(await choice(seller)))
  const [buy]=os.box.all('buy')
  await page(owner,tab=>assert.equal(receive(tab,buy.id,new Map([[buy.lines[0].id,1]])),undefined))
  await os.restart()
  const back=await os.enter('private')
  const left=async()=> (await back(url,{action:'options',rows:[stock]})).offers[0].left
  assert.equal(await left(),6)
  assert.ok(!(await (await os.enter('me'))('/api/all')).held.supply.some(s=>s.reservations))
  os.box.patch('supply','list',{read:Date.now()})
  await os.box.settled()
  assert.equal(await left(),8)
})

// Customers here have one seller each, and the store keeper sees neither what things cost nor who sells them to us.
function team(more = () => {}, change = () => {}) {
  const box=new Box(NOWHERE,bare()), file=settings(), base={by:'me',at:1}
  file.tables[1].rows[0].values.count=0
  file.rules.agreedPrices='downToCost'
  file.tables[0].fields.push({id:'assigned',name:'Seller',type:'person'})
  file.tables[0].assignment={field:'assigned'}
  file.roles.push({id:'store',name:'Store',hideSuppliers:true,opens:['stock','buying'],parts:{orders:{sees:'all'}},tables:{stock:{sees:'all',add:true,change:true,money:'hidden'}}})
  change(file)
  setUp(box,file)
  for(const [id,role,name] of [['private','junior','Lan'],['second','junior','Mai'],['keeper','store','Kho'],['lead','manager','Truong']]) box.put('person',{id,roles:[role],name,access:'member',email:'',team:'',role:''})
  for(const [id,name] of [['vendor','Quiet Reed'],['vendor2','Loud Pine']]) box.put('row',{...base,id,table:'buyers',order:1,made:1,values:{name}})
  const list=(id,seller,name,lines)=>box.put('supply',{...base,id,seller,name,way:'file',currency:'VND',read:Date.now(),reads:[],changes:[],lines})
  list('list','vendor','Quiet Reed',[{code:'TOPSECRET',name:'Blue',price:cost,left:8,unit:'sheet'},{code:'FRESH',name:'Silver paper',price:4001,left:6}])
  box.put('pair',{...base,id:'pair',seller:'vendor',code:'TOPSECRET',steps:[{...base,id:'p',to:'held',row:stock}]})
  box.put('row',{...base,id:'finch',table:'buyers',order:9,made:1,values:{name:'Paper Finch',assigned:'private'}})
  more(box,list)
  return box
}
const stays=order=>({...order,row:'finch'})
const told=(os,who,start)=>os.box.all('notice').filter(n=>n.to===who&&n.id.startsWith(start))

test('a yes for one supplier price does not pay for a dearer supplier',async t=>{
  const os=await start(t,team((box,list)=>{
    box.put('order',existing('two','chat',8100))
    list('dear','vendor2','Loud Pine',[{code:'LP',name:'Blue',price:15000,left:5}])
    box.put('pair',{by:'me',at:1,id:'pair2',seller:'vendor2',code:'LP',steps:[{by:'me',at:1,id:'p2',to:'held',row:stock}]})
  })), ask=await os.enter('private'), owner=await os.enter('me')
  const offers=async()=>(await owner(url)).offers.filter(o=>o.row===stock).map(o=>o.costCents)
  assert.deepEqual((await offers()).sort(),[15000,cost])
  const pick=async price=>{ // The seller sees no price. Only the test may tell which is which.
    const order=await offers()
    return (await ask(url)).offers.filter(o=>o.row===stock)[order.indexOf(price)].id
  }
  await ask(url,{...attach(await pick(cost),'two',8100),action:'review'})
  await page(owner,tab=>assert.equal(decideQuote(tab,'two',true),undefined))
  const no=await ask(url,attach(await pick(15000),'two',8100),409)
  assert.equal(no.review,true)
  assert.doesNotMatch(JSON.stringify(no),/15000|9857|Loud|Quiet/)
  assert.equal(os.box.all('buy').length,0)
  await ask(url,attach(await pick(cost),'two',8100))
})

test('a yes for one customer is none for another, with or without a supplier',async t=>{
  const { sentOnce }=await work('trade/versions.ts')
  const os=await start(t,team(box=>{
    const row=box.one('row',stock)
    box.patch('row',stock,{values:{...row.values,cost:9000}})
    box.put('order',{...existing('plain','chat',7000),quote:{step:'talk',at:1}})
    box.put('order',existing('bought','chat',7000))
    // Approved before a decision said whom it was for.
    const early={...existing('early','chat',7000),quote:{step:'talk',at:1}}
    box.put('order',{...early,quote:{step:'sent',at:1,...sentOnce(early,'private',1,'2026-01-01'),reviews:[{n:1,approved:true,by:'me',at:2}]}})
  })), ask=await os.enter('private'), owner=await os.enter('me')
  await page(ask,tab=>assert.equal(step(tab,'plain','sent'),undefined))
  await ask(url,{...attach(await choice(ask),'bought',7000),action:'review'})
  for(const id of ['plain','bought']) {
    await page(owner,tab=>{
      // From the shelf it is below its cost: an owner says why, too. What is bought for it has its own review.
      if(id==='plain') assert.equal(decideQuote(tab,id,true),'why')
      assert.equal(decideQuote(tab,id,true,id==='plain'?'Clears the shelf':''),undefined)
    })
    assert.ok(reviewOf(os.box,os.box.one('order',id)).approved)
    await page(ask,tab=>tab.patch('order',id,{who:'Other Person'}))
    assert.ok(!reviewOf(os.box,os.box.one('order',id)).approved)
  }
  assert.ok(reviewOf(os.box,os.box.one('order','early')).approved)
  await page(ask,tab=>tab.patch('order','early',{who:'Other Person'}))
  assert.ok(!reviewOf(os.box,os.box.one('order','early')).approved)
  // Straight to the server, past what the page itself would refuse.
  const was=os.box.one('order','plain'), now={...was,state:'confirmed',steps:[...was.steps,{id:'yes',to:'confirmed',by:'private',at:Date.now()}],quote:{...was.quote,step:'yes',conversion:conversionKey(was)}}
  await ask('/api/changes',{changes:[{id:'moved',of:'order',item:'plain',by:'private',at:Date.now(),...slim(was,now)}]},403)
  assert.equal(os.box.one('order','plain').state,'draft')
  const no=await ask(url,attach(await choice(ask),'bought',7000),409)
  assert.match(no.why,/Khách hàng đã thay đổi/)
  assert.equal(no.review,true)
  assert.equal(os.box.all('buy').length,0)
  await page(owner,tab=>assert.equal(decideQuote(tab,'plain',true,'Clears the shelf'),undefined))
  // None lie there and none are bought for it, so nobody can promise one until one came in.
  const shelf=os.box.one('row',stock), few=new Box(NOWHERE,(await ask('/api/all')).held)
  assert.equal(step(few,'plain','yes'),'few')
  os.box.patch('row',stock,{values:{...shelf.values,count:1}})
  await os.box.settled()
  await page(ask,tab=>assert.equal(step(tab,'plain','yes'),undefined))
  assert.equal(os.box.one('order','plain').state,'confirmed')
})

for(const on of [true,false]) test('whoever splits a purchase, the rest keeps supplier, price and code'+(on?'':', also where nobody buys to sell'),async t=>{
  const at=Date.now(), os=await start(t,team(box=>{
    box.put('order',{...existing('kept','chat'),state:'confirmed'})
    box.put('buy',{id:'split',number:'P000001',from:'vendor',who:'Quiet Reed',state:'draft',day:'2026-12-28',currency:'VND',order:'kept',placed:{by:'me',at},by:'me',at,steps:[{to:'draft',by:'me',at}],
      lines:[{id:'l',stock,words:'Blue paper',count:5,price:cost,off:1000,supplierCode:'TOPSECRET'}]})
    box.patch('supply','list',{reservations:[{code:'TOPSECRET',buy:'split',at:Date.now()}]})
  },file=>{ if(!on) delete file.rules.buyToSell })), keeper=await os.enter('keeper')
  const tab=new Box(NOWHERE,(await keeper('/api/all')).held), changes=[]
  safe(tab.all('buy'))
  tab.heed(step=>changes.push(...step),true)
  assert.equal(receive(tab,'split',new Map([['l',2]])),undefined)
  safe(await keeper('/api/changes',{changes:changes.map(c=>({...c,...slim(c.was,c.now)}))}))
  const came=os.box.one('buy','split'), rest=os.box.one('buy',came.remainingBuy)
  assert.deepEqual([rest.from,rest.who,rest.rest],['vendor','Quiet Reed','split'])
  const kept=({count,price,off,supplierCode})=>[count,price,off,supplierCode]
  assert.deepEqual(kept(came.lines[0]),[2,cost,400,'TOPSECRET'])
  assert.deepEqual(kept(rest.lines[0]),[3,cost,600,'TOPSECRET'])
  assert.equal(os.box.one('batch',came.lines[0].batch).cents,cost-200)
  for(const path of ['/api/all','/api/k/buy','/api/steps/'+rest.id]) safe(await keeper(path))
  if(on) assert.equal((await (await os.enter('private'))(url,{action:'options',rows:[stock]})).offers[0].left,3)
})

test('news goes to whoever has the customer now, then the order, then the buyer',async t=>{
  const os=await start(t,team(box=>{ for(const id of ['a','b','c']) box.put('order',stays(existing(id,'chat'))) })), ask=await os.enter('private'), owner=await os.enter('me')
  for(const id of ['a','b','c']) await ask(url,attach(await choice(ask),id))
  const buy=id=>os.box.all('buy').find(b=>b.order===id)
  const give=async to=>{ await page(owner,tab=>tab.patch('row','finch',{values:{...tab.one('row','finch').values,assigned:to}})) }
  await give('second')
  await page(owner,tab=>assert.equal(receive(tab,buy('a').id),undefined))
  await page(owner,tab=>assert.equal(bring(tab,'b','cancelled','Changed plans'),undefined))
  assert.deepEqual(['received-','cancelled-'].map(kind=>[told(os,'second',kind).length,told(os,'private',kind).length]),[[1,0],[1,0]])
  // The customer is nobody's any more: whoever has the order hears, and whoever bought it where nobody has.
  await give('')
  os.box.patch('order','c',{whose:'second'})
  await os.box.settled()
  await page(owner,tab=>assert.equal(receive(tab,buy('c').id),undefined))
  assert.deepEqual([told(os,'second','received-').length,told(os,'private','received-').length],[2,0])
})

test('the same press again finds the first order, also after a restart, and for nobody else',async t=>{
  const os=await start(t), ask=await os.enter('private'), other=await os.enter('retail')
  const body=sale(await choice(ask)), {order}=await ask(url,body)
  assert.deepEqual(await ask(url,body),{order})
  await os.restart()
  const back=await os.enter('private')
  assert.deepEqual(await back(url,body),{order})
  // Another amount or price is not the same press. Saying it went through would be wrong.
  for(const line of [{count:3},{sellPrice:12500}]) {
    const no=await back(url,{...body,lines:[{...body.lines[0],...line}]},409)
    assert.equal(no.order,order)
    assert.match(no.why,/Đã đặt hàng/)
  }
  assert.equal((await (await os.enter('retail'))(url,body,409)).order,undefined)
  assert.equal(os.box.all('order').length,1)
  assert.equal(os.box.all('buy').length,1)
  const has=os.box.one('order',order), now={...has,supplierPicks:[{id:'made-up',by:'private',line:has.lines[0].id}]}
  await back('/api/changes',{changes:[{id:'forged',of:'order',item:order,by:'private',at:Date.now(),...slim(has,now)}]},403)
})

test('a refusal says what is true: how many are left, waiting, or refused with the way to the quote',async t=>{
  const { supplierWords }=await work('orders/supplier-words.ts')
  const box=seed()
  box.put('order',existing('wait','chat',8100))
  const os=await start(t,box), ask=await os.enter('private'), other=await os.enter('retail'), owner=await os.enter('me')
  const five=sale(await choice(ask),12000,5), much=await ask(url,sale(five.lines[0].choice,12000,9),409)
  assert.match(much.why,/Chỉ còn 8\./)
  assert.equal(much.line,0)
  await other(url,sale(await choice(other),12000,4))
  const few=await ask(url,five,409)
  assert.match(few.why,/Chỉ còn 4\./)
  assert.equal(few.refresh,true)
  const last=sale(await choice(ask),12000,1)
  await other(url,sale(await choice(other),12000,3))
  await ask(url,{...attach(await choice(ask),'wait',8100),action:'review'})
  const body=async()=>attach(await choice(ask),'wait',8100)
  const wait=await ask(url,await body(),409)
  assert.match(wait.why,/chưa trả lời/)
  await page(owner,tab=>assert.equal(decideQuote(tab,'wait',false),undefined))
  const no=await ask(url,await body(),409)
  assert.match(no.why,/đã từ chối/)
  // The price went up since: it is still the refused quote that has to be sent again.
  await page(ask,tab=>tab.patch('order','wait',{lines:tab.one('order','wait').lines.map(l=>({...l,price:12000}))}))
  const raised=await ask(url,attach(await choice(ask),'wait',12000),409)
  assert.match(raised.why,/đã từ chối/)
  for(const one of [wait,no,raised]) assert.deepEqual([one.order,one.quote],['wait',true])
  await other(url,sale(await choice(other),12000,1))
  assert.match((await ask(url,last,409)).why,/đã hết hàng/)
  safe([much,few,wait,no,raised])
  const en=supplierWords('en')
  assert.match([en.short,en.soldOut,en.pendingAsk,en.declinedAsk].join('\n'),/Only \{n\} left[^]*None left[^]*has not answered[^]*said no/)
})

test('all of it after a part was taken back, a purchase called off and a refused product each tell the seller once',async t=>{
  const { cancel }=await work('buying/acts.ts')
  const os=await start(t,team(box=>{ for(const id of ['full','off']) box.put('order',stays(existing(id,'chat',12000,2))) })), ask=await os.enter('private'), owner=await os.enter('me')
  const {order}=await ask(url,sale(await choice(ask),12000,5)), [buy]=os.box.all('buy')
  const tab=new Box(NOWHERE,(await owner('/api/all')).held), edits=[]
  tab.heed(step=>edits.push(...step),true)
  const save=()=>owner('/api/changes',{changes:edits.splice(0).map(c=>({...c,...slim(c.was,c.now)}))})
  assert.equal(receive(tab,buy.id,new Map([[buy.lines[0].id,2]])),undefined)
  await save()
  assert.equal(tab.undo(),'done')
  await save()
  assert.equal(told(os,'private','calledoff-').length,0)
  assert.equal(receive(tab,buy.id),undefined)
  await save()
  const came=told(os,'private','received-')
  assert.equal(came.length,2)
  assert.match(came.at(-1).words,/Đã nhận hàng cho đơn.*5 ×/)
  await ask(url,attach(await choice(ask),'off'))
  await page(owner,tab=>tab.patch('row','finch',{values:{...tab.one('row','finch').values,assigned:'second'}}))
  const bought=os.box.all('buy').find(b=>b.order==='off')
  const again=await page(owner,tab=>assert.equal(cancel(tab,bought.id,'No stock'),undefined))
  await owner('/api/changes',again)
  assert.deepEqual([told(os,'second','calledoff-').length,told(os,'private','calledoff-').length],[1,0])
  assert.match(told(os,'second','calledoff-')[0].words,/Soff.*1 ×/)
  const fresh=(await ask(url)).offers.find(o=>!o.row)
  await ask(url,{action:'place',who:'Paper Finch',lines:[{choice:fresh.id,count:1,sellPrice:5000,name:'Silver'}]})
  const [asked]=os.box.all('productProposal')
  await owner(url,{action:'decide_product',id:asked.id,approved:false})
  assert.equal(told(os,'private','refused-').length,1)
  safe([...told(os,'private',''),...told(os,'second','')])
})

test('an approved product is offered as itself from then on, never as new again',async t=>{
  const os=await start(t), ask=await os.enter('private'), owner=await os.enter('me')
  const fresh=(await ask(url)).offers.find(o=>!o.row)
  await ask(url,{action:'place',who:'Paper Finch',lines:[{choice:fresh.id,count:1,sellPrice:5000,name:'Silver'}]})
  const [asked]=os.box.all('productProposal')
  await owner(url,{action:'decide_product',id:asked.id,approved:true})
  const row=os.box.one('productProposal',asked.id).createdRow
  assert.deepEqual((await ask(url,{action:'options',propose:true})).offers,[])
  const [now]=(await ask(url,{action:'options',rows:[row]})).offers
  assert.deepEqual([now.name,now.left],['Silver',5])
})

test('the note about a refused sale names the person and the order',async t=>{
  const os=await start(t,team(box=>{
    box.put('order',existing('known','chat',8100))
    box.patch('row',stock,{values:{...box.one('row',stock).values,cost:9000}})
    box.put('order',{...existing('quote','chat',7000),quote:{step:'talk',at:1}})
  })), ask=await os.enter('private')
  await ask(url,sale(await choice(ask),8100),403)
  await ask(url,attach(await choice(ask),'known',8100),403)
  const words=os.box.all('notice').filter(n=>n.to==='me').map(n=>n.words)
  assert.match(words[0],/^Từ chối bán · Lan · Đơn mới \(Paper Finch\) · .*2 × 8100 · VND$/)
  assert.match(words[1],/^Từ chối bán · Lan · Sknown \(Paper Finch\) · /)
  // The same for a quote below cost with no supplier in it.
  await page(ask,tab=>assert.equal(step(tab,'quote','sent'),undefined))
  words.push(os.box.all('notice').filter(n=>n.to==='me').at(-1).words)
  assert.match(words[2],/^Báo giá cần duyệt · Lan · Squote \(Paper Finch\) · Giấy xanh · 1 × 7000/)
  assert.doesNotMatch(words.join('\n'),/private|stock\.blue/)
})

// The writer stays on the order. The seller gets it through the customer only.
function assignedShop() {
  return team(box=>{
    box.put('order',{...stays(existing('shared','chat')),by:'me',whose:'private'})
    box.put('person',{...box.one('person','second'),id:'third',name:'Third'})
  },file=>{ file.roles[0].parts.orders.sees='own' })
}
function assign(tab,assigned) {
  tab.patch('row','finch',{values:{...tab.one('row','finch').values,assigned}})
}
for (const [kind,assigned,expected] of [['shared',['second','third'],['second','third']],['unassigned','',['me']],['same save','second',['second']]]) {
  test('receipt after handover '+kind,async t=>{
    const os=await start(t,assignedShop()), ask=await os.enter('private'), owner=await os.enter('me')
    await ask(url,attach(await choice(ask),'shared'))
    const [buy]=os.box.all('buy')
    if(kind!=='same save') await page(owner,tab=>assign(tab,assigned))
    await page(owner,tab=>{
      if(kind==='same save') assign(tab,assigned)
      assert.equal(receive(tab,buy.id),undefined)
    })
    assert.equal(sees(os.box,'private','order',os.box.one('order','shared')),false)
    assert.deepEqual(os.box.all('notice').filter(n=>n.id.startsWith('received-')).map(n=>n.to).sort(),expected)
  })
}

for(const source of ['receipt','trade','company']) test('old '+source+' notice leaves with the customer',async t=>{
  const box=assignedShop()
  if(source==='trade') {
    const {sentOnce}=await work('trade/versions.ts'), {take}=await work('trade/acts.ts')
    const order={...box.one('order','shared'),quote:{step:'talk',at:1}}
    box.patch('order','shared',{quote:{step:'sent',at:1,...sentOnce(order,'me',1,'2026-12-28')}})
    assert.equal(take(box,'finch','shared',{n:1,name:'Paper Finch'}),'yes')
  }
  if(source==='company') {
    const {approveCompanyOrder}=await work('trade/company.ts')
    box.patch('order','shared',{from:'trade',company:{by:'buyer',need:true}})
    assert.equal(approveCompanyOrder(box,'finch','shared',{id:'other',role:'approver',name:'Other'}),'ok')
  }
  const os=await start(t,box), ask=await os.enter('private'), owner=await os.enter('me')
  if(source==='receipt') {
    await ask(url,attach(await choice(ask),'shared'))
    await page(owner,tab=>assert.equal(receive(tab,os.box.all('buy')[0].id),undefined))
  }
  const before=(await ask('/api/all')).held.notice.find(n=>n.on?.id==='shared')
  assert.ok(before)
  await page(owner,tab=>assign(tab,'second'))
  for(const path of ['/api/all','/api/k/notice']) assert.equal(JSON.stringify(await ask(path)).includes(before.words),false,path)
})

for(const source of ['supplier','ordinary']) test(''+source+' price audit is private after the owner steps down',async t=>{
  const box=assignedShop()
  box.patch('person','lead',{access:'owner'})
  box.patch('row',stock,{values:{...box.one('row',stock).values,cost:9000}})
  box.put('order',{...existing('cheap','chat',7000),quote:{step:'talk',at:1}})
  const os=await start(t,box), ask=await os.enter('private')
  if(source==='ordinary') await page(ask,tab=>assert.equal(step(tab,'cheap','sent'),undefined))
  else await ask(url,attach(await choice(ask),'cheap',7000),403)
  const lead=await os.enter('lead')
  const seesNote=async()=>JSON.stringify(await lead('/api/k/notice')).includes('Scheap')
  assert.equal(await seesNote(),true)
  os.box.patch('person','lead',{access:'member',roles:['manager']})
  await os.box.settled()
  assert.equal(await seesNote(),false)
})

function twoGoods() {
  return team(box=>{
    box.put('row',{...box.one('row',stock),id:'silver',values:{paper:'Silver',count:0,price:5000,cost:4001}})
    box.put('pair',{by:'me',at:1,id:'silver-pair',seller:'vendor',code:'FRESH',steps:[{by:'me',at:1,id:'p2',to:'held',row:'silver'}]})
  })
}
async function pairSale(ask) {
  const {offers}=await ask(url)
  const body=sale(offers.find(o=>o.row===stock).id,12000,1)
  body.lines.push({choice:offers.find(o=>o.row==='silver').id,count:1,sellPrice:5000})
  return body
}
test('keeper receives A and zero B without being able to price either half',async t=>{
  const os=await start(t,twoGoods()), ask=await os.enter('private'), keeper=await os.enter('keeper')
  await ask(url,await pairSale(ask))
  const [buy]=os.box.all('buy'), tab=new Box(NOWHERE,(await keeper('/api/all')).held), edits=[]
  tab.heed(step=>edits.push(...step),true)
  assert.equal(receive(tab,buy.id,new Map([[buy.lines[1].id,0]])),undefined)
  const changes=edits.map(c=>({...c,...slim(c.was,c.now)}))
  for(const c of changes.filter(c=>c.of==='buy')) {
    const forged=structuredClone(changes)
    forged.find(one=>one.id===c.id).now.lines[0].price=1
    await keeper('/api/changes',{changes:forged},403)
    assert.equal(os.box.one('buy',buy.id).state,'draft')
  }
  const incomplete=changes.filter(c=>c.of!=='buy'||c.item===buy.id)
  await keeper('/api/changes',{changes:incomplete},403)
  assert.equal(os.box.one('buy',buy.id).state,'draft')
  safe(await keeper('/api/changes',{changes}))
  const came=os.box.one('buy',buy.id), rest=os.box.one('buy',came.remainingBuy)
  assert.deepEqual([came,rest].map(b=>b.lines.map(l=>[l.stock,l.price,l.supplierCode])),[[[stock,cost,'TOPSECRET']],[['silver',4001,'FRESH']]])
  safe((await keeper('/api/all')).held.buy)
})
test('undo A then receive B at the same count is a new receipt',async t=>{
  const os=await start(t,twoGoods()), ask=await os.enter('private'), owner=await os.enter('me')
  await ask(url,await pairSale(ask))
  const [buy]=os.box.all('buy'), tab=new Box(NOWHERE,(await owner('/api/all')).held), edits=[]
  tab.heed(step=>edits.push(...step),true)
  const save=()=>owner('/api/changes',{changes:edits.splice(0).map(c=>({...c,...slim(c.was,c.now)}))})
  for(const absent of [1,0]) {
    if(absent===0) { assert.equal(tab.undo(),'done'); await save() }
    assert.equal(receive(tab,buy.id,new Map([[buy.lines[absent].id,0]])),undefined)
    await save()
  }
  const notes=told(os,'private','received-')
  assert.equal(notes.length,2)
  assert.match(notes.at(-1).words,/Silver/)
})
test('one press must match all picks and the action after restart',async t=>{
  const os=await start(t,twoGoods()), ask=await os.enter('private'), body=await pairSale(ask)
  const {order}=await ask(url,body)
  await os.restart()
  const again=await os.enter('private')
  assert.deepEqual(await again(url,body),{order})
  for(const changed of [{lines:body.lines.slice(0,1)},{lines:[body.lines[0],body.lines[0]]},{action:'review'},{orderId:order}]) {
    const no=await again(url,{...body,...changed},409)
    assert.deepEqual([no.order,/Đã đặt hàng/.test(no.why)],[order,true])
  }
})
test('two targets using one choice compare one to one',async t=>{
  const box=seed(), order=existing('both','chat')
  order.lines.push({...order.lines[0],id:'more',count:2})
  box.put('order',order)
  const os=await start(t,box), ask=await os.enter('private'), body=attach(await choice(ask),'both')
  body.lines.push({...body.lines[0],line:'more',count:2})
  await ask(url,body)
  assert.deepEqual(await ask(url,body),{order:'both'})
  body.lines[0].line='more'
  assert.equal((await ask(url,body,409)).order,'both')
})
const propose=async ask=>({action:'place',who:'Paper Finch',lines:[{choice:(await ask(url)).offers.find(o=>!o.row).id,count:1,sellPrice:5000,name:'Silver'}]})
test('changing a proposed product name is a different press',async t=>{
  const os=await start(t), ask=await os.enter('private'), body=await propose(ask), {order}=await ask(url,body)
  body.lines[0].name='Gold'
  assert.equal((await ask(url,body,409)).order,order)
})
test('two pending approvals for one supplier code share stock',async t=>{
  const os=await start(t), ask=await os.enter('private'), owner=await os.enter('me')
  for(let n=0;n<2;n++) await ask(url,await propose(ask))
  const rows=os.box.all('row').length
  for(const p of os.box.all('productProposal')) await owner(url,{action:'decide_product',id:p.id,approved:true})
  const [row]=os.box.all('productProposal').map(p=>p.createdRow)
  assert.ok(os.box.one('row',row))
  assert.equal(os.box.all('row').length,rows+1)
  for(const kind of ['order','buy']) assert.deepEqual(os.box.all(kind).map(o=>o.lines[0].stock),[row,row])
  assert.deepEqual(os.box.all('productProposal').map(p=>p.createdRow),[row,row])
})
// Whichever arrives first wins, and on a busy machine that is not always the one that was sent first.
for(const sent of [['private','retail'],['retail','private']]) test(`two sellers placing together get one purchase and a link to it, ${sent[0]} sent first`,async t=>{
  const box=seed()
  box.put('order',existing('race','chat'))
  const os=await start(t,box), tries=[]
  for(const who of sent){const ask=await os.enter(who);tries.push([ask,attach(await choice(ask),'race')])}
  const got=await Promise.all(tries.map(([ask,body])=>ask(url,body,[200,409]))), told=got.filter(answer=>answer.why)
  assert.equal(os.box.all('buy').length,1)
  assert.equal(told.length,1)
  assert.match(told[0].why,/Đã đặt hàng/)
  assert.deepEqual(got.map(answer=>answer.order),['race','race'])
})
test('retry on an old order expires at the original choice deadline',async t=>{
  const box=seed()
  box.put('order',existing('early','chat'))
  const os=await start(t,box), ask=await os.enter('private'), body=attach(await choice(ask),'early')
  const at=Date.now()
  t.mock.method(Date,'now',()=>at+14*60000)
  await ask(url,body)
  await os.restart()
  const back=await os.enter('private')
  assert.deepEqual(await back(url,body),{order:'early'})
  t.mock.method(Date,'now',()=>at+16*60000)
  assert.equal((await back(url,body,409)).refresh,true)
})

test('signed-in retry among 60000 orders uses the index and reads no full list',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'retry-size-')), box=seed()
  let os, keep=sqliteKeep(dir)
  t.after(async()=>{await (os??keep).close();rmSync(dir,{recursive:true,force:true})})
  await keep.beside(run=>{
    const put=(kind,item)=>run('INSERT INTO items (kind,id,value) VALUES (?,?,?)',kind,item.id,JSON.stringify(item))
    for(const kind of KINDS) for(const item of box.all(kind)) put(kind,item)
    const old=existing('z-last','chat')
    for(let i=1;i<60000;i++) put('order',{...old,id:'old'+i,number:String(i),state:'over'})
    put('order',old)
  })
  const open=async()=>{
    os=await serve({keep,first:()=>assert.fail('missing fixture')})
    const send=(path,body,cookie='')=>os.fetch(new Request(origin+path,{method:'POST',headers:{origin,cookie},body:JSON.stringify(body)}),'127.0.0.1')
    const login=await send('/api/door',{link:(await os.link('private')).split('/').at(-1)})
    const cookie=login.headers.get('set-cookie').split(';')[0]
    return async body=>{
      const answer=await send(url,body,cookie), result=await answer.json()
      assert.equal(answer.status,200,JSON.stringify(result).slice(0,150))
      return result
    }
  }
  const ask=await open(), {offers}=await ask({action:'options',rows:[stock]}), body=attach(offers[0].id,'z-last')
  assert.deepEqual(await ask(body),{order:'z-last'})
  await os.close()
  keep=sqliteKeep(dir)
  const again=await open(), all=os.box.all.bind(os.box)
  let scans=0
  os.box.all=kind=>{if(kind==='order') scans++;return all(kind)}
  const start=performance.now()
  assert.deepEqual(await again(body),{order:'z-last'})
  const ms=performance.now()-start
  t.diagnostic('60000 orders, first retry after restart '+ms.toFixed(1)+' ms, '+scans+' full order reads')
  // The milliseconds are said above and not judged: a busy machine took 65 for what takes 19 on a quiet one.
  assert.equal(scans,0)
  const fresh=await again({action:'options',rows:[stock]})
  const newSale=sale(fresh.offers[0].id)
  await again({...newSale,action:'check'})
  await again(newSale)
  assert.equal(scans,0)
})

test('a review attached to an old draft survives restart',async t=>{
  const box=seed()
  box.put('order',existing('old-draft','chat',8100))
  const os=await start(t,box), ask=await os.enter('private')
  const body={...attach(await choice(ask),'old-draft',8100),action:'review'}
  const first=await ask(url,body)
  await os.restart()
  const back=await os.enter('private')
  assert.deepEqual(await back(url,body),first)
  assert.equal(os.box.one('order','old-draft').quote.versions.length,1)
})

test('knowing the stock reference does not reopen an order after handover',async t=>{
  const os=await start(t,assignedShop()), ask=await os.enter('private'), owner=await os.enter('me')
  await ask(url,attach(await choice(ask),'shared'))
  const search=async()=> (await ask('/api/find?q=Sshared')).hits.find(hit=>hit.kind==='order')
  const link=(await search()).href
  assert.equal(link,'#/orders/shared')
  await page(owner,tab=>assign(tab,'second'))
  const held=(await ask('/api/all')).held
  assert.ok(held.buy.some(b=>b.number.includes('Sshared')))
  assert.equal(await search(),undefined)
  assert.equal(new Box(NOWHERE,held).one('order',link.split('/').at(-1)),undefined)
  assert.doesNotMatch(JSON.stringify(await ask('/api/k/order')),/Sshared/)
  assert.deepEqual(await ask('/api/steps/shared'),[])
  await ask('/api/paper?of=order&id=shared',undefined,404)
})

test('supplier prices preserve indexed lookups and their original receiver',async()=>{
  const {withPurchaseCosts}=await work('order-rules/selling.ts')
  class Book {
    #order={id:'old',number:'1234'}
    linked(kind,field,value){return kind==='order'&&field==='row'&&value==='customer'?[this.#order]:[]}
    numbers(kind){return kind==='order'?{highest:()=>Number(this.#order.number)}:undefined}
  }
  const book=new Book(), priced=withPurchaseCosts(book,new Map([['line',cost]]))
  assert.deepEqual(priced.linked('order','row','customer'),book.linked('order','row','customer'))
  assert.equal(priced.numbers('order').highest(''),1234)
})
