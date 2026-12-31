// origin: siso build. Made-up shops and sites. Every address uses the reserved .example ending.
import type { Held } from '../base/model.ts'
import type { Store, Run } from './kinds.ts'
import { DAY } from './updates.ts'
const shops = ['Wren & Moss','Coral Pantry','Olive Thread','Juniper Clay','Aster Loom','Paper Fern','Ember Orchard','Ribbon Mill','Mallow Lane','Orchid Grove']
const clients = ['River Workshop','Hearth Studio','Harbour Partners','Meadow Group','Cedar Collective']
const hues = ['#386255','#ae5b30','#577391','#884268','#635599','#976123']
export function sampleStores(now:number, count=40, by='iris'):Held {
  const stores=Array.from({length:count},(_,i):Store=>{
    const title=shops[i%10]!+(i<10?'':' '+(1+Math.floor(i/10))), id='store'+String(i+1).padStart(4,'0')
    const at=now-(i===4?2*DAY:(i%35+2)*60000), current=i===0 || i===1 || i%4===3
    const days=Array.from({length:14},(_,n)=>{
      const orders=i===5 && n>=11?0:4+(i*7+n*11)%43
      return {day:new Date(at-(13-n)*DAY).toISOString().slice(0,10),orders,sales:orders*(1220+137*i)}
    })
    return {id,title,address:title.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'.example',client:clients[i%5]!,colours:[hues[i%6]!],trade:'shop',by,at:now-65*DAY,
      ...(i%8!==7?{house:i===0?'agency':'house-'+id}:{}),...(i%10===9 ? {} : {signal:{version:current?'2.4.1':'2.4.0',up:i!==6,checkout:i!==3,currency:'GBP',at,days,...(i<3?{run:'sample',failed:i===2}:{})}}),
      ...(i<3?{look:{at:at+1000,up:true,checkout:i!==2,version:current?'2.4.1':'2.4.0'}}:{}),
      ...(i===8?{hold:{version:'2.4.0',reason:'Studio review'}}:{}),history:[{by,at:now-10*DAY,what:'version',detail:'2.4.0'},...(current?[{by,at,what:'version' as const,detail:'2.4.1'}]:[])]}
  })
  const run:Run={id:'sample',title:'2.4.1',by,at:now-3600000,limit:10,ring:1,state:'stopped',stopped:{by:'server',at:now-100000},
    results:stores.filter(s=>s.signal && s.house && (s.signal.run || s.signal.version==='2.4.0')).map((s,i)=>({store:s.id,from:'2.4.0',to:'2.4.1',ring:i<3?1:i<7?2:3,
      state:i<2?'good':i===2?'failed':s.hold?'held':'waiting',...(i<3?{sent:now-3600000,at:s.signal!.at}:{})}))}
  return {stores,storeRun:[run]}
}
