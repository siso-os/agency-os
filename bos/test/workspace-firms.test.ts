// The real logo of a firm: found by its address or its name, never given to somebody who only sounds like one.
import { describe, expect, it } from 'vitest'
import { LOGOS } from '../workspace/src/base/firm-logos.ts'
import { firmOf } from '../workspace/src/base/firm.tsx'

const has = (id: string) => id in LOGOS, of = (name: string, url?: string) => firmOf(name, has, url)

describe('whose logo it is', () => {
  it('goes by the address first', () => {
    expect(of('Our letters', 'https://mail.google.com/mail/u/0')).toBe('gmail')
    expect(of('Pictures', 'www.canva.com/folder/1')).toBe('canva')
    expect(of('Adverts', 'https://ads.google.com')).toBe('googleads')
  })
  it('else by the name at the front, also in the words of the house', () => {
    expect(of('Google Ads, Lotus')).toBe('googleads'); expect(of('ChatGPT Team')).toBe('openai'); expect(of('WhatsApp')).toBe('whatsapp')
  })
  it('is nobody’s where a firm is only an everyday word', () => {
    for (const name of ['Apple Orchard', 'Line dancing', 'Meta Homes', 'Stripe & Sons', 'Lotus Cafe', '']) expect(of(name), name).toBeUndefined()
    expect(of('Supplier', 'https://lotus.example/apple')).toBeUndefined()
  })
})

describe('each of them', () => {
  it('is a drawing that runs nothing and fetches nothing', () => {
    for (const [id, svg] of Object.entries(LOGOS)) { expect(svg, id).toMatch(/^<svg[\s>]/); expect(svg.replace(/xmlns(:\w+)?=(["'])[^"']*\2/g, ''), id).not.toMatch(/<script|on\w+=|https?:|javascript:|<foreignObject/i)
      // Four numbers with points between them look like the address of a machine, and what looks like one is kept out of the public copy.
      expect(svg, id).not.toMatch(/\d{1,3}(\.\d{1,3}){3}/) }
  })
})
