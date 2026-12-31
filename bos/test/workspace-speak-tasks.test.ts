// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { Away } from '../workspace/src/base/model.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { readTasks } from '../workspace/src/mine/batch.ts'
import { addTasks } from '../workspace/src/mine/add-tasks.ts'
import { knownIn } from '../workspace/src/mine/work.ts'

const now = { day: '2026-12-30', minute: 540 }
function open() {
  const held = bare({ zone: 'UTC' })
  held.person!.push(...['Hana Lee', 'Mai Nguyễn', 'Mai Trần'].map(name => ({ ...held.person![0]!, id: name, name })))
  return new Box(memorySource(), held)
}
const people = knownIn(open(), undefined)
const cases = [
  ['Call Northline tomorrow at ten, ask Hana for the photos by Friday, and we need new cups, no rush', 'Call Northline | 2026-12-31 | 10:00 / Ask Hana for the photos | 2027-01-01 / We need new cups, no rush'],
  ['Gọi Minh mai 10 giờ, gửi ảnh thứ Năm tuần sau và mua thêm cốc, không gấp', 'Gọi Minh | 2026-12-31 | 10:00 / Gửi ảnh | 2027-01-07 / Mua thêm cốc, không gấp'],
  ['Call Mai mai 10 giờ and send photos thứ Năm tuần sau', 'Call Mai | 2026-12-31 | 10:00 / Send photos | 2027-01-07'],
  ['Buy milk Friday. No, make it Thursday', 'Buy milk | 2026-12-31'],
  ['Call Ana and order rice Friday, no, make it Thursday', 'Call Ana / Order rice | 2026-12-31'],
  ['Gửi Mai thứ Sáu, không, đổi sang thứ Năm', 'Gửi Mai | 2026-12-31'],
  ['Pay rent today at noon', 'Pay rent | 2026-12-30 | 12:00'],
  ['Ask Hana for photos by Friday', 'Ask Hana for photos | 2027-01-01'],
  ['Print cards assign to Hana tomorrow', 'Print cards | Hana Lee | 2026-12-31'],
  ['Gửi ảnh giao cho Mai', 'Gửi ảnh | ? Mai Nguyễn, Mai Trần'],
  ['Call @Mai today', 'Call | ? Mai Nguyễn, Mai Trần | 2026-12-30'],
  ['Buy tea @Zed', 'Buy tea @Zed'],
  ['Meet @Ha', 'Meet @Ha'],
  ['Pick up orders Friday or Saturday', 'Pick up orders Friday or Saturday'],
  ['Gửi ảnh thứ Hai hoặc thứ Ba', 'Gửi ảnh thứ Hai hoặc thứ Ba'],
  ['Book a room next week', 'Book a room next week'],
  ['Send invoice 3/4', 'Send invoice 3/4'],
  ['Go to market 31/12', 'Go to market | 2026-12-31'],
  ['Buy cups 2027-02-29', 'Buy cups 2027-02-29'],
  ['Milk, sugar and tea', 'Milk, sugar and tea'],
  ['- Call Mai\r\n- Buy cups tomorrow\n\n• Ask Hana', 'Call Mai / Buy cups | 2026-12-31 / Ask Hana'],
  ['1. Gọi Lan mai\n2. Send the deck Friday at 3pm', 'Gọi Lan | 2026-12-31 / Send the deck | 2027-01-01 | 15:00'],
  ['Call at ten', 'Call | 10:00'],
  ['Đặt bánh lúc 9 giờ rưỡi sáng mai', 'Đặt bánh | 2026-12-31 | 09:30'],
  ['Check stock today at 14:20; book car tomorrow at six pm', 'Check stock | 2026-12-30 | 14:20 / Book car | 2026-12-31 | 18:00'],
  ['Send notes tomorrow at ten, no, make it Thursday', 'Send notes | 2026-12-31 | 10:00'],
  ['Mua bút và giấy rồi gọi Minh ngày mai', 'Mua bút và giấy / Gọi Minh | 2026-12-31'],
  ['Call @Hana 2027-02-03 at 08:45', 'Call | Hana Lee | 2027-02-03 | 08:45'],
  ['Pack boxes maybe Friday', 'Pack boxes maybe Friday'],
  ['Buy cups tomorrow and replenish tea Friday', 'Buy cups | 2026-12-31 / Replenish tea | 2027-01-01'],
] as const
function result(input: string) {
  return readTasks(input, now, people).map(one => [one.title, one.which ? '? ' + one.which.join(', ') : one.who.join(', '), one.day, one.time === undefined ? '' : new Date(one.time * 60_000).toISOString().slice(11, 16)].filter(Boolean).join(' | ')).join(' / ')
}
describe('the same words, spoken, pasted or typed', () => {
  it.each(cases)('%s → %s', (input, expected) => { expect(result(input)).toBe(expected) })
  it('capitalises a title without changing a mixed-case brand or the rest of its words', () => {
    expect(result('iPhone cases\ngửi ảnh iPhone\nask Hana')).toBe('iPhone cases / Gửi ảnh iPhone / Ask Hana')
  })
  it('also recognises action boundaries after a time when dictation omits punctuation', () => {
    expect(result(cases[0][0].replaceAll(',', ''))).toBe(cases[0][1].replace(',', ''))
    expect(result('Mai 10 giờ gọi Lan')).toBe('Gọi Lan | 2026-12-31 | 10:00')
  })
  it('does not save recurring rules or durations behind invisible fields', () => {
    expect(result('Pack tea every Friday')).toBe('Pack tea every Friday')
    expect(result('Meet tomorrow from 9am to 10am')).toBe('Meet tomorrow from 9am to 10am')
  })
  it('matches a full name, keeps a missing one intact and separates ambiguity about people and dates', () => {
    expect(result('Send photos assign to Mai Nguyen Friday')).toBe('Send photos | Mai Nguyễn | 2027-01-01')
    expect(result('Send photos assign to Zed')).toBe('Send photos assign to Zed')
    expect(result('Send photos @Mai Friday or Saturday')).toBe('Send photos Friday or Saturday | ? Mai Nguyễn, Mai Trần')
  })
  it('holds rows, appointments and notices until confirmation and takes exactly that group back', async () => {
    const box = open(), before = box.all('row'), tasks = readTasks('Call @Hana tomorrow at ten\nPrint cards\nMake tea', now, people)
    expect(box.all('row')).toEqual(before)
    const saved = await addTasks(box, tasks, 'changed')
    expect(box.all('row')).toHaveLength(before.length + 3)
    expect(box.all('day')).toHaveLength(1)
    expect(box.all('notice')).toHaveLength(1)
    await addTasks(box, readTasks('Do this later', now, people), 'changed')
    await saved.undo()
    expect(box.all('row').map(one => one.values.name)).toEqual(['Do this later'])
    expect(box.all('day')).toHaveLength(0)
    expect(box.all('notice')).toHaveLength(0)
  })
  it('refuses ambiguous assignments or a missing day for a time before writing any rows', async () => {
    const box = open()
    for (const input of ['Buy milk\nCall @Mai', 'Pick up cups\nCall at ten']) await expect(addTasks(box, readTasks(input, now, people), 'changed')).rejects.toThrow('changed')
    expect(box.all('row')).toHaveLength(0)
  })
  it('keeps the batch available offline and lets Undo remove it before reconnecting', async () => {
    const box = open()
    box.source.write = async () => { throw new Away('offline') }
    try {
      const added = await addTasks(box, readTasks('Buy milk\nCall tomorrow at 9am', now, people), 'changed')
      expect(added.waiting).toBe(true)
      expect(box.all('row')).toHaveLength(2)
      expect(await added.undo()).toBe('waiting')
      expect(box.all('row')).toHaveLength(0)
      expect(box.all('day')).toHaveLength(0)
    } finally { box.dispose() }
  })
  it('rolls all the rows and notices back if saving is refused', async () => {
    const box = open()
    box.source.write = async () => { throw Error('refused') }
    await expect(addTasks(box, readTasks('Buy milk\nCall @Hana tomorrow at 9am', now, people), 'changed')).rejects.toThrow('refused')
    expect(box.all('row')).toHaveLength(0)
    expect(box.all('day')).toHaveLength(0)
    expect(box.all('notice')).toHaveLength(0)
  })
  it('never undoes half a batch after somebody edits a title', async () => {
    const box = open(), added = await addTasks(box, readTasks('Buy milk\nCall tomorrow at 9am', now, people), 'changed')
    box.patch('row', box.all('row')[0]!.id, { values: { name: 'New title' } })
    await expect(added.undo()).rejects.toThrow('changed')
    expect(box.all('row')).toHaveLength(2)
    expect(box.all('day')).toHaveLength(1)
  })
})
