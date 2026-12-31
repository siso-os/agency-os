import { describe, expect, it, vi } from 'vitest'
import { endOf, filmIn, linkedIn, linksIn, lookAt } from '../workspace/src/links/look.ts'
import { handedOn, openLook } from '../workspace/src/server/look.ts'

const page = (html: string) => ({ blob: new Blob([html]), type: 'text/html; charset=utf-8', at: 'https://quay.example/roast' })
describe('the links in what was said', () => {
  it('leave the end of the sentence behind, and code alone', () => {
    expect(linksIn('See https://quay.example/a, then (https://quay.example/b). And https://en.wikipedia.org/wiki/Quay_(place)!')).toEqual(['https://quay.example/a', 'https://quay.example/b', 'https://en.wikipedia.org/wiki/Quay_(place)'])
    expect(linksIn('`https://quay.example` and http://localhost:3000 and https://quay.example https://quay.example')).toEqual(['https://quay.example'])
    expect(linksIn('https://a.test/1 https://a.test/2 https://a.test/3 https://a.test/4')).toHaveLength(3)
  })
})
describe('what a link says about itself', () => {
  it('is its title without its site, its line, its picture and its largest mark', () => {
    const said = linkedIn('<title>x</title><meta property="og:title" content="How we roast | Quay Coffee"><meta property="og:site_name" content="Quay Coffee"><meta name="description" content="Slowly &amp; dark."><meta property="og:image" content="/p.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><link rel="icon" href="/s.png" sizes="16x16"><link rel="apple-touch-icon" href="/l.png"><body><meta property="og:title" content="No">', 'https://quay.example/roast')
    expect(said).toEqual({ url: 'https://quay.example/roast', site: 'Quay Coffee', title: 'How we roast', line: 'Slowly & dark.', picture: 'https://quay.example/p.jpg', wide: true, icon: 'https://quay.example/l.png' })
  })
  it('leaves whose site it is out of the title, wherever it stood', () => {
    const of = (title: string, at: string, more = '') => { const { title: own, site } = linkedIn(`<title>${title}</title>${more}`, at); return [own, site] }
    expect(of('Pho - Wikipedia', 'https://en.wikipedia.org/wiki/Pho')).toEqual(['Pho', 'Wikipedia']); expect(of('GitHub - quay/roast: Slow - and dark', 'https://github.com/quay/roast', '<meta property="og:site_name" content="GitHub">')).toEqual(['quay/roast: Slow - and dark', 'GitHub'])
    expect(of('Quay Coffee', 'https://quay.example/', '<meta property="og:site_name" content="Quay Coffee">')).toEqual(['Quay Coffee', 'quay.example']); expect(of('Home - Quay News', 'https://www.quay.example/', '<meta property="og:site_name" content="Quay News">')).toEqual(['Quay News', 'quay.example']); expect(of('Black - White', 'https://quay.example/a')).toEqual(['Black - White', 'quay.example'])
  })
  it('is its address when the page says nothing, and never a script', () => {
    expect(linkedIn('<p>Hi</p>', 'https://www.quay.example/our-opening-hours.html')).toMatchObject({ title: 'Our opening hours', site: 'quay.example' }); expect(endOf('https://quay.example/')).toBe('quay.example')
    expect(linkedIn('<meta property="og:image" content="javascript:alert(1)"><title>A</title>', 'https://quay.example/').picture).toBeUndefined()
  })
  it('is a film that plays, even when its page keeps quiet', async () => {
    expect(filmIn('https://www.youtube.com/watch?t=4&v=dQw4w9WgXcQ&list=x')?.plays).toContain('/embed/dQw4w9WgXcQ'); expect(filmIn('https://youtu.be/dQw4w9WgXcQ?si=1')?.picture).toContain('dQw4w9WgXcQ'); expect(filmIn('https://vimeo.com/76979871')?.plays).toContain('76979871')
    expect(filmIn('https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ')).toBeUndefined(); expect(filmIn('https://www.youtube.com/@quay')).toBeUndefined()
    expect(await lookAt('https://youtu.be/dQw4w9WgXcQ', async (at) => ({ blob: new Blob([JSON.stringify({ title: 'How we roast', author_name: 'Quay', provider_name: 'YouTube', thumbnail_url: 'javascript:1' })]), type: 'application/json', at }))).toMatchObject({ title: 'How we roast', line: 'Quay', site: 'YouTube', picture: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg' })
    expect(await lookAt('https://youtu.be/dQw4w9WgXcQ', async () => { throw new Error('gone') })).toMatchObject({ wide: true, plays: expect.stringContaining('youtube-nocookie.com') })
  })
  it('is the picture itself when the link is one, and only its name when it is a file', async () => {
    expect(await lookAt('https://quay.example/boat.png', async (at) => ({ blob: new Blob(['x']), type: 'image/png', at }))).toMatchObject({ title: 'Boat', picture: 'https://quay.example/boat.png', wide: true })
    expect(await lookAt('https://quay.example/price-list.pdf', async (at) => ({ blob: new Blob(['x']), type: 'application/pdf', at }))).toEqual({ url: 'https://quay.example/price-list.pdf', site: 'quay.example', title: 'Price list' })
  })
})
describe('the server', () => {
  it('reads a link once for everybody, and one that did not answer again later', async () => {
    vi.useFakeTimers(); const look = openLook(), reach = vi.fn(async () => page('<title>Roast</title>')), gone = vi.fn(async () => { throw new Error('gone') })
    await Promise.all([look('https://quay.example/roast', reach), look('https://quay.example/roast', reach)]); expect(reach).toHaveBeenCalledTimes(1)
    await expect(look('https://quay.example/x', gone)).rejects.toThrow(); await expect(look('https://quay.example/x', gone)).rejects.toThrow(); expect(gone).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(601_000); await expect(look('https://quay.example/x', gone)).rejects.toThrow(); expect(gone).toHaveBeenCalledTimes(2); vi.useRealTimers()
  })
  it('hands on its own addresses for the pictures', () => { expect(handedOn({ url: 'https://quay.example/a?b=1', site: 's', title: 't', picture: 'https://cdn.example/p.jpg' })).toEqual({ url: 'https://quay.example/a?b=1', site: 's', title: 't', picture: '/look/picture?at=https%3A%2F%2Fquay.example%2Fa%3Fb%3D1' }) })
})
