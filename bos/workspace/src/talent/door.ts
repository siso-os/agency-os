// origin: siso build. A few of the roster as a client sees them, by an address, until a day: the name they work under, pictures and what they can do. No other
// name, no money, no note, and not who else asked. They tick whom they like, and whoever sent it hears of it.
import { newId, type Shortlist, type Talent } from '../base/model.ts'
import { wallOf } from '../base/clock.ts'
import { dayIn } from '../base/clock.ts'
import { safe } from '../docs/html.ts'
import { nameOf, page, top, tr, trap, type Ctx } from '../outside/draw.ts'
import { ICON } from '../outside/art.ts'
import { sayIn } from '../outside/say.ts'
import { isFree } from './dates.ts'

export const isOpen = (one: Pick<Shortlist, 'off' | 'until'>, today: string) => !one.off && one.until >= today
/** What is there of somebody for a stranger, and nothing else. */
export const publicOf = (one: Talent) => ({ id: one.id, stage: one.stage, craft: one.craft, languages: one.languages, skills: one.skills, fields: one.fields ?? [], home: one.home, photos: [...new Set([one.photo, ...(one.photos ?? [])])].filter((each): each is string => !!each).slice(0, 4), links: (one.links ?? []).filter((each) => /^https?:\/\//.test(each.url)) })
export const shownOn = (on: Pick<Ctx, 'box'>, one: Shortlist) => one.talents.flatMap((id) => { const talent = on.box.one('talent', id); return talent && talent.state !== 'left' ? [talent] : [] })
export const picturesOf = (on: Pick<Ctx, 'box'>, one: Shortlist) => shownOn(on, one).flatMap((talent) => publicOf(talent).photos)

export function listPage(on: Ctx, one: Shortlist, sent?: boolean): string {
  const t = tr(on), house = on.box.one('house', 'house')!, day = (at: string) => sayIn(house.lang, 'UTC', wallOf(at), { weekday: 'short', day: 'numeric', month: 'long' }), liked = new Set(one.liked), people = shownOn(on, one)
  const card = (talent: Talent) => {
    const it = publicOf(talent), free = one.days ? isFree(talent, one.days, on.box.all('booking'), on.now) : undefined, facts = [it.home, it.languages.join(', ')].filter(Boolean).join(' · ')
    const first = on.pic(it.photos[0]), more = it.photos.slice(1).flatMap((ref) => { const url = on.pic(ref); return url ? [`<img src="${safe(url)}" alt="">`] : [] }).join('')
    return `<li class="ws-o-talent"><label><input type="checkbox" name="like" value="${safe(it.id)}"${liked.has(it.id) ? ' checked' : ''}><span class="ws-o-talent-pic">${first ? `<img src="${safe(first)}" alt="">` : `<b>${safe([...it.stage][0] ?? '')}</b>`}<i>${ICON.yes}</i></span><span class="ws-o-talent-say"><strong>${safe(it.stage)}</strong><span>${safe(it.craft.join(', '))}</span>${facts ? `<small>${safe(facts)}</small>` : ''}${it.skills.length ? `<small>${safe(it.skills.join(', '))}</small>` : ''}${it.fields.length ? `<small>${it.fields.map((each) => `${safe(each.name)} ${safe(each.value)}`).join(' · ')}</small>` : ''}${free === undefined ? '' : `<em data-free="${free}">${free ? t('Free then', 'Rảnh hôm đó') : t('Ask about the days', 'Cần hỏi lại lịch')}</em>`}</span></label>${more ? `<div class="ws-o-talent-more">${more}</div>` : ''}${it.links.length ? `<p>${it.links.map((each) => `<a href="${safe(each.url)}" target="_blank" rel="noreferrer noopener">${safe(each.label)}</a>`).join(' ')}</p>` : ''}</li>`
  }
  const said = sent ? `<p class="ws-o-sent" data-done tabindex="-1" role="status">${ICON.yes}<span>${t('Thank you. We heard you.', 'Cảm ơn bạn. Chúng tôi đã nhận.')}<small>${safe(people.filter((each) => liked.has(each.id)).map((each) => each.stage).join(', '))}</small></span></p>` : ''
  const to = `${one.key}/like`
  return page(on, `${top(on)}<main class="ws-o-roster"><h1>${safe(one.title)}</h1>${one.words ? `<p class="ws-o-asked">${safe(one.words)}</p>` : ''}${one.days ? `<p class="ws-o-help">${safe(one.days.from === one.days.until ? day(one.days.from) : `${day(one.days.from)} – ${day(one.days.until)}`)}</p>` : ''}${said}<form class="ws-o-form" method="post" action="${safe(on.href(to))}" data-to="${safe(to)}">${trap}<ul class="ws-o-talents">${people.map(card).join('')}</ul><label class="ws-o-field"><span>${t('Anything we should know?', 'Bạn muốn nhắn gì thêm?')}</span><textarea name="words" rows="3" maxlength="1000">${safe(one.said ?? '')}</textarea></label><button class="ws-o-btn" type="submit">${t('Send my choice', 'Gửi lựa chọn')}</button></form><p class="ws-o-until">${safe(t(`From ${nameOf(on)}, open until ${day(one.until)}.`, `${nameOf(on)} gửi, mở đến hết ${day(one.until)}.`))}</p></main>`)
}
/** Only whoever stands on the page can be ticked. They may change their mind until it shuts. */
export function answerList(on: Ctx, one: Shortlist, likes: string[], words: string): Shortlist {
  const there = new Set(shownOn(on, one).map((each) => each.id)), liked = [...new Set(likes)].filter((id) => there.has(id)), t = tr(on)
  on.box.patch('shortlist', one.id, { liked, said: words || undefined, answered: on.now })
  const maker = on.box.one('person', one.by), whom = maker && !maker.left && !maker.agent ? maker.id : on.box.all('person').find((each) => each.access === 'owner' && !each.left)?.id
  const say = t(`${one.client || one.title} chose ${liked.length}: ${liked.map((id) => on.box.one('talent', id)?.stage).join(', ')}`, `${one.client || one.title} đã chọn ${liked.length}: ${liked.map((id) => on.box.one('talent', id)?.stage).join(', ')}`)
  const heard = on.box.all('notice').find((each) => each.to === whom && !each.read && each.on?.of === 'shortlist' && each.on.id === one.id)
  if (heard) on.box.patch('notice', heard.id, { words: say, at: on.now }); else if (whom) on.box.put('notice', { id: newId(), to: whom, by: '', at: on.now, words: say, on: { of: 'shortlist', id: one.id } })
  return on.box.one('shortlist', one.id)!
}
export const todayOf = (on: Pick<Ctx, 'box' | 'now'>) => dayIn(on.now, on.box.one('house', 'house')?.zone ?? 'UTC')
