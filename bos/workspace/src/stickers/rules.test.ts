import { test } from 'vitest'
import assert from 'node:assert/strict'
import { clearOfWords, ownPlacement, placement, readPlacement, tilt } from './rules.ts'

test('a placement survives the message wire format, even with slashes in a person id',()=>{
  const id = 'done:mai/Trần'
  const angle = tilt(-40,-100)
  const marks = JSON.parse(JSON.stringify({[placement(id,.82,.21,angle)]:['nora']}))
  assert.deepEqual(readPlacement(Object.keys(marks)[0]!),{id,x:82,y:21,angle:-6})
})
test('only a standalone sticker has zero tilt',()=>{
  assert.equal(tilt(0,-100),5)
  assert.equal(tilt(200,0),17)
  assert.equal(readPlacement(placement('mouse',.5,.5,0))?.angle,0)
})
test('legacy marks, votes and malformed positions never become stickers',()=>{
  for (const key of ['yes','love','done','seen','hooray','vote.3','paper/%/0/0/1','paper/fox/101/1/3','paper/fox/0/0/-44']) assert.equal(readPlacement(key),undefined)
})

test('the two readers use one relative anchor, moving it only to clear type',()=>{
  const lines = [{left:52,right:289,top:25,bottom:47}]
  assert.deepEqual(clearOfWords(270,45,380,112,lines),{x:328,y:45})
  assert.deepEqual(clearOfWords(670,45,900,112,lines),{x:670,y:45})
  assert.equal(clearOfWords(200,45,320,85,[{left:0,right:320,top:0,bottom:85}]),undefined)
})

test('removing and undoing cannot take another person’s sticker or lose an intervening stamp',()=>{
  const key=placement('mouse',.55,.4,5)
  const original = {[key]:['mai','nora'],yes:['owen']}
  const after=ownPlacement(original,'nora',key)
  assert.deepEqual(after,{[key]:['mai'],yes:['owen']})
  const concurrent={...after,love:['duc']}
  const restored=ownPlacement(concurrent,'nora',undefined,key)
  assert.deepEqual(restored,{...original,love:['duc']})
  assert.deepEqual(ownPlacement(restored,'nora',undefined,key),restored)
})
