// origin: own build. Which news comes: subjects as pills, each source with a switch of its own, and feeds they add by address. Only for owners.
import { useState } from 'react'
import { Newspaper, Plus, Trash2 } from 'lucide-react'
import { Button, Field, Input, Switch } from '@siso-blocks/bos/ui'
import { useHouse } from '../base/box.ts'
import { DoLink } from '../base/do.tsx'
import { Head } from '../base/parts.tsx'
import { clock, to, words } from '../base/words.ts'
import { choicesOf } from './choices.ts'
import type { NewsWrong } from './kinds.ts'
import { hostOf, OWN_SUBJECT, subjectName, SUBJECTS, type ListOf } from './list.ts'
import type { useNews } from './use-news.ts'

const useT = words(
  { title: 'News subjects', back: 'To the news', en: 'In English', vi: 'From Vietnam', line: 'Press what you care about. Press again to stop.', sources: 'Sources', sourcesLine: 'Switch off a source you do not want.', own: 'A feed of your own', ownLine: 'The address of an RSS or Atom feed. It begins with https.', add: 'Add feed', bad: 'That is no address of a feed. It must be https, without a port or a password.', twice: 'You have that one already.', full: 'Twelve feeds of your own is the most.', gone: 'Take out {it}', none: 'Pick a subject first. Its sources stand here.',
    address: 'Its address does not work', inside: 'That address leads into a private network', slow: 'It took too long', large: 'It is too large', feed: 'There is no feed at that address', goneWrong: 'It did not answer', at: 'fetched at {at}', next: 'not fetched yet', how: 'Our server asks each source, twice an hour. It says nothing of your business.' },
  { title: 'Chủ đề tin tức', back: 'Về trang tin', en: 'Tiếng Anh', vi: 'Từ Việt Nam', line: 'Bấm vào chủ đề bạn quan tâm. Bấm lại để bỏ.', sources: 'Nguồn tin', sourcesLine: 'Tắt nguồn bạn không muốn.', own: 'Nguồn của riêng bạn', ownLine: 'Địa chỉ của một nguồn RSS hoặc Atom, bắt đầu bằng https.', add: 'Thêm nguồn', bad: 'Đây không phải địa chỉ nguồn tin. Địa chỉ phải là https, không có cổng hay mật khẩu.', twice: 'Bạn đã có nguồn này.', full: 'Tối đa mười hai nguồn riêng.', gone: 'Bỏ {it}', none: 'Hãy chọn chủ đề trước. Nguồn tin sẽ hiện ở đây.',
    address: 'Địa chỉ không dùng được', inside: 'Địa chỉ dẫn vào mạng riêng', slow: 'Chờ quá lâu', large: 'Quá lớn', feed: 'Không có nguồn tin ở địa chỉ đó', goneWrong: 'Không trả lời', at: 'lấy lúc {at}', next: 'chưa lấy', how: 'Máy chủ hỏi từng nguồn hai lần mỗi giờ, và không nói gì về doanh nghiệp của bạn.' },
)
export function Pick({ news: { box, me, pick, went } }: { news: ReturnType<typeof useNews> }) {
  const t = useT(), house = useHouse(), [said, setSaid] = useState(''), [wrong, setWrong] = useState('')
  const { now, picked, subjects, turnSubject, turnSource, take, add: addFeed } = choicesOf(pick, me.id, (next) => box.put('newspick', next), () => box.one('newspick', 'house'))
  const add = () => { const why = addFeed(said); setWrong(why ? t[why] : ''); if (!why) setSaid('') }
  const lists: ListOf[] = house.lang === 'vi' ? ['vi', 'en'] : ['en', 'vi'], says: Record<NewsWrong, string> = { address: t.address, inside: t.inside, gone: t.goneWrong, large: t.large, slow: t.slow, feed: t.feed }
  return (
    <div className="ws-sheet ws-nw">
      <Head title={t.title}><DoLink href={to('briefingnews')} icon={<Newspaper aria-hidden="true" />} label={t.back} /></Head>
      <div className="ws-nw-pick">
        <div>
          <p>{t.line}</p>
          {lists.map((list) => <section key={list} aria-labelledby={`nw-${list}`}><h2 id={`nw-${list}`}>{t[list]}</h2><div className="ws-nw-pills">{SUBJECTS.filter((one) => one.list === list).map((one) => <button key={one.id} type="button" aria-pressed={now.picks.includes(one.id)} onClick={() => turnSubject(one.id)}>{subjectName(one.id, house.lang)}</button>)}</div></section>)}
          <form className="ws-nw-add" noValidate onSubmit={(event) => { event.preventDefault(); add() }}>
            <Field label={t.own} help={t.ownLine} {...(wrong ? { error: wrong } : {})}>{(props) => <Input {...props} type="url" inputMode="url" autoComplete="off" value={said} placeholder="https://" onChange={(event) => { setSaid(event.target.value); setWrong('') }} />}</Field>
            <Button type="submit" variant="outline" disabled={!said.trim()}><Plus aria-hidden="true" />{t.add}</Button>
          </form>
        </div>
        <section aria-labelledby="nw-sources"><h2 id="nw-sources">{t.sources}</h2><p>{picked.length ? t.sourcesLine : t.none}</p>
          {subjects.map((id) => <div key={id} className="ws-nw-sources"><h3>{subjectName(id, house.lang)}{lists.length && id !== OWN_SUBJECT ? <small>{t[id.slice(0, 2) as ListOf]}</small> : null}</h3><ul>{picked.filter((one) => one.subject === id).map((one) => { const last = went?.[one.id], on = !now.off.includes(one.id), called = id === OWN_SUBJECT ? last?.name ?? one.name : one.name; return <li key={one.id}>
            <span><b>{called}</b><small data-wrong={(on && last?.wrong) || undefined}>{hostOf(one.url)}{on ? ` · ${last?.wrong ? says[last.wrong] : last?.good ? t.at.replace('{at}', clock(last.good)) : t.next}` : ''}</small></span>
            {id === OWN_SUBJECT ? <button type="button" aria-label={t.gone.replace('{it}', called)} onClick={() => take(one.id)}><Trash2 aria-hidden="true" /></button> : null}
            <Switch label={called} hideLabel checked={on} onCheckedChange={() => turnSource(one.id)} />
          </li> })}</ul></div>)}
          {picked.length ? <p>{t.how}</p> : null}
        </section>
      </div>
    </div>
  )
}
