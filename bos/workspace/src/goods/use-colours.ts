// origin: siso build. What the list of products that may be short of colours shows and does: who may be split, what is ticked, the names and codes they would get.
import { useMemo, useState } from 'react'
import { formatNumber, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useMe } from '../base/box.ts'
import { isDeputyOrOwner } from '../base/line.ts'
import { words } from '../base/words.ts'
import { codesTaken } from './codes.ts'
import { lastSplit, linesFor, shortOf, splitColours, unsplit, type Short } from './colours.ts'
import type { Thing } from './list.ts'
import { useMayChange, useMayShape } from './use.ts'

export const useW = words({
  title:'May be missing colours', none:'No product seems to be missing colours.',
  why:'Made as one product, though its name or the supplier’s list says several colours. Pick the colour that keeps the old product, with its code, stock, orders and history.',
  new:'Each new colour gets its own code and the same price. Its stock is unknown, so it says “ask” until somebody counts it, and it stays off the website until you put it there.',
  keeps:'Keeps the old product', none0:'Split', go:'Split {n} products into {m}', goOne:'Split 1 product into {m}', pick:'Tick the products to split', all:'Tick all shown', clear:'Untick all', more:'{n} more come after these', edit:'Change the colours',
  mixed:'Perhaps one product in two colours', set:'As many pieces as colours: perhaps a set with one of each', unknown:'Not every word is a colour we know', loose:'Read from the name alone',
  done:'{n} products split, {m} new codes', left:'{n} could not be split and stay as they are', undo:'Undo', last:'Last split: {n} products', back:'{n} products are one again', kept:'{n} stay split: a new colour is in use or was changed', failed:'Could not save. Check the list and try again.', colour:'Colour', family:'Family',
}, {
  title:'Nghi thiếu màu', none:'Chưa thấy sản phẩm nào thiếu màu.',
  why:'Đang là một sản phẩm, nhưng tên hoặc bảng của nhà cung cấp ghi nhiều màu. Chọn màu giữ sản phẩm cũ, cùng mã, tồn kho, đơn hàng và lịch sử.',
  new:'Mỗi màu mới có mã riêng và cùng giá. Chưa biết tồn kho nên màu mới hiện “hỏi lại” đến khi có người đếm, và chưa lên web đến khi bạn bật.',
  keeps:'Giữ sản phẩm cũ', none0:'Tách', go:'Tách {n} sản phẩm thành {m} mã', goOne:'Tách 1 sản phẩm thành {m} mã', pick:'Chọn sản phẩm cần tách', all:'Chọn tất cả đang hiện', clear:'Bỏ chọn tất cả', more:'Còn {n} sản phẩm nữa sau những dòng này', edit:'Sửa danh sách màu',
  mixed:'Có thể là một sản phẩm phối hai màu', set:'Số món bằng số màu: có thể là bộ mỗi món một màu', unknown:'Có từ không phải màu đã biết', loose:'Chỉ đọc được từ tên',
  done:'Đã tách {n} sản phẩm, thêm {m} mã mới', left:'{n} sản phẩm không tách được, giữ nguyên', undo:'Hoàn tác', last:'Lần tách gần nhất: {n} sản phẩm', back:'{n} sản phẩm đã gộp lại như cũ', kept:'{n} sản phẩm giữ nguyên: màu mới đã được dùng hoặc đã sửa', failed:'Chưa lưu được. Kiểm tra danh sách rồi thử lại.', colour:'Màu', family:'Dòng',
})
export const fill=(text:string,said:Record<string,string>)=>text.replace(/\{(\w)\}/g,(_,key:string)=>said[key] ?? '')
const SHOWN=40

/** Nobody but the owner and a deputy splits: for anybody else there is no list. */
export function useShort(all:Thing[]):{allowed:boolean;every:Short[]} {
  const box=useBox(), me=useMe(), may=useMayChange(), supplies=useAll('supply'), pairs=useAll('pair'), allowed=isDeputyOrOwner(box,me)
  return {allowed,every:useMemo(()=>allowed?shortOf(box,all).filter(({one})=>may(one.table) && may(one.table,one.row)):[],[box,all,supplies,pairs,allowed])}
}
export function useMissingColours(every:readonly Short[]) {
  const box=useBox(), w=useW(), shape=useMayShape(), {toast}=useToast()
  useAll('productRun')
  const [ticks,tick]=useState<Readonly<Record<string,boolean>>>({}), [keep,setKeep]=useState<Readonly<Record<string,number>>>({}), [busy,setBusy]=useState(false)
  const shown=every.slice(0,SHOWN)
  const on=(s:Short)=>ticks[s.one.id] ?? !s.found.doubt, chosen=shown.filter(on), codes=chosen.reduce((n,s)=>n+s.found.colours.length,0), last=lastSplit(box)
  const previews=useMemo(()=>{const taken=codesTaken(box); return new Map([...shown].sort((a,z)=>Number(on(z))-Number(on(a))).map(s=>[s.one.id,linesFor(s,keep[s.one.id] ?? 0,taken)]))},[box,every,ticks,keep])
  const undo=async(together:string)=>{
    const {back,kept}=unsplit(box,together), saved=await box.settled()
    if(saved.state!=='saved') return toast({type:'error',title:w.failed})
    const said=kept ? fill(w.kept,{n:formatNumber(kept)}) : undefined
    toast(back ? {type:'success',title:fill(w.back,{n:formatNumber(back)}),...(said?{description:said}:{})} : {type:'error',title:said ?? w.failed})
  }
  const go=async()=>{
    setBusy(true)
    const done=splitColours(box,chosen,keep,{colour:w.colour,family:w.family},chosen.every(s=>shape(s.one.table))), saved=await box.settled()
    setBusy(false); tick({}); setKeep({})
    if(saved.state!=='saved' || !done.split) return toast({type:'error',title:w.failed})
    toast({type:'success',title:fill(w.done,{n:formatNumber(done.split),m:formatNumber(done.made)}),...(done.left.length?{description:fill(w.left,{n:formatNumber(done.left.length)})}:{}),action:{label:w.undo,onClick:()=>void undo(done.together)}})
  }
  return {w,shown,more:every.length-shown.length,on,chosen,last,busy,keep,previews,undo,go,
    tick:(id:string,to:boolean)=>tick({...ticks,[id]:to}), tickAll:(to:boolean)=>tick(Object.fromEntries(shown.map(s=>[s.one.id,to]))), keeps:(id:string,at:number)=>setKeep({...keep,[id]:at}),
    press:fill(!chosen.length?w.none0:chosen.length===1?w.goOne:w.go,{n:formatNumber(chosen.length),m:formatNumber(codes)})}
}
