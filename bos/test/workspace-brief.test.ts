// What reads meaning out of typed words holds nobody up, however much of one sign it is given.
import { expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { stepsOf } from '../workspace/src/checks/ready.ts'
import { readNeeds } from '../workspace/src/rota/read.ts'
import { sample } from '../workspace/src/sample.ts'
import { readPart, readScreen } from '../workspace/src/screens/read.ts'
import { readVote } from '../workspace/src/talk/make.ts'

const box = new Box({ read: async () => ({}), write: async () => {} }, sample())
const READERS: Record<string, (text: string) => unknown> = {
  'the steps of a checklist': (text) => stepsOf(`Fridge${text}`),
  'a rota in words': (text) => readNeeds(`mon 9-17 ${text}`, '2026-12-24'),
  'a vote': (text) => readVote(`Where? pho${text}`, 'en'),
  'a screen in words': (text) => readScreen(box, `tasks ${text}`),
  'one part of a screen': (text) => readPart(box, `tasks ${text}`),
}
it.each(Object.entries(READERS))('%s', (_, read) => {
  for (const sign of [' ', '[', '(', '1 ', '"', ', ', '- ']) { const began = performance.now(); read(sign.repeat(200_000 / sign.length)); expect([sign, performance.now() - began < 1_500]).toEqual([sign, true]) }
})
it('and reads what a person writes as before', () => { expect(stepsOf('Fridge [0..5 °C]\nThe floor? [Good / Wet]').map((one) => one.ask)).toEqual(['number', 'choice']); expect(readVote('Where? Pho, pizza or salad', 'en').options).toEqual(['Pho', 'Pizza', 'Salad']) })
