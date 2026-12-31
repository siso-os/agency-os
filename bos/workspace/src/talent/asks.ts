// origin: siso build. What of talent waits for somebody: holds that run out, a statement that is asked about, papers that end, a client who chose.
import type { Box } from '../base/box.ts'
import type { Lang, Talent } from '../base/model.ts'
import type { Ask } from '../modules.tsx'
import { to } from '../base/words.ts'
import { DAY, wallOf } from '../base/clock.ts'
import { isOwner } from '../base/line.ts'
import { bothSides, due, makeSure, money, stepOn, todayIn } from './acts.ts'
import { rankOf, warns } from './dates.ts'
import { bpsOf, isMade, isOf, monthOf, sumsOf } from './shares.ts'
import { waitsForHouse } from './who.ts'
import { dayWords, monthWords, sum } from './say.ts'

const SOON = 14
export function talentAsks(box: Box, lang: Lang, now = Date.now()): Ask[] {
  const me = box.one('person', box.me); if (!me || me.access === 'guest' || me.talent) return []
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en), today = todayIn(box, now), all = box.all('booking'), mine = (one: Talent | undefined, by?: string) => (one?.keeper ? one.keeper === me.id : isOwner(me)) || by === me.id, out: Ask[] = [], day = (one: string) => dayWords(one, lang)
  for (const one of all) {
    const who = box.one('talent', one.talent); if (!who || !mine(who, one.by)) continue
    if (warns(one, now) && one.until >= today) { const first = rankOf(one, all, now) === 1; out.push({ id: `hold-${one.id}`, at: one.at, by: one.by, title: t(`The hold on ${who.stage} runs out`, `Lịch giữ ${who.stage} sắp hết hạn`), line: [one.client || one.title, day(one.from)].filter(Boolean).join(' · '), href: to('talent', 'dates', one.id), ...(first && !me.agent ? { yes: { label: t('Make it sure', 'Chốt lịch'), run: () => { makeSure(box, box.one('booking', one.id)!) } } } : {}) }) }
    else if (one.state === 'sure' && one.until < today && money(box, who) && one.fee > 0 && bpsOf(one, who) !== undefined && !isMade(one, (id) => box.one('bill', id))) out.push({ id: `sides-${one.id}`, at: wallOf(one.until), by: one.by, title: t(`${who.stage} did it: write the bill`, `${who.stage} đã làm xong: lập hoá đơn`), line: `${one.client || one.title} · ${sum(one.fee, one.currency)}`, href: to('talent', 'dates', one.id), ...(me.agent ? {} : { yes: { label: t('Both sides', 'Cả hai bên'), run: () => { bothSides(box, box.one('booking', one.id)!) } } }) })
  }
  for (const one of box.all('talent')) { if (one.state === 'left' || !mine(one)) continue; const paper = one.papers.find((each) => each.until && wallOf(each.until) - wallOf(today) <= SOON * DAY); if (paper) out.push({ id: `paper-${one.id}`, at: wallOf(paper.until!) - SOON * DAY, by: one.by, title: t(`${one.stage}: ${paper.title} ${paper.until! < today ? 'ran out' : 'runs out'}`, `${one.stage}: ${paper.title} ${paper.until! < today ? 'đã hết hạn' : 'sắp hết hạn'}`), line: day(paper.until!), href: to('talent', one.id, 'papers') }) }
  for (const one of box.all('tstatement')) if (waitsForHouse(one)) { const who = box.one('talent', one.talent); if (!who || !mine(who)) continue; const last = one.steps.at(-1)!, paid = isOf(one) === 'claimed'; out.push({ id: `statement-${one.id}`, at: last.at, by: last.by, title: paid ? t(`${who.stage} says it is paid`, `${who.stage} báo đã trả tiền`) : t(`${who.stage} asks about a statement`, `${who.stage} hỏi về bảng kê`), line: last.words ?? `${monthWords(one.month, lang)} · ${sum(Math.abs(sumsOf(one.lines).net), one.currency)}`, href: to('talent', 'statements', one.id), ...(paid && !me.agent ? { yes: { label: t('It came in', 'Đã nhận tiền'), run: () => { stepOn(box, box.one('tstatement', one.id)!, 'settled') } } } : {}) }) }
  const last = monthOf(new Date(wallOf(`${monthOf(today)}-01`) - DAY).toISOString()), open = due(box, last, now).filter((one) => mine(one.talent))
  if (open.length) out.push({ id: `month-${last}`, at: wallOf(`${monthOf(today)}-01`), by: me.id, title: t(`Send the statements of ${monthWords(last, lang)}`, `Gửi bảng kê ${monthWords(last, lang)}`), line: open.slice(0, 3).map((one) => one.talent.stage).join(', '), href: to('talent', 'statements') })
  for (const one of box.all('shortlist')) if (one.by === me.id && one.answered && !one.off && one.until >= today && one.liked?.length && !all.some((each) => each.at > one.answered! && each.title === one.title && one.liked!.includes(each.talent))) out.push({ id: `list-${one.id}`, at: one.answered, by: one.by, title: t(`${one.client || one.title} chose ${one.liked.length}`, `${one.client || one.title} đã chọn ${one.liked.length} người`), line: one.liked.map((id) => box.one('talent', id)?.stage).filter(Boolean).join(', '), href: to('talent', 'lists', one.id) })
  return out
}
