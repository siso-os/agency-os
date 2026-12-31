// @vitest-environment jsdom
// origin: siso build. Posts and words of products where every yes is said: each stands there with its picture and its text, a yes that cannot be given leads
// to what has to be put right, and a no says why.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { modulesFor } from '../workspace/src/all.tsx'
import { asksFor } from '../workspace/src/asks.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import type { Held } from '../workspace/src/base/model.ts'
import { ModulesContext } from '../workspace/src/modules.tsx'
import { ifYes, mayTogether, queueOf } from '../workspace/src/yes/queue.ts'
import Yes from '../workspace/src/yes/yes.tsx'

let held: Held, bare: Held
const open = (from = held) => new Box(memorySource(), structuredClone(from)), now = Date.now()
const queue = (box: Box, lang: 'en' | 'vi' = 'en') => queueOf(box, Object.entries(asksFor(lang)).flatMap(([of, ask]) => ask(box).map((one) => ({ ...one, of }))), lang, now).mine.filter((one) => one.of === 'posts' || one.of === 'words')
beforeAll(async () => { const { shop } = await import('../workspace/src/sample/shop/open.ts'), made = async (pictures?: string) => { const start = await shop({ now, ...(pictures ? { pictures } : {}) }); return ((start as { held?: Held }).held ?? start) as Held }; held = await made('/pictures'); bare = await made() }, 60_000)
beforeEach(() => { setLocale('en'); location.hash = '' })

describe('posts and words among the approvals', () => {
  it('all of them stand there, also the one that cannot have its yes yet', () => {
    const box = open(), all = queue(box); expect(all.map((one) => one.id).sort()).toEqual([...box.all('pitch'), ...box.all('copy')].filter((one) => one.state === 'asks').map((one) => one.id).sort()); expect(all.every((one) => !!one.yes && !!one.refuse)).toBe(true)
    const stopped = all.filter((one) => one.yes!.opens); expect(stopped).toHaveLength(1); expect(ifYes(box, stopped[0]!, 'en')).toBeUndefined(); stopped[0]!.yes!.run(); expect(location.hash).toContain(stopped[0]!.id); expect(box.one('copy', stopped[0]!.id)!.state).toBe('asks')
  })
  it('a yes puts the words on the product, and a post in its place with its price', () => {
    const box = open(), all = queue(box), words = all.find((one) => one.of === 'words' && !one.yes!.opens)!, post = all.find((one) => one.of === 'posts')!; words.yes!.run(); post.yes!.run()
    expect(box.one('copy', words.id)!.state).toBe('yes'); expect(box.one('pitch', post.id)).toMatchObject({ state: 'yes', price: { cents: expect.any(Number) } }); expect(queue(box).map((one) => one.id)).not.toContain(post.id); expect(ifYes(box, post, 'en')).toContain('its hour'); expect(ifYes(box, words, 'vi')).toContain('Mô tả')
  })
  it('a post for a network that takes none without a picture waits for its picture', () => {
    const box = open(bare), post = queue(box).find((one) => one.of === 'posts' && !!one.yes!.opens)!; post.yes!.run(); expect(location.hash).toContain(post.id); expect(box.one('pitch', post.id)!.state).toBe('asks')
  })
  it('a no needs its reason, and whoever wrote it reads it', () => {
    const box = open(), all = queue(box), words = all.find((one) => one.of === 'words')!, post = all.find((one) => one.of === 'posts')!; words.refuse!('  '); post.refuse!(''); expect([box.one('copy', words.id)!.state, box.one('pitch', post.id)!.state]).toEqual(['asks', 'asks'])
    words.refuse!('Say how deep it is'); post.refuse!('Not before the new year'); expect(box.one('copy', words.id)).toMatchObject({ state: 'no', said: { no: 'Say how deep it is' } }); expect(box.one('pitch', post.id)).toMatchObject({ state: 'draft', said: { no: 'Not before the new year' } })
  })
  it('what everybody will read is answered one by one', () => { const all = queue(open()); expect(all.filter((one) => one.of === 'posts').some(mayTogether)).toBe(false); expect(all.filter((one) => one.of === 'words').some(mayTogether)).toBe(true) })
  it('shows the text and the picture beside the answer', () => {
    const box = open(), all = queue(box), draw = (id: string) => { const into = document.body.appendChild(document.createElement('div')), root = createRoot(into); act(() => root.render(createElement(ToastProvider, null, createElement(BoxContext, { value: box }, createElement(ModulesContext, { value: modulesFor('en') }, createElement(Yes, { path: [id] })))))); const said = into.textContent!, pictures = into.querySelectorAll('.ws-ask-face .gd-pic').length; act(() => root.unmount()); into.remove(); return { said, pictures } }
    const post = all.find((one) => one.of === 'posts')!, first = box.one('pitch', post.id)!.words.split('\n')[0]!, shown = draw(post.id); expect(shown.said).toContain(first); expect(shown.said).not.toContain('{price}'); expect(shown.said).toContain('Where it goes'); expect(shown.pictures).toBeGreaterThan(0)
    const words = all.find((one) => one.of === 'words')!; expect(draw(words.id).said).toContain(box.one('copy', words.id)!.words)
  })
})
