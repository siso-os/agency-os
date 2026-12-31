// Speaking to Ask, without a browser: what is held is heard, what is let go is asked, and what stands in the way is said. No sound leaves the device before
// somebody said it may, and none ever where nothing leaves the business.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Hearing, PRESS, type Makes, type World } from '../workspace/src/ask/hear.ts'

type One = InstanceType<Makes>
const made: (One & { did: string[] })[] = []
const maker = (how: { here?: boolean; slow?: boolean } = {}): Makes => {
  class Fake { lang = ''; interimResults = false; continuous = false; onresult = null; onend: (() => void) | null = null; onerror = null; onstart: (() => void) | null = null; did: string[] = []
    constructor() { made.push(this as never) }
    start(track?: MediaStreamTrack) { this.did.push(track ? 'start with track' : 'start'); if (!how.slow) this.onstart?.() } stop() { this.did.push('stop') } abort() { this.did.push('abort'); this.onend?.() } }
  return Object.assign(Fake, how.here === undefined ? {} : { available: async () => (how.here ? 'available' : 'unavailable') }) as unknown as Makes
}
const heard = (ear: One, ...words: string[]) => ear.onresult!({ results: words.map((transcript) => [{ transcript }]) })
const world = (more: Partial<World> = {}): World => ({ makes: maker(), home: async () => false, allowed: () => true, allow: () => undefined, ...more })
const go = async (more: Partial<World> = {}) => { const ear = new Hearing(world(more)), asked: string[] = []; ear.onDone = (words) => { asked.push(words) }; await ear.hold('en'); return { ear, asked } }
beforeEach(() => { made.length = 0; vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

describe('hold, speak, let go', () => {
  it('writes the words as they are said and asks them when it is let go', async () => {
    const { ear, asked } = await go(); expect(ear.state).toBe('hears'); vi.advanceTimersByTime(900)
    heard(made[0]!, 'who owes'); expect(ear.words).toBe('who owes'); heard(made[0]!, 'who owes us money'); expect(asked).toEqual([])
    ear.release(); expect(ear.state).toBe('ends'); expect(made[0]!.did).toEqual(['start', 'stop']); heard(made[0]!, 'who owes us money right now'); made[0]!.onend!()
    expect(asked).toEqual(['who owes us money right now']); expect(ear.state).toBe('quiet'); expect(ear.words).toBe('')
  })
  it('does not wait for ever for the last words', async () => { const { ear, asked } = await go(); heard(made[0]!, 'what is late'); vi.advanceTimersByTime(900); ear.release(); vi.advanceTimersByTime(2_000); expect(asked).toEqual(['what is late']); heard(made[0]!, 'too late'); expect(ear.words).toBe('') })
  it('a breath does not end it while it is held', async () => { const { ear, asked } = await go(); heard(made[0]!, 'how did we do'); made[0]!.onend!(); expect(made).toHaveLength(2); expect(ear.state).toBe('hears'); heard(made[1]!, 'this month'); vi.advanceTimersByTime(900); ear.release(); made[1]!.onend!(); expect(asked).toEqual(['how did we do this month']) })
  it('a press goes on listening until the next one', async () => { const { ear, asked } = await go(); vi.advanceTimersByTime(PRESS - 100); ear.release(); expect(ear.free).toBe(true); vi.advanceTimersByTime(5_000); heard(made[0]!, 'who is on shift'); await ear.hold('en'); made[0]!.onend!(); expect(asked).toEqual(['who is on shift']) })
  it('taken back, nothing is asked and the words are kept to write on with', async () => { const { ear, asked } = await go(); heard(made[0]!, 'pay the'); expect(ear.drop()).toBe('pay the'); vi.advanceTimersByTime(5_000); expect(asked).toEqual([]); expect(ear.state).toBe('quiet'); expect(ear.why).toBeUndefined() })
  it('whoever has to let go to answer the browser is heard from there', async () => { const { ear } = await go({ makes: maker({ slow: true }) }); vi.advanceTimersByTime(3_000); expect(ear.state).toBe('opens'); ear.release(); expect(ear.free).toBe(true); made[0]!.onstart!(); expect(ear.state).toBe('hears') })
  it('silence is said, and asks nothing', async () => { const { ear, asked } = await go(); vi.advanceTimersByTime(900); ear.release(); made[0]!.onend!(); expect(ear.why).toBe('nothing'); expect(asked).toEqual([]) })
  it('listens in the language it is asked for', async () => { const ear = new Hearing(world()); await ear.hold('vi'); expect(made[0]!.lang).toBe('vi-VN') })
})
describe('where the sound goes', () => {
  it('asks once first, and opens nothing before the yes', async () => {
    let yes = false; const sound = vi.fn(), { ear } = await go({ allowed: () => yes, allow: (next) => { yes = next }, sound }); expect(ear.state).toBe('asks'); expect(made).toHaveLength(0); expect(sound).not.toHaveBeenCalled()
    ear.answer(false); expect(ear.state).toBe('quiet'); await ear.hold('en'); expect(ear.state).toBe('asks'); ear.answer(true); sound.mockResolvedValue({ level: () => 0, close: () => undefined }); await ear.hold('en'); expect(ear.state).toBe('hears')
  })
  it('never leaves a business that keeps all at home, whatever was allowed', async () => { const { ear } = await go({ home: async () => true }); expect(ear.why).toBe('home'); expect(made).toHaveLength(0) })
  it('nor one of which nobody can say it', async () => { const { ear } = await go({ home: async () => { throw new Error('offline') } }); expect(ear.why).toBe('line'); expect(made).toHaveLength(0) })
  it('is heard on the device where that can be done: then there is nothing to ask', async () => { const { ear } = await go({ makes: maker({ here: true }), home: async () => true, allowed: () => false }); expect(ear.state).toBe('hears'); expect(made[0]!.processLocally).toBe(true) })
})
describe('an owner switched it off', () => {
  it('is said before anything else, and nothing is opened or asked', async () => { const sound = vi.fn(), { ear } = await go({ off: () => true, makes: undefined, allowed: () => false, sound }); expect(ear.why).toBe('off'); expect(ear.state).toBe('quiet'); expect(made).toHaveLength(0); expect(sound).not.toHaveBeenCalled() })
})
describe('the microphone', () => {
  const failing = (name: string) => ({ sound: async () => { throw Object.assign(new Error(name), { name }) } })
  it.each([['NotAllowedError', 'refused'], ['NotFoundError', 'none'], ['NotReadableError', 'busy']])('%s is said as "%s"', async (name, why) => { const { ear } = await go(failing(name)); expect(ear.why).toBe(why); expect(ear.state).toBe('quiet'); expect(made).toHaveLength(0) })
  it.each([['not-allowed', 'refused'], ['audio-capture', 'none'], ['network', 'line'], ['language-not-supported', 'cannot']])('the browser says %s, and so do we', async (error, why) => { const { ear, asked } = await go(); made[0]!.onerror!({ error }); made[0]!.onend!(); expect(ear.why).toBe(why); expect(asked).toEqual([]) })
  it('a browser that cannot hear says so', async () => { const { ear } = await go({ makes: undefined }); expect(ear.why).toBe('cannot') })
  it('is let go of at the end, at a mistake and when it is taken back', async () => {
    for (const end of [(ear: Hearing) => { heard(made.at(-1)!, 'hello'); vi.advanceTimersByTime(900); ear.release(); made.at(-1)!.onend!() }, () => { made.at(-1)!.onerror!({ error: 'network' }); made.at(-1)!.onend!() }, (ear: Hearing) => { ear.drop() }]) {
      const close = vi.fn(), track = {} as MediaStreamTrack, { ear } = await go({ sound: async () => ({ track, level: () => .6, close }) }); expect(made.at(-1)!.did[0]).toBe('start with track'); expect(ear.level()).toBe(.6); end(ear); expect(close).toHaveBeenCalledOnce(); expect(ear.level()).toBe(0)
    }
  })
})
