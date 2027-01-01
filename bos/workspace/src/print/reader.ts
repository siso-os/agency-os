// origin: siso build. A paper as the other side reads it: the same words and figures as on the printed page, set for the screen they hold.
// Where it asks for a name they type it, draw it with a finger if they like, and press once. Drawn as HTML for a page outside; everything
// somebody wrote goes through `safe`.
import type { Letter } from '../base/model.ts'
import { address, safe } from '../docs/html.ts'
import { ICON } from '../outside/art.ts'
import { field, page, time, top, tr, trap, type Ctx } from '../outside/draw.ts'
import { isOver } from '../doors/keys.ts'
import { HM } from '../outside/say.ts'
import { dayKey } from '../fields/values.ts'
import { cardWords, dueOn } from '../order-rules/api.ts'
import { minor } from '../money/sums.ts'
import { paperDay } from './papers.ts'
import { shapeOf, squareFor } from './codes.ts'
import type { Bit, Block, Sheet } from './sheet.ts'

const bits = (all: Bit[]) => all.map((one) => { let html = safe(one.text).replace(/\n/g, '<br>'); for (const [on, tag] of [['code', 'code'], ['bold', 'strong'], ['slant', 'em'], ['strike', 's']] as const) if (one[on]) html = `<${tag}>${html}</${tag}>`; const to = address(one.href); return to ? `<a href="${safe(to)}" target="_blank" rel="noopener noreferrer">${html}</a>` : html }).join('')
/** What they signed with: the line of their finger, or their name as they typed it. */
export const handHtml = ({ name, drawn }: { name: string; drawn?: string }) => (drawn ? `<svg class="ws-o-hand" viewBox="0 0 300 100" role="img" aria-label="${safe(name)}"><path d="${safe(drawn)}"/></svg>` : `<p class="ws-o-hand">${safe(name)}</p>`)
function part(on: Ctx, one: Block): string {
  switch (one.is) {
    case 'big': return ''
    case 'facts': return `<dl class="ws-o-told">${one.list.map((fact) => `<div><dt>${safe(fact.name)}</dt><dd>${fact.lines.map(safe).join('<br>')}</dd></div>`).join('')}</dl>`
    case 'rows': return `<table class="ws-o-lines"><thead><tr>${one.cols.map((col) => `<th scope="col"${col.end ? ' data-end' : ''}>${safe(col.name)}</th>`).join('')}</tr></thead><tbody>${one.rows.map((row) => `<tr>${row.map((cell, n) => `<td data-name="${safe(one.cols[n]?.name)}"${one.cols[n]?.end ? ' data-end' : ''}${n === 0 ? ' data-first' : ''}${cell.text ? '' : ' data-none'}>${safe(cell.text).replace(/\n/g, '<br>')}${cell.small ? `<small>${safe(cell.small)}</small>` : ''}</td>`).join('')}</tr>`).join('')}</tbody></table>${one.sums?.length ? `<dl class="ws-o-sums">${one.sums.map((sum) => `<div${sum.strong ? ' data-all' : ''}><dt>${safe(sum.name)}</dt><dd>${safe(sum.value)}</dd></div>`).join('')}</dl>` : ''}`
    case 'words': { const deep = one.deep ? ` style="margin-inline-start:${one.deep * 22}px"` : ''; return typeof one.as === 'number' ? `<h${one.as + 1} class="ws-o-head">${bits(one.bits)}</h${one.as + 1}>` : one.as === 'quote' ? `<blockquote${deep}>${bits(one.bits)}</blockquote>` : one.as === 'code' ? `<pre>${bits(one.bits)}</pre>` : one.mark ? `<p class="ws-o-point"${deep}><i${one.mark === '[x]' ? ' data-done' : one.mark === '[ ]' ? ' data-box' : ''}>${one.mark.startsWith('[') ? '' : safe(one.mark)}</i><span>${bits(one.bits)}</span></p>` : `<p${one.as === 'small' ? ' class="ws-o-quiet"' : ''}${deep}>${bits(one.bits)}</p>` }
    case 'picture': { const url = on.pic(one.url); return url ? `<img src="${safe(url)}" alt="">` : '' }
    case 'rule': return '<hr>'
    case 'hand': return handHtml(one)
    case 'sign': return ''
    case 'qr': {
      const grid = squareFor(one.payload)
      if (!grid) return ''
      const side = grid.length
      return `<div class="ws-o-qr">${one.title ? `<p><strong>${safe(one.title)}</strong></p>` : ''}<svg viewBox="-4 -4 ${side + 8} ${side + 8}" width="160" height="160" role="img" aria-label="${safe(one.title ?? 'QR')}"><rect x="-4" y="-4" width="${side + 8}" height="${side + 8}" fill="#fff"/><path d="${shapeOf(grid)}" fill="#000"/></svg>${one.lines?.length ? `<p class="ws-o-quiet">${one.lines.map(safe).join('<br>')}</p>` : ''}</div>`
    }
  }
}
/** Every picture that stands on it, and no other, can be fetched through its address. */
export const picturesOn = (sheet: Sheet): string[] => sheet.blocks.flatMap((one) => (one.is === 'picture' ? [one.url] : []))

export interface Had { name?: string; drawn?: string; wrong?: 'name' | 'agree' }
export function reader(on: Ctx, letter: Letter, had: Had = {}): string {
  const { sheet, signed } = letter, vi = sheet.lang === 'vi', t = (en: string, other: string) => (vi ? other : en), big = sheet.blocks.find((one) => one.is === 'big'), over = isOver(letter, dayKey(on.now)), asks = !!letter.sign && !signed && !over, when = (at: number) => `${paperDay(dayKey(at), sheet.lang)}, ${time(on, at, HM)}`
  const file = `<a class="ws-o-btn" data-soft data-save="pdf" href="${safe(on.href(`${on.key}/pdf`))}" download>${ICON.save}${t('Save as PDF', 'Lưu thành PDF')}</a>`
  const bill = letter.on.of === 'bill' ? on.box.one('bill', letter.on.id) : undefined
  const due = on.cardOn && bill && bill.way === 'in' && bill.state === 'sent' ? dueOn(on.box, bill, dayKey(on.now)) : undefined, card = due?.now ? cardWords(due, (cents) => safe(minor(cents, bill!.currency, true))) : undefined
  const payCard = card ? `<form method="post" action="${safe(on.href(`${on.key}/pay`))}"><button class="ws-o-btn" type="submit">${t(...card.ask)}</button>${card.rest ? `<button class="ws-o-btn" data-soft type="submit" name="all" value="1">${t(...card.rest)}</button>` : ''}</form>` : ''
  const paidNote = bill?.state === 'paid' ? `<section class="ws-o-signed" data-done><span class="ws-o-tick">${ICON.yes}</span><div><b>${t('Paid', 'Đã trả')}</b></div></section>` : ''
  const done = signed ? `<section class="ws-o-signed" data-done tabindex="-1"><span class="ws-o-tick">${ICON.yes}</span><div><b>${t(`Signed by ${safe(signed.name)}`, `${safe(signed.name)} đã ký`)}</b><small>${safe(when(signed.at))}</small></div>${handHtml(signed)}</section>` : paidNote
  const form = asks ? `<section class="ws-o-sign" id="ws-o-sign"><h2>${t('Your signature', 'Chữ ký của bạn')}</h2><form class="ws-o-form" method="post" action="${safe(on.href(`${on.key}/sign`))}" data-to="${safe(`${on.key}/sign`)}">${trap}${field('name', t('Your full name', 'Họ và tên của bạn'), { need: true, auto: 'name', most: 120, value: had.name ?? '', ...(had.wrong === 'name' ? { wrong: t('Your full name, please.', 'Xin ghi rõ họ tên.') } : {}) })}
    <div class="ws-o-pad" data-pad hidden><span>${t('Draw it too, if you like', 'Ký tay thêm nếu muốn')}</span><svg viewBox="0 0 300 100" role="img" aria-label="${t('Draw your signature here', 'Ký vào đây')}"><path class="ws-o-pad-line" d="M20 78H280"/><path class="ws-o-pad-ink" d=""/></svg><button type="button" class="ws-o-pad-clear" data-wipe hidden>${t('Clear', 'Xoá')}</button><input type="hidden" name="drawn" value=""></div>
    <label class="ws-o-agree"${had.wrong === 'agree' ? ' data-wrong' : ''}><input type="checkbox" name="agree" value="yes" required><span>${t(`I have read ${safe(sheet.title)} and agree to it.`, `Tôi đã đọc và đồng ý với ${safe(sheet.title)}.`)}</span></label>
    <button class="ws-o-btn" type="submit">${t('Sign', 'Ký')}</button><p class="ws-o-quiet">${t('Your name, the time and the address of your device are kept with it. Nobody can change it afterwards.', 'Tên, thời điểm và địa chỉ thiết bị của bạn được lưu cùng. Sau đó không ai sửa được nữa.')}</p></form></section>` : ''
  const head = big?.is === 'big' ? `<p class="ws-o-kind">${safe(sheet.title)}</p><h1>${safe(big.value)}</h1>${big.by ? `<p class="ws-o-by">${safe(big.by)}</p>` : ''}` : `<h1>${safe(sheet.title)}</h1>`
  return page(on, `${top(on)}<main class="ws-o-letter" data-seen="${safe(`${on.key}/seen`)}">${done}<header>${head}<div class="ws-o-acts-row">${payCard}${asks ? `<a class="ws-o-btn" href="#ws-o-sign">${t('Sign', 'Ký')}</a>` : ''}${file}</div>${over ? `<p class="ws-o-over" role="status">${t('Its last day is over, so it cannot be signed any more. Ask for a new one.', 'Đã quá hạn nên không ký được nữa. Hãy yêu cầu bản mới.')}</p>` : ''}</header>${sheet.blocks.map((one) => part(on, one)).join('')}${form}<footer>${sheet.head ? `<b>${safe(sheet.head.name)}</b>${sheet.head.lines.map((line) => `<span>${safe(line)}</span>`).join('')}` : ''}${sheet.foot ? `<span class="ws-o-foot">${safe(sheet.foot)}</span>` : ''}</footer></main>`, { plan: 'paper' })
}
export const shut = (on: Ctx) => tr(on)('This cannot be signed any more.', 'Nội dung này không ký được nữa.')
