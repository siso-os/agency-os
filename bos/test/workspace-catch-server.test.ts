// @vitest-environment node
import { afterEach, expect, it } from 'vitest'
import { asSeen, told } from '../workspace/src/server/sight.ts'
import { came, edit, open, shutAll } from './workspace-ways-kit.ts'
import type { Room } from '../workspace/src/base/model.ts'

afterEach(shutAll)
it('keeps read positions private and rejects an undo queued on another device',async()=>{
  const os = await open(), ann = await came(os,'ann'), phone = await came(os,'ann')
  const room: Room = { id:'shift', name:'Shift', kind:'room', order:1, people:['ann','bob'], read:{} }
  expect((await ann.put(edit('room',null,room))).status).toBe(200)
  const first = {...room,read:{ann:10}}, next = {...room,read:{ann:20}}
  expect((await phone.put(edit('room',room,first))).status).toBe(200)
  expect((await ann.put(edit('room',first,next))).status).toBe(200)
  expect((await phone.put(edit('room',first,{...room,read:{ann:0}}))).status).toBe(409)
  const held = os.box.one('room',room.id)!
  expect(asSeen(os.box,'ann','room',held).read).toEqual({ann:20})
  expect(asSeen(os.box,'bob','room',held).read).toEqual({})
  expect(told(os.box,'bob','room',held,{read:held.read})).toEqual({read:{}})
})

it('accepts a second reader’s own cursor on a shared room and protects the first reader',async()=>{
  const os = await open(), ann = await came(os,'ann'), bob = await came(os,'bob')
  const room: Room = { id:'shared', name:'Shared', kind:'room', order:1, people:['ann','bob'], read:{ann:12} }
  expect((await ann.put(edit('room',null,room))).status).toBe(200)
  const visible = asSeen(os.box,'bob','room',room)
  expect(visible.read).toEqual({})
  const read = {...visible,read:{bob:14}}
  expect((await bob.put(edit('room',visible,read))).status).toBe(200)
  expect(os.box.one('room',room.id)?.read).toEqual({ann:12,bob:14})
  expect((await bob.put(edit('room',read,{...read,read:{bob:14,ann:999}}))).status).not.toBe(200)
  expect(os.box.one('room',room.id)?.read).toEqual({ann:12,bob:14})
})
