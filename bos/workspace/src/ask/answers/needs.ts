// origin: siso build. "What needs my yes?", "What should I do first?", "Which can wait?": the one list the bell, the menu and Home count (`needs.ts`).
import { count, to } from '../../base/words.ts'
import { asksStand, bringAsks } from '../../asks-late.ts'
import { isWhole, needsOf, type Need } from '../../needs.ts'
import { longSays } from '../days.ts'
import { allOn, pick, type Answers, type Asked, type RowsPart } from '../answer.ts'

const WAIT = /\b(can|could) (it )?wait\b|\bcan( be)? (left|leave)\b|\b(de sau|cho duoc)\b/, YES = /\b(yes|approv(e|al)|sign off|permission|say so|ok|duyet|dong y|xac nhan)\b/, NEWS = /\b(changed|miss(ed)?|while i was|catch me up|new|news|away|co gi moi|thay doi|bo lo)\b/
/** "What should I do if a lamp arrives broken?" asks how something is done here, and is for the handbook; only "What should I do first?" is this list. */
const CASE = /\bwhat (should|do|can|must) i (do|say) (if|when|about|with|after|once)\b|\blam gi (khi|neu|voi|ve|luc)\b|^(khi|neu)\b/
/** What waits is worked out with a little of every module, and those come a moment after the page. Waited for, but not for ever: what is missing is said. */
async function ready(): Promise<void> {
  await bringAsks().catch(() => undefined)
  for (const until = Date.now() + 4_000; asksStand().is === 'coming' && Date.now() < until;) await new Promise((run) => setTimeout(run, 40))
}
/** "Pay Greengate Garden $3,022.04": the name is one line and the sum begins the next, so a narrow panel can shorten a name and never a sum. */
export const nameAndSum = (title: string): [name: string, sum?: string] => { const found = /^(.+?)\s+([-−]?(?:[A-Z]{0,3}[$€£¥]\s?\d[\d.,]*|\d[\d.,]*\s?(?:[$€£¥₫đ]|[A-Z]{3})))$/u.exec(title); return found ? [found[1]!, found[2]!] : [title] }
export const needs: Answers = {
  id: 'needs', ready, place: 'home', kinds: ['deed', 'notice', 'gate'], whole: null, at: ['home', 'day', 'yes', 'agents'],
  is: (plain, vi) => !CASE.test(plain) && (/\bneeds? (me|my|from me)\b|\bwaiting (for|on) me\b|\bwhat should i (do|start|look)\b|\bwhat('s| is)? (first|next|urgent|most (urgent|important))\b|\bwhere (do|should) i start\b|\b(did i|have i|i) miss(ed)?\b|\bwhile i was (away|off|out|gone)\b|\bcatch me up\b|\bwhat('s| is| has|s)? (new|changed)\b|\bmy (approval|yes)\b|\b(which|what)\b.*\bcan (it )?wait\b|\bto approve\b|\bmy (tasks|jobs|to-?do( list)?|list)\b|\bon my (list|plate|desk)\b/.test(plain) || (vi && /\b(cho (toi|minh)|can (toi|minh)|(toi|minh) (nen|can|phai) lam gi|(lam|xem|lo) (viec )?gi (truoc|dau tien)|viec gi (truoc|gap|can lam)|viec (nao )?(gap|can lam)|(co|con) gi (can|phai) (lam|xem|xu ly)|bat dau tu dau|(toi|minh) co (viec|gi) |viec cua (toi|minh)|co gi moi|bo lo gi|cho duyet|can duyet|de sau)\b/.test(plain))),
  offer: ({ box, modules, lang, now }) => { const n = needsOf(box, modules, now).yours.length; return n ? { words: pick(lang, 'What should I do first?', 'Tôi nên làm gì trước?'), line: pick(lang, `${count(n, 'thing needs|things need', lang)} you`, `${n} việc cần bạn`) } : undefined },
  answer: (asked: Asked) => {
    const { box, lang, modules, plain, now, me } = asked, w = <T,>(en: T, vi: T) => pick(lang, en, vi), list = needsOf(box, modules, now), whole = isWhole(list), from = [{ id: 'home', title: w('Home', 'Trang chủ'), href: to('home') }]
    const wait = WAIT.test(plain), yes = !wait && YES.test(plain) && !/\b(first|next|urgent)\b/.test(plain), all = wait ? list.yours.filter((one) => one.rank === 'rest') : yes ? list.yours.filter((one) => one.yes && !one.task) : list.yours, fresh = NEWS.test(plain) ? box.all('notice').filter((one) => one.to === me.id && !one.read).length : 0
    const none = whole ? '' : w('I could not read everything just now, so I cannot say that nothing waits.', 'Hiện tôi chưa đọc được hết nên không dám nói là không còn gì.')
    const partly = whole ? '' : w('Not everything could be read just now, so there may be more.', 'Hiện chưa đọc được hết, có thể còn việc khác.')
    const late = all.filter((one) => one.until !== undefined && one.until < now).length, ask = list.yours.filter((one) => one.yes && !one.task).length
    const news = NEWS.test(plain) ? (fresh ? w(`${count(fresh, 'piece of news|pieces of news', lang)} you have not read.`, `${fresh} tin bạn chưa đọc.`) : w('No news you have not read.', 'Không có tin nào chưa đọc.')) : ''
    if (!all.length) return { say: [none || (wait ? w(list.yours.length ? 'Nothing on your list can wait: somebody or some money hangs on each of them.' : 'Nothing needs you right now, so there is nothing to put off.', list.yours.length ? 'Không việc nào để sau được: việc nào cũng có người hoặc tiền đang chờ.' : 'Hiện không có gì cần bạn.') : yes ? w('Nothing waits for your yes.', 'Không có gì chờ bạn đồng ý.') : w('Nothing needs you right now.', 'Hiện không có gì cần bạn.')), news].filter(Boolean).join(' '), from }
    const first = all[0]!, row = (one: Need): RowsPart['rows'][number] => { const [name, money] = nameAndSum(one.title), line = [money, one.line].filter(Boolean).join(' · '); return { id: one.id, title: name, ...(line ? { line } : {}), value: one.until !== undefined && one.until < now ? w(`${longSays(now - one.until, lang)} late`, `trễ ${longSays(now - one.until, lang)}`) : longSays(now - one.at, lang), ...(one.until !== undefined && one.until < now ? { tone: 'late' as const } : {}), ...(one.by && box.one('person', one.by) ? { face: { name: box.one('person', one.by)!.name, is: 'person' as const, ...(box.one('person', one.by)!.photo ? { photo: box.one('person', one.by)!.photo } : {}) } } : {}), ...(one.yes && !one.yes.opens ? { need: one.id } : {}), href: one.href } }
    const says = wait ? w(`**${all.length} of your ${list.yours.length}** can wait: no day for them has passed.`, `**${all.length} trong ${list.yours.length} việc** có thể để sau: chưa việc nào quá hạn.`) : yes ? w(`**${count(all.length, 'thing waits|things wait', lang)}** for your yes. The most pressing: ${first.title}.`, `**${all.length} việc** chờ bạn đồng ý. Gấp nhất: ${first.title}.`) : w(`**${first.title}** comes first. ${count(all.length, 'thing needs|things need', lang)} you${ask ? `, ${ask} of them only a yes` : ''}${late ? `, and ${late} ${late === 1 ? 'is' : 'are'} late` : ''}.`, `Trước hết: **${first.title}**. Có ${all.length} việc cần bạn${ask ? `, ${ask} việc chỉ cần đồng ý` : ''}${late ? `, ${late} việc đã trễ` : ''}.`)
    // What comes first is laid open, to be answered here; the rest stand under it.
    const opens = !wait && first.yes && !first.yes.opens ? first : undefined, rest = opens ? all.slice(1) : all
    return { say: [says, news, partly].filter(Boolean).join(' '), parts: [...(opens ? [{ is: 'act' as const, need: opens.id }] : []), ...(rest.length ? [{ is: 'rows' as const, ...(opens ? { label: w('After that', 'Sau đó') } : {}), rows: rest.slice(0, 4).map(row), ...(rest.length > 4 ? { more: allOn(asked, 'home') } : {}) }] : [])], read: [{ what: w('thing that waits|things that wait', 'việc đang chờ'), n: list.yours.length }], from }
  },
}
