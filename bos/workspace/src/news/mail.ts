// origin: siso build. One letter as a mail: plain HTML that every mail program draws, and the same in words for those that draw nothing. A line that is only a link is a
// button. Every address in it goes over our own, so that we see how many pressed it; who it was is never written down.
import type { House, Lang } from '../base/model.ts'
import { address as pressable, safe } from '../docs/html.ts'
import type { Block } from '../docs/door.ts'
import { inkOf } from '../print/papers.ts'
import { NEWS_SAYS } from './site-words.ts'

type Bit = { type?: string; text?: string; href?: string; content?: Bit[]; styles?: Record<string, unknown> }
export interface Made { /** The line on the envelope. */ head: string; html: string; words: string }
/** Where the reader's own things stand until the mail leaves: their way out, and the sign that counts a press once. */
export const OUT = '%%out%%', SIGN = '%%sign%%'
const INK = '#1b1d21', SOFT = '#5d636d', LINE = '#e3e5e9', FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"

const buttonOf = (to: string, words: string, colour: string) => `<p style="margin:8px 0 24px"><a href="${safe(to)}" style="display:inline-block;padding:13px 24px;border-radius:12px;background:${colour};color:#fff;font-size:16px;font-weight:600;line-height:1.3;text-decoration:none">${safe(words)}</a></p>`
/** One narrow column on white, as every mail program draws it. */
const worn = (lang: Lang, title: string, from: string, body: string, foot = '') => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${safe(title)}</title></head><body style="margin:0;padding:0;background:#fff;font-family:${safe(FONT)}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 20px 40px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:536px;text-align:left"><tr><td>`
  + `<p style="margin:0 0 32px;font-size:16px;font-weight:600;color:${INK}">${safe(from)}</p><h1 style="margin:0 0 18px;font-size:28px;line-height:1.2;letter-spacing:-.01em;color:${INK}">${safe(title)}</h1>${body}${foot}</td></tr></table></td></tr></table></body></html>`

export interface Letter { house: House; lang: Lang; title: string; blocks: readonly Block[]; /** The address of the house, without a slash at the end. */ at: string; id: string; slug: string
  /** Where its links are gathered, for every language of one letter alike. Left out: they lead straight to where they say, and nothing is counted. */ links?: string[] }
export function mailOf({ house, lang, title, blocks, at, id, slug, links }: Letter): Made {
  const t = NEWS_SAYS[lang], colour = inkOf(house)
  const over = (to: string) => { if (!links || !/^https?:/i.test(to)) return to; let n = links.indexOf(to); if (n < 0) n = links.push(to) - 1; return `${at}/n/go/${id}/${n}?k=${SIGN}` }
  const bits = (content: unknown): Bit[] => (Array.isArray(content) ? (content as Bit[]) : [])
  const plain = (content: unknown): string => bits(content).map((bit) => (bit.type === 'link' ? plain(bit.content) : bit.text ?? '')).join('')
  const line = (content: unknown): string => bits(content).map((bit) => {
    if (bit.type === 'link') { const to = pressable(bit.href), inside = line(bit.content); return to ? `<a href="${safe(over(to))}" style="color:${colour};text-decoration:underline">${inside}</a>` : inside }
    if (bit.type !== 'text') return ''
    const { bold, italic, underline, strike } = bit.styles ?? {}, words = safe(bit.text).replace(/\n/g, '<br>')
    return [bold && 'strong', italic && 'em', underline && 'u', strike && 's'].reduce<string>((out, tag) => (tag ? `<${tag}>${out}</${tag}>` : out), words)
  }).join('')
  const said = (content: unknown): string => bits(content).map((bit) => { if (bit.type === 'link') { const to = pressable(bit.href), words = plain(bit.content); return to ? (words === to ? over(to) : `${words} (${over(to)})`) : words } return bit.text ?? '' }).join('')
  /** A paragraph that is one link and nothing else. */
  const button = (block: Block): { to: string; words: string } | undefined => { const all = bits(block.content).filter((bit) => bit.type === 'link' || bit.text?.trim()), [one] = all, to = all.length === 1 && one?.type === 'link' ? pressable(one.href) : undefined, words = to ? plain(one!.content).trim() : ''; return to && words && words !== to && /^https?:/i.test(to) ? { to, words } : undefined }
  const picture = (block: Block): string | undefined => { const url = String(block.props?.url ?? ''); return url.startsWith('kept:') ? `${at}/n/f/${slug}/${encodeURIComponent(url.slice(5))}` : /^https:/i.test(url) ? url : undefined }
  const html: string[] = [], words: string[] = []
  const P = `margin:0 0 16px;font-size:16px;line-height:1.6;color:${INK}`
  function put(all: readonly Block[], deep = 0) {
    for (let n = 0; n < all.length; n += 1) {
      const block = all[n]!, { type } = block
      if (/ListItem$/.test(type)) {
        const same: Block[] = []; while (all[n]?.type === type) { same.push(all[n]!); n += 1 } n -= 1
        const tag = type.startsWith('numbered') ? 'ol' : 'ul'
        html.push(`<${tag} style="margin:0 0 16px;padding:0 0 0 22px;font-size:16px;line-height:1.6;color:${INK}">`)
        same.forEach((one, k) => { html.push(`<li style="margin:0 0 6px">${line(one.content)}`); words.push(`${'  '.repeat(deep)}${tag === 'ol' ? `${k + 1}.` : '-'} ${said(one.content)}`); if (one.children?.length) put(one.children, deep + 1); html.push('</li>') })
        html.push(`</${tag}>`); if (!deep) words.push(''); continue
      }
      if (type === 'heading') { const size = { 1: 24, 2: 20 }[Number(block.props?.level)] ?? 17; html.push(`<h2 style="margin:28px 0 10px;font-size:${size}px;line-height:1.3;color:${INK}">${line(block.content)}</h2>`); words.push('', said(block.content), '') }
      else if (type === 'image') { const from = picture(block), says = String(block.props?.caption ?? block.props?.name ?? ''); if (from) html.push(`<img src="${safe(from)}" alt="${safe(says)}" width="536" style="display:block;width:100%;max-width:536px;height:auto;margin:8px 0 20px;border:0;border-radius:12px">`) }
      else if (type === 'divider') html.push(`<hr style="margin:24px 0;border:0;border-top:1px solid ${LINE}">`)
      else if (type === 'quote') { html.push(`<p style="${P};padding:0 0 0 16px;border-left:3px solid ${LINE};color:${SOFT}">${line(block.content)}</p>`); words.push(`> ${said(block.content)}`, '') }
      else {
        const press = button(block)
        if (press) { html.push(buttonOf(over(press.to), press.words, colour)); words.push(`${press.words}: ${over(press.to)}`, '') }
        else if (said(block.content).trim()) { html.push(`<p style="${P}">${line(block.content)}</p>`); words.push(said(block.content), '') }
      }
      if (block.children?.length) put(block.children, deep)
    }
  }
  put(blocks)
  const web = `${at}/n/${lang === house.lang ? '' : `${lang}/`}${slug}`, small = `margin:0 0 6px;font-size:13px;line-height:1.6;color:${SOFT}`
  return {
    head: title,
    words: `${title}\n\n${words.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n\n--\n${house.name}\n${t.onWeb}: ${web}\n${t.outWords}: ${OUT}`,
    html: worn(lang, title, house.name, html.join(''), `<div style="margin-top:36px;padding-top:18px;border-top:1px solid ${LINE}"><p style="${small}">${safe(t.why)}</p><p style="${small}"><a href="${safe(web)}" style="color:${SOFT}">${safe(t.onWeb)}</a> &nbsp;·&nbsp; <a href="${OUT}" style="color:${SOFT}">${safe(t.outWords)}</a></p></div>`),
  }
}
/** The first mail: was it them who left this address? Nothing else comes before its button is pressed. */
export function yesMail(house: House, lang: Lang, to: string): { head: string; words: string; html: string } {
  const t = NEWS_SAYS[lang], said = t.yesWords.replace('{house}', house.name), P = `margin:0 0 16px;font-size:16px;line-height:1.6;color:${INK}`
  return { head: t.yesHead, words: `${said}\n${to}\n\n${t.yesNot}\n\n${house.name}`, html: worn(lang, t.yesHead, house.name, `<p style="${P}">${safe(said)}</p>${buttonOf(to, t.yes, inkOf(house))}<p style="${P}">${safe(t.yesNot)}</p>`) }
}
/** The same for one reader. */
export const forReader = (made: Pick<Made, 'html' | 'words'>, own: { out: string; sign: string }) => { const put = (words: string) => words.replaceAll(OUT, own.out).replaceAll(SIGN, own.sign); return { html: put(made.html), words: put(made.words) } }
