// origin: siso build. What somebody outside sees on a way in for files, and what comes of what they hand in. They read the names of what they
// sent just now and how much came before, never more: an address can end up with somebody else.
import { dayIn, wallOf } from '../calendar/times.ts'
import { safe } from '../docs/html.ts'
import { newId, type Hatch, type HatchFile } from '../base/model.ts'
import { ICON } from '../outside/art.ts'
import { nameOf, page, top, tr, trap, type Ctx } from '../outside/draw.ts'
import { sayIn } from '../outside/say.ts'
import { MOST_IN } from './hatch.ts'

/** The whole page: drop, and it goes. Without the script there is a button. */
export function hatchPage(on: Ctx, one: Hatch, { sent, wrong }: { sent?: string[]; wrong?: string } = {}): string {
  const t = tr(on), house = on.box.one('house', 'house')!, to = `${one.key}/send`, came = one.came?.length ?? 0, full = came >= MOST_IN, last = sayIn(house.lang, 'UTC', wallOf(one.until), { weekday: 'long', day: 'numeric', month: 'long' })
  const said = sent?.length ? `<p class="ws-o-sent" data-done tabindex="-1" role="status">${ICON.yes}<span>${t(sent.length === 1 ? 'It came in' : `${sent.length} files came in`, sent.length === 1 ? 'Đã nhận tệp' : `Đã nhận ${sent.length} tệp`)}<small>${sent.map(safe).join(', ')}</small></span></p>` : ''
  const form = full ? `<p class="ws-o-help">${t('This link has taken all it can. Ask for a new one.', 'Liên kết này đã nhận đủ số tệp. Hãy xin liên kết mới.')}</p>`
    : `<form class="ws-o-form" method="post" enctype="multipart/form-data" action="${safe(on.href(to))}" data-to="${safe(to)}">${trap}<label class="ws-o-drop">${ICON.clip}<span>${sent ? t('Send more', 'Gửi thêm') : t('Choose files', 'Chọn tệp')}</span><input type="file" name="files" multiple data-at-once></label>${wrong ? `<p class="ws-o-lost" role="alert">${safe(wrong)}</p>` : ''}<noscript><button class="ws-o-btn" type="submit">${t('Send', 'Gửi')}</button></noscript></form>`
  return page(on, `${top(on)}<main class="ws-o-hand"><h1>${safe(t(`Send files to ${nameOf(on)}`, `Gửi tệp cho ${nameOf(on)}`))}</h1>${one.words ? `<p class="ws-o-asked">${safe(one.words)}</p>` : ''}${said}${form}<p class="ws-o-until">${safe(t(`For ${one.who}, until ${last}. Pictures, PDFs and office files, up to 10 MB each, three at a time.`, `Dành cho ${one.who}, đến hết ${last}. Ảnh, PDF và tệp văn phòng, mỗi tệp tối đa 10 MB, mỗi lần ba tệp.`))}${came && !sent ? ` ${safe(t(came === 1 ? 'One file came in so far.' : `${came} files came in so far.`, `Đã nhận ${came} tệp.`))}` : ''}</p></main>`)
}
/** Written down as come, and whoever made the link hears of it, once for all that nobody has looked at yet. */
export function handIn(on: Ctx, one: Hatch, files: Omit<HatchFile, 'at'>[]): Hatch {
  const now = [...(one.came ?? []), ...files.slice(0, MOST_IN - (one.came?.length ?? 0)).map((file) => ({ ...file, at: on.now }))]
  on.box.patch('hatch', one.id, { came: now })
  const maker = on.box.one('person', one.by), to = maker && !maker.left ? maker.id : on.box.all('person').find((each) => each.access === 'owner' && !each.left)?.id
  const heard = on.box.all('notice').find((each) => each.to === to && !each.read && each.on?.of === 'hatch' && each.on.id === one.id), n = now.filter((file) => !file.said).length
  const words = tr(on)(n === 1 ? `${one.who} sent a file. Have a look before anybody opens it.` : `${one.who} sent ${n} files. Have a look before anybody opens them.`, `${one.who} đã gửi ${n} tệp. Hãy xem trước khi mọi người mở.`)
  if (heard) on.box.patch('notice', heard.id, { words, at: on.now }); else if (to) on.box.put('notice', { id: newId(), to, by: '', at: on.now, words, on: { of: 'hatch', id: one.id } })
  return { ...one, came: now }
}
export const todayOf = (on: Pick<Ctx, 'box' | 'now'>) => dayIn(on.now, on.box.one('house', 'house')!.zone)
