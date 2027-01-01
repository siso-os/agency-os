// origin: siso build. "Who is on today?", "Who covers for Petra?": the shifts as people were told them, and who is away. A plan nobody was told of yet is nobody's shift.
import { awayOn } from '../../time/hours.ts'
import { works } from '../../base/line.ts'
import { calledBy } from '../../base/called.ts'
import { count, to } from '../../base/words.ts'
import { zoneOf } from '../../calendar/times.ts'
import { dayWords } from '../from.ts'
import { dayName } from '../days.ts'
import { saysWhen, whenIn } from '../when.ts'
import { dayAt } from '../../rota/plan.ts'
import { sayTimes } from '../../rota/say.ts'
import { firstOf, pick, type Answers, type Asked, type RowsPart } from '../answer.ts'

const dutiesOn = ({ box }: Asked, day: string) => { const zone = zoneOf(box); return box.all('duty').flatMap((one) => (one.told?.who && !one.off && dayAt(one.told.start, zone) === day ? [{ id: one.id, ...one.told, who: one.told.who }] : [])).sort((a, z) => a.start - z.start) }
const AWAY = /\b(off|away|holiday|holidays|vacation|on leave|nghi)\b/
/** How something is done stands in the handbook, not in the rota. */
const HOW = /\bhow (to|(do|can|should|must) (i|we|you))\b|\blam (the nao|sao)\b|^cach\b/
export const shift: Answers = {
  id: 'shift', who: ['person'], place: 'rota', kinds: ['duty', 'post', 'leave', 'person'], whole: { kinds: ['duty'] }, at: ['rota', 'people', 'time'],
  is: (plain, vi) => !HOW.test(plain) && (/\b(on shift|on duty|on (today|tomorrow|now)|working (today|tomorrow|now)|who('s| is| are| was| were)? (in|on|off|away|working|here)|works? (today|tomorrow|on)|cover(s|ing)? (for )?|rota|roster|shifts?|day off)\b/.test(plain) && /\b(who|whos|anyone|anybody|shift|shifts|rota|roster|is|show)\b/.test(plain) || (vi && /\b(ca (lam|hom nay|truc|nao)|ai (dang )?(lam|truc|di lam|(xin )?nghi|thay)|(mai|hom nay|ngay mai) co (di )?lam|co di lam|lich lam|truc hom nay)\b/.test(plain))),
  offer: (asked) => { const n = new Set(dutiesOn(asked, asked.today).map((one) => one.who)).size; return n ? { words: pick(asked.lang, 'Who is on today?', 'Hôm nay ai đi làm?'), line: pick(asked.lang, count(n, 'person|people', asked.lang), `${n} người`) } : undefined },
  answer: (asked) => {
    const { box, lang, plain, today, now, me } = asked, w = <T,>(en: T, vi: T) => pick(lang, en, vi), zone = zoneOf(box), then = whenIn(plain, today, { ahead: true }); if (then && then.is !== 'day') return { say: w('I can tell you who is on for one day at a time. Which day?', 'Tôi trả lời được ca làm theo từng ngày. Bạn hỏi ngày nào?'), from: [{ id: 'rota', title: w('Rota', 'Lịch làm'), href: to('rota') }] }
    const day = then?.day ?? today, when = saysWhen({ is: 'day', day }, today, lang, (one) => `${dayName(one, lang, 'long')} ${dayWords(one)}`).then, past = day < today
    // "are on today", but "have a shift on Friday".
    const is = (n: number) => (when.startsWith('on ') ? (past ? 'had a shift' : n === 1 ? 'has a shift' : 'have a shift') : past ? (n === 1 ? 'was on' : 'were on') : n === 1 ? 'is on' : 'are on')
    const people = box.all('person').filter(works), leaves = box.all('leave'), duties = dutiesOn(asked, day), away = people.flatMap((person) => { const leave = awayOn(leaves, person.id, day); return leave ? [{ person, leave }] : [] }), asks = people.find((one) => one.id === asked.named?.id)
    const read = [{ what: w('shift|shifts', 'ca làm'), n: box.all('duty').length }].filter((one) => one.n), from = [{ id: 'rota', title: w('Rota', 'Lịch làm'), href: to('rota') }]
    const shown = asks ? duties.filter((one) => one.who === asks.id) : duties, gone = asks && awayOn(leaves, asks.id, day), first = (name: string) => calledBy(name, lang)
    const row = (one: (typeof duties)[number]): RowsPart['rows'] => { const person = box.one('person', one.who); return person ? [{ id: one.id, title: person.name, line: [box.one('post', one.post)?.name, now >= one.start && now < one.end ? w('on now', 'đang làm') : ''].filter(Boolean).join(' · '), value: sayTimes(one, zone), face: { name: person.name, is: 'person' as const, ...(person.photo ? { photo: person.photo } : {}) }, href: to('rota', 'at', one.id) }] : [] }
    if (asks) {
      const you = asks.id === me.id, name = you ? w('You', 'Bạn') : asks.name
      const others = duties.filter((one) => one.who !== asks.id), posts = new Set(box.all('duty').filter((one) => one.told?.who === asks.id && one.told.post).map((one) => one.told!.post)), same = others.filter((one) => one.post && posts.has(one.post)), instead = gone || !shown.length ? same : []
      const says = gone ? w(`${name} ${you ? 'are' : 'is'} away until ${dayWords(gone.until)}.`, `${name} nghỉ đến ${dayWords(gone.until)}.`) : shown.length ? w(`${name} ${is(you ? 2 : 1)} ${when}, ${shown.map((one) => sayTimes(one, zone)).join(' and ')}.`, `${name} làm ${when}, ${shown.map((one) => sayTimes(one, zone)).join(' và ')}.`) : w(`${name} ${past ? 'had' : you ? 'have' : 'has'} no shift ${when}.`, `${name} không có ca ${when}.`)
      return { say: [says, gone || !shown.length ? instead.length ? w(`${instead.map((one) => first(box.one('person', one.who)!.name)).join(' and ')} ${past ? (instead.length === 1 ? 'was' : 'were') : instead.length === 1 ? 'is' : 'are'} on in the same place.`, `${instead.map((one) => box.one('person', one.who)!.name).join(' và ')} làm cùng vị trí.`) : posts.size ? w(`Nobody is planned in ${you ? 'your' : `${first(asks.name)}'s`} place.`, `Chưa có ai làm thay.`) : others.length ? w(`${count(new Set(others.map((one) => one.who)).size, past ? 'other person was|others were' : 'other person is|others are', lang)} on.`, `${new Set(others.map((one) => one.who)).size} người khác có ca.`) : '' : ''].filter(Boolean).join(' '), parts: [...shown, ...instead].length ? [{ is: 'rows', rows: [...shown, ...instead].flatMap(row) }] : !shown.length && others.length ? [{ is: 'rows', ...firstOf(lang, others, 6, row, { href: to('rota'), vi: 'ca' }) }] : [], read, from }
    }
    const names = away.map(({ person }) => first(person.name)), off = away.length ? w(`${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]} ${past ? (names.length === 1 ? 'was' : 'were') : names.length === 1 ? 'is' : 'are'} away.`, `${names.join(', ')} đang nghỉ.`) : ''
    // "Who is off today?" is answered by who is away, and that nobody is stands first when nobody is.
    if (AWAY.test(plain)) {
      const wants = leaves.filter((one) => one.state === 'asked').length, on = new Set(duties.map((one) => one.who)).size, rows: RowsPart['rows'] = away.map(({ person, leave }) => ({ id: leave.id, title: person.name, line: w(`Away until ${dayWords(leave.until)}`, `Nghỉ đến ${dayWords(leave.until)}`), face: { name: person.name, is: 'person' as const, ...(person.photo ? { photo: person.photo } : {}) }, href: to('people', person.id) }))
      return { say: [off || w(`Nobody ${past ? 'was' : 'is'} away ${when}.`, `Không ai nghỉ ${when}.`), on ? w(`${count(on, 'person|people', lang)} ${is(on)}.`, `${on} người có ca.`) : '', wants ? w(`${count(wants, 'request|requests', lang)} for days off ${wants === 1 ? 'waits' : 'wait'} for an answer.`, `${wants} đơn xin nghỉ đang chờ trả lời.`) : ''].filter(Boolean).join(' '), ...(rows.length ? { parts: [{ is: 'rows' as const, rows }] } : {}), read: [...read, ...(leaves.length ? [{ what: w('absence|absences', 'đợt nghỉ'), n: leaves.length }] : [])], from }
    }
    if (!duties.length) return { say: [w(`Nobody ${past ? 'had' : 'has'} a shift ${when}.`, `Không ai có ca ${when}.`), off].filter(Boolean).join(' '), read, from }
    const who = new Set(duties.map((one) => one.who)).size, here = day !== today ? 0 : new Set(duties.filter((one) => now >= one.start && now < one.end).map((one) => one.who)).size
    return { say: [w(`**${count(who, 'person|people', lang)}** ${is(who)} ${when}${here && here < who ? `, ${here} of them right now` : ''}.`, `**${who} người** làm ${when}${here && here < who ? `, ${here} người đang làm` : ''}.`), off].filter(Boolean).join(' '), parts: [{ is: 'rows', ...firstOf(lang, duties, 8, row, { href: to('rota'), vi: 'ca' }) }], read, from }
  },
}
