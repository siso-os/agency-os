// @vitest-environment jsdom
// A table on a phone: what a card says of its row, where a push takes it, and what a finger has to do for that.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { pushedRows, type Pushes } from '../src/loved/use-swipe.ts'
import type { Field, Row, Table, View } from '../workspace/src/base/model.ts'
import { faceOf, nameOf, onwardOf } from '../workspace/src/tables/face.ts'

const field = (id: string, type: Field['type'], part: Partial<Field> = {}): Field => ({ id, name: id, type, ...part })
const VIEW: View = { id: 'v', name: 'All', kind: 'grid', tests: [], sort: [], hidden: [] }
const STATE = field('state', 'choice', { options: [{ id: 'open', label: 'Open', tone: 'warn' }, { id: 'sent', label: 'Sent', tone: 'info' }, { id: 'paid', label: 'Paid', tone: 'ok' }, { id: 'void', label: 'Called off', tone: 'neutral' }] })
const TABLE = (...fields: Field[]): Table => ({ id: 't', name: 'T', one: 'Row', icon: 'Table2', order: 1, by: 'ann', at: 0, views: [VIEW], fields: [field('name', 'text'), ...fields] })
const ROW = (values: Record<string, unknown>, part: Partial<Row> = {}): Row => ({ id: 'r', table: 't', order: 1, values: { name: 'n', ...values }, by: 'ann', at: 1, made: 1, ...part })
const ids = (table: Table, view = VIEW) => { const face = faceOf(table, view); return { end: face.end?.id, state: face.state?.id, under: face.under.map((one) => one.id), picture: face.picture?.id, call: face.call?.id } }

describe('the face of a row', () => {
  it('puts the amount it comes to at the right, never the price of one', () => expect(ids(TABLE(field('count', 'number'), field('price', 'money'), field('total', 'sum', { currency: 'USD' }), STATE))).toEqual({ end: 'total', state: 'state', under: ['count'], picture: undefined, call: undefined }))
  it('puts the day something is due there when there is no money, and one figure when there is no day', () => {
    expect(ids(TABLE(field('born', 'date'), field('due', 'date', { due: true }))).end).toBe('due')
    expect(ids(TABLE(field('seats', 'number'))).end).toBe('seats'); expect(ids(TABLE(field('seats', 'number'), field('floor', 'number'))).end).toBeUndefined()
  })
  it('always says a day somewhere, and leaves long words, files and what the list is grouped by out', () => {
    const table = TABLE(field('a', 'text'), field('b', 'text'), field('c', 'text'), field('joined', 'date'), field('note', 'long'), field('cost', 'money'))
    expect(ids(table).under).toEqual(['a', 'b', 'joined']); expect(ids(table, { ...VIEW, group: 'a' }).under).toEqual(['b', 'c', 'joined'])
  })
  it('finds the picture and the number to call wherever they stand', () => expect(ids(TABLE(field('a', 'text'), field('photo', 'picture'), field('phone', 'phone')))).toMatchObject({ picture: 'photo', call: 'phone', under: ['a'] }))
  it('names a day that does not say what it is', () => { expect(nameOf(field('Born', 'date'))).toBe('Born '); expect(nameOf(field('Day', 'date'))).toBe(''); expect(nameOf(field('Ngày', 'date'))).toBe(''); expect(nameOf(field('Pay by', 'date', { due: true }))).toBe('') })
})
describe('where a row goes next', () => {
  const next = (values: Record<string, unknown>, part?: Partial<Row>) => onwardOf(TABLE(STATE), ROW(values, part))
  it('takes one step at a time towards done, and a long push all the way', () => { expect(next({ state: 'open' })).toMatchObject({ choice: { id: 'sent' }, last: { id: 'paid' } }); expect(next({ state: 'sent' })?.choice.id).toBe('paid'); expect(next({})?.choice.id).toBe('open') })
  it('goes nowhere once it is done, called off or thrown away, or when nothing says what done is', () => { expect(next({ state: 'paid' })).toBeUndefined(); expect(next({ state: 'void' })).toBeUndefined(); expect(next({ state: 'open' }, { bin: 1 })).toBeUndefined(); expect(onwardOf(TABLE(field('a', 'text')), ROW({}))).toBeUndefined() })
})
describe('a row under a finger', () => {
  let stop: (() => void) | void, list: HTMLElement
  afterEach(() => { stop?.(); list.remove(); vi.useRealTimers() })
  const open = (part: Partial<Pushes> = {}) => {
    vi.useFakeTimers(); list = document.body.appendChild(document.createElement('ul')); list.innerHTML = '<li data-row="a"><button>Anna</button></li>'
    const told = { onGo: vi.fn(), onHold: vi.fn(), onPush: vi.fn() }, row = list.firstElementChild as HTMLElement, button = list.querySelector('button')!, press = vi.fn(); button.addEventListener('click', press)
    stop = pushedRows(() => ({ can: () => true, ...told, ...part }))(list)
    let at = 0
    const finger = (name: string, x: number, y = 0) => { const point = { clientX: 100 + x, clientY: 100 + y }, event = Object.assign(new Event(name, { bubbles: true, cancelable: true }), { touches: name === 'touchend' ? [] : [point] }); Object.defineProperty(event, 'timeStamp', { value: at += 200 }); button.dispatchEvent(event); return event }
    const push = (x: number, y = 0) => { finger('touchstart', 0); finger('touchmove', x / 2, y / 2); finger('touchmove', x, y); finger('touchend', x, y) }
    return { ...told, row, button, press, finger, push }
  }
  it('goes on when it is pushed far enough, further when it is pushed twice as far, and home when it is not', () => {
    const { onGo, push, row } = open()
    push(40); expect(onGo).not.toHaveBeenCalled(); push(100); expect(onGo).toHaveBeenLastCalledWith('a', 'on', false); push(-100); expect(onGo).toHaveBeenLastCalledWith('a', 'more', false); push(230); expect(onGo).toHaveBeenLastCalledWith('a', 'on', true)
    vi.advanceTimersByTime(400); expect(row.dataset.push).toBeUndefined(); expect(row.style.getPropertyValue('--by')).toBe('')
  })
  it('leaves up and down to the page', () => { const { onGo, onPush, finger } = open(); finger('touchstart', 0); const move = finger('touchmove', 20, 60); finger('touchmove', 200, 80); finger('touchend', 200, 80); expect(move.defaultPrevented).toBe(false); expect(onPush).not.toHaveBeenCalled(); expect(onGo).not.toHaveBeenCalled() })
  it('gives a little and comes back when there is nowhere to go', () => { const { onGo, finger, row } = open({ can: () => false }); finger('touchstart', 0); finger('touchmove', 300); expect(parseFloat(row.style.getPropertyValue('--by'))).toBeLessThanOrEqual(26); finger('touchend', 300); expect(onGo).not.toHaveBeenCalled() })
  it('is chosen when it is held still, and the press a finger leaves behind opens nothing', () => {
    const { onHold, button, press, finger, push } = open(); finger('touchstart', 0); vi.advanceTimersByTime(500); expect(onHold).toHaveBeenCalledWith('a'); finger('touchend', 0); button.click(); expect(press).not.toHaveBeenCalled(); button.click(); expect(press).toHaveBeenCalledOnce()
    push(120); button.click(); expect(press).toHaveBeenCalledOnce()
  })
})
