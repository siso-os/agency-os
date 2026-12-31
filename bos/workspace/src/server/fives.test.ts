// origin: siso build. No durable event, no spectators and no late replies.
import { expect, it } from 'vitest'
import { fives } from './fives.ts'

const spot = (who:string) => ({who,tab:who,path:'home',at:1})
it('pairs two people, rejects other hands and gives both the same instant',()=>{
  const hands = fives()
  hands.ask('a','b',undefined,100)
  hands.ask('a','c',undefined,110)
  hands.ask('c','b',undefined,120)
  expect(hands.show('c',spot('b')).five).toBeUndefined()
  expect(hands.show('a',spot('c')).five).toBeUndefined()
  hands.ask('b','a',99,130)
  expect(hands.show('a',spot('b')).five?.hit).toBeUndefined()
  hands.ask('b','a',100,150)
  const hit = hands.show('a',spot('b')).five?.hit
  expect(hit).toBe(370)
  expect(hands.show('b',spot('a')).five?.hit).toBe(hit)
  hands.trim(1700,()=>true)
  expect(hands.show('b',spot('a')).five).toBeUndefined()
})
it('expires unanswered, limits a minute per pair and withdraws for calls or quiet time',()=>{
  const hands = fives()
  hands.ask('a','b',undefined,100)
  hands.trim(20100,()=>true)
  hands.ask('b','a',100,20200)
  hands.ask('a','b',undefined,59900)
  expect(hands.show('b',spot('a')).five).toBeUndefined()
  hands.ask('a','b',undefined,60100)
  expect(hands.show('b',spot('a')).five?.at).toBe(60100)
  hands.trim(60200,id=>id!=='b')
  expect(hands.show('a',spot('b')).five).toBeUndefined()
  expect(hands.show('b',spot('a')).five).toBeUndefined()
})

it('turns crossing invitations into one shared bump that lasts through the bounce',()=>{
  const hands = fives()
  hands.ask('a','b',undefined,100)
  hands.ask('b','a',undefined,110)
  hands.trim(1530,()=>true)
  expect(hands.show('a',spot('b')).five?.hit).toBe(330)
  expect(hands.show('b',spot('a')).five?.hit).toBe(330)
  hands.trim(1600,()=>true)
  expect(hands.show('b',spot('a')).five).toBeUndefined()
})
