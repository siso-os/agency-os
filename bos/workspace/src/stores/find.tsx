// origin: siso build. Search the public identity only.
import { Store } from 'lucide-react'
import { fold } from '../base/fold.ts'
import { to } from '../base/kind.ts'
import type { Module } from '../modules.tsx'
export const stores = (): Pick<Module,'find'> => ({
  find:(box,words)=>box.all('stores').filter(s=>words.every(w=>fold(s.title+' '+s.client+' '+s.address).includes(w))).map(s=>({id:s.id,title:s.title,line:s.address,icon:<Store/>,href:to('stores',s.id),worth:3})),
})
