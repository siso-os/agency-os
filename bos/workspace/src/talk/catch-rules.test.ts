// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { Box } from '../base/box.ts'
import { sample } from '../sample.ts'
import { cards, contextFor, markCard, preview } from './catch-rules.ts'
import { unreadIn } from './room-read.ts'

function setup() {
  const box = new Box({read:async()=>({}),write:async()=>{}},sample())
  box.me = 'ines'
  const room = box.put('room',{id:'shift',name:'Shift',kind:'room',people:['ines','leo'],order:1,read:{ines:1}})
  const add = (at:number,by='leo',under?:string) => box.put('message',{id:'shift'+at,room:room.id,by,at,words:'Hello',marks:{},under})
  const list = () => cards(box).filter(c => c.room.id === room.id)
  return {box,room,add,list}
}

it('counts only notified replies and keeps their read and undo independent',()=>{
  const {box,room,add,list} = setup()
  const parent = add(1,'ines')
  add(2)
  const reply = add(3,'leo',parent.id)
  add(4,'leo',parent.id)
  add(5,'ines')
  box.put('notice',{id:'reply',to:box.me,by:'leo',at:3,words:'Hello',on:{of:'room',id:room.id,at:reply.id}})
  expect(unreadIn(box,room)).toBe(2)
  const undo = markCard(box,list()[1]!)!
  expect(list().map(c=>c.parent?.id)).toEqual([parent.id])
  const restore = markCard(box,list()[0]!)!
  expect(list()).toHaveLength(0)
  undo()
  restore()
  expect(list()).toHaveLength(2)
  box.drop('message',parent.id)
  expect(list()).toHaveLength(1)
})

it('keeps late messages, respects newer reads on another device and preserves other readers',()=>{
  const {box,room,add,list} = setup()
  add(2)
  const card = list()[0]!
  add(3)
  const shown = preview(list()[0]!,card)
  expect(shown.messages.map(m=>m.at)).toEqual([2])
  const undo = markCard(box,shown)!
  expect(list()[0]!.messages.map(m=>m.at)).toEqual([3])
  box.patch('room',room.id,{read:{ines:3,leo:7}})
  undo()
  expect(markCard(box,card)).toBeUndefined()
  expect(box.one('room',room.id)?.read).toEqual({ines:3,leo:7})
})

it('drops deleted, muted and revoked conversations including stale actions',()=>{
  const {box,room,add,list} = setup()
  const one = add(2)
  box.drop('message',one.id)
  expect(list()).toHaveLength(0)
  for (let i=3;i<1003;i++) add(i)
  const card = list()[0]!
  expect(card.messages).toHaveLength(1000)
  box.patch('room',room.id,{quiet:true})
  expect(list()).toHaveLength(0)
  box.patch('room',room.id,{quiet:false,people:['leo']})
  expect(list()).toHaveLength(0)
  expect(markCard(box,card)).toBeUndefined()
})

it('shows two older lines in this conversation without moving the unread boundary',()=>{
  const {box,room,add,list} = setup()
  add(1)
  add(2,'ines')
  add(3)
  add(4,'leo','shift1')
  box.patch('room',room.id,{read:{ines:4}})
  add(5)
  const card = list()[0]!
  expect(contextFor(box.all('message'),card).map(m=>m.at)).toEqual([2,3])
  const undo = markCard(box,card)!
  undo()
  expect(list()[0]!.messages.map(m=>m.at)).toEqual([5])
  add(6)
  expect(contextFor(box.all('message'),list()[0]!)).toEqual([])
})
