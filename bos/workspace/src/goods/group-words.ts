// origin: siso build. The words of a product with variants, in the list.
import { words } from '../base/words.ts'
import type { FamilyColourSummary } from './left.ts'

export const useLabels=words({
  variants:'Variants', remove:'Remove from group', removed:'Removed from group', varies:'Varies',
  out:'{n} sold out', low:'{n} low', blank:'{n} not counted', online:'{n} of {all} online',
  hereShort:'in stock', outShort:'out', askShort:'ask',
  pictured:'{p}/{t} pictured', inStockOf:'{n}/{t} in stock', askSupplier:'{n} ask supplier', supplierIn:'{n} from supplier', matchedOf:'{n}/{t} matched',
},{
  variants:'Biến thể', remove:'Tách khỏi nhóm', removed:'Đã tách khỏi nhóm', varies:'Khác nhau',
  out:'{n} hết hàng', low:'{n} sắp hết', blank:'{n} chưa đếm', online:'{n}/{all} trên web',
  hereShort:'sẵn', outShort:'hết', askShort:'liên hệ',
  pictured:'{p}/{t} có ảnh', inStockOf:'{n}/{t} còn hàng', askSupplier:'{n} hỏi NCC', supplierIn:'{n} NCC còn', matchedOf:'{n}/{t} đã ghép',
})

type Labels=ReturnType<typeof useLabels>

export function formatGroupCounts(summary:FamilyColourSummary,hasPicture:boolean,w:Labels,fmt:(n:number)=>string):string {
  const parts:string[]=[]
  if(hasPicture) parts.push(w.pictured.replace('{p}',fmt(summary.pictured)).replace('{t}',fmt(summary.total)))
  parts.push(w.inStockOf.replace('{n}',fmt(summary.inStock)).replace('{t}',fmt(summary.total)))
  if(summary.ask) parts.push(w.askSupplier.replace('{n}',fmt(summary.ask)))
  return parts.join(' · ')
}

export type GroupTheirsView=
  | {kind:'none'}
  | {kind:'ask';badge:string;detail:string}
  | {kind:'summary';head:string;detail?:string}

export function formatGroupTheirs(summary:FamilyColourSummary,w:Labels,fmt:(n:number)=>string):GroupTheirsView {
  if(!summary.matched) return {kind:'none'}
  const matched=w.matchedOf.replace('{n}',fmt(summary.matched)).replace('{t}',fmt(summary.total))
  if(summary.ask>0 && summary.supplierStock===0) {
    return {kind:'ask',badge:w.askSupplier.replace('{n}',fmt(summary.ask)),detail:matched}
  }
  const detail=summary.ask?`${w.askSupplier.replace('{n}',fmt(summary.ask))} · ${matched}`:matched
  return summary.supplierStock
    ? {kind:'summary',head:w.supplierIn.replace('{n}',fmt(summary.supplierStock)),detail}
    : {kind:'summary',head:matched}
}
