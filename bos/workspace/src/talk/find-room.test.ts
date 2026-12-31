import { expect, it } from 'vitest'
import { findRoom, localDay, type Filter } from './find-room.ts'
import type { Message, Room, Kept } from '../base/model.ts'

const room = {id:'r',kind:'room',people:['a'],closed:true} as Room
const line = {room:'r',words:'Đà Nẵng',by:'b',marks:{},at:Date.now()} as Message
const lines = Array.from({length:33},(_,n)=>({...line,id:String(n),at:line.at-n}))
const files = [{id:'i',type:'image/png',name:'Anh.png'},{id:'d',type:'text/plain',name:'Log.txt'}] as Kept[]
const search = (filter:Partial<Filter>, all:Message[]=lines, me='a')=>findRoom(room,me,all,id=>files.find(f=>f.id===id),{text:'',person:'',day:'',kind:'',...filter})
it('finds every occurrence across accents and combines person and day',()=>{
  expect(search({text:'da nang'})).toHaveLength(33)
  expect(search({day:localDay(line.at),person:'b'},[line])).toHaveLength(1)
  expect(search({person:'a'})).toHaveLength(0)
  expect(search({day:'2020-01-01'})).toHaveLength(0)
})
it('excludes revoked rooms, folded notes and other rooms',()=>{
  expect(search({},lines,'removed')).toEqual([])
  expect(search({},[{...line,room:'x'},{...line,marks:{folded:['b']}}])).toEqual([])
})
it('separates photos, documents and links and includes thread hits',()=>{
  const all=[{...line,files:['i','d'],under:'parent',words:'https://example.org'}]
  expect(search({kind:'photos'},all)[0]?.file?.id).toBe('i')
  expect(search({kind:'files',text:'log'},all)[0]?.file?.id).toBe('d')
  expect(search({kind:'links'},all)[0]?.message.under).toBe('parent')
})
