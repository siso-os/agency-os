// origin: siso build. The kitchen board has no task or read state.
import { expect,it } from 'vitest'
import { age, allowed, freePlace, life, position, type Pin } from './api.ts'
const one:Pin = {id:'pin',by:'mai',at:1000,pushed:1000,kind:'note',body:'Lunch?',x:200,y:120}
it('ages only notes and gives a pressed pin another fortnight',()=>{
  const then=one.at+life-1, fresh={...one,pushed:then}
  expect(age(one,then+1)).toBe(1)
  expect(age({...one,kind:'photo'},then+1)).toBe(0)
  expect(allowed(one,fresh,'duc',false,then)).toBe(true)
  expect(age(fresh,then+1)).toBeLessThan(.01)
  expect(allowed(one,fresh,'duc',false,then+1)).toBe(false)
})
it('lets a colleague move a pin, but only the pinner or owner may take it down',()=>{
  expect(allowed(one,{...one,x:350},'duc',false,2000)).toBe(true)
  expect(allowed(one,{...one,body:'Changed'},'duc',false,2000)).toBe(false)
  expect(allowed(one,null,'duc',false,2000)).toBe(false)
  expect(allowed(one,null,'mai',false,2000)).toBe(true)
  expect(allowed(one,null,'nora',true,2000)).toBe(true)
  expect(allowed(null,one,'duc',false,2000)).toBe(false)
})
it('keeps the paper on the board and prefers unoccupied cork',()=>{
  expect(position(-2,1500)).toEqual({x:0,y:1000})
  const p=freePlace([])
  expect(freePlace([{...one,...p}])).not.toEqual(p)
})
