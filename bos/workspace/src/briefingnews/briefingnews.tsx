// origin: own build. News from outside: the day's stories on the subjects the owner picked, by subject, the newest first, read or not read.
import { useState } from 'react'
import { CheckCheck, Plus, RotateCw, Settings2 } from 'lucide-react'
import { useNow } from '@siso-blocks/bos'
import { Button, SkeletonText } from '@siso-blocks/bos/ui'
import { isOwner } from '../base/line.ts'
import { DoLink } from '../base/do.tsx'
import { Nothing } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { clock, go, to, when, words } from '../base/words.ts'
import { useHouse } from '../base/box.ts'
import { Pick } from './pick.tsx'
import { shownOf } from './shown.ts'
import { Story } from './story.tsx'
import { useNews } from './use-news.ts'

const useT = words(
  { title: 'News', set: 'Choose subjects', all: 'All', left: 'Not read', none: 'No news picked yet', noneLine: 'Pick the subjects you care about. Their stories come here, on Home and in the morning paper.', wait: 'An owner picks the subjects. Then the stories come here.', pick: 'Pick subjects', fetching: 'Fetching the first stories', alone: 'News needs a server', aloneLine: 'This copy is kept in your browser only, so it fetches no stories. The subjects you picked are kept.', last: 'Last fetched at {at}', never: 'Not fetched yet', quiet: 'No stories in the last two weeks', quietLine: 'These sources had nothing new. Pick more subjects, or look again later.', off: 'Every source is switched off', offLine: 'Switch one on to see its stories.', read: 'You have read it all', wrong: '{who} did not answer', wrongLine: 'What came before still stands here. We try again within half an hour.', sample: 'Made-up samples', sampleLine: 'These stories and sources do not exist. With a server of your own, real ones come here.', mark: 'Mark all as read', more: 'All of {it}', less: 'Every subject', again: 'Fetch now', asked: 'Fetching', and: ' and {n} more' },
  { title: 'Tin tức', set: 'Chọn chủ đề', all: 'Tất cả', left: 'Chưa đọc', none: 'Chưa chọn tin nào', noneLine: 'Hãy chọn chủ đề bạn quan tâm. Tin sẽ hiện ở đây, ở trang đầu và trong báo sáng.', wait: 'Chủ sẽ chọn chủ đề. Sau đó tin hiện ở đây.', pick: 'Chọn chủ đề', fetching: 'Đang lấy những tin đầu tiên', alone: 'Cần có máy chủ để lấy tin', aloneLine: 'Bản này chỉ lưu trong trình duyệt của bạn nên không lấy tin. Các chủ đề đã chọn vẫn được giữ.', last: 'Lấy tin lúc {at}', never: 'Chưa lấy tin', quiet: 'Hai tuần qua không có tin', quietLine: 'Các nguồn này chưa có gì mới. Hãy chọn thêm chủ đề hoặc xem lại sau.', off: 'Mọi nguồn đang tắt', offLine: 'Bật một nguồn để xem tin.', read: 'Bạn đã đọc hết', wrong: '{who} không trả lời', wrongLine: 'Tin lấy trước đó vẫn còn ở đây. Chúng tôi thử lại trong nửa giờ nữa.', sample: 'Tin mẫu', sampleLine: 'Các tin và nguồn này không có thật. Khi có máy chủ riêng, tin thật sẽ hiện ở đây.', mark: 'Đánh dấu đã đọc hết', more: 'Tất cả {it}', less: 'Mọi chủ đề', again: 'Lấy tin ngay', asked: 'Đang lấy tin', and: ' và {n} nguồn nữa' },
)
const SHORT = 4
export default function Briefingnews({ path: [at] }: { path: string[] }) {
  const t = useT(), house = useHouse(), now = useNow(30_000), news = useNews(), { box, me, pick, picked, stories, read, mark, on, alone, wrong, waits, last, sample } = news, owner = isOwner(me), [left, setLeft] = useState(false)
  if (at === 'subjects' && owner) return <Pick news={news} />
  const { subjects, only, some, fresh, asked, name } = shownOf(news, { at, left, lang: house.lang, now })
  const show = (id: string) => { const all = some.filter((one) => one.subject === id), cut = only ? all : all.slice(0, SHORT); return all.length ? <section key={id} className="ws-nw-part" aria-label={name(id)}>{only ? null : <h2>{name(id)}{all.length > cut.length ? <a href={to('briefingnews', id)} aria-label={t.more.replace('{it}', name(id))}>{all.length}</a> : null}</h2>}<ul>{cut.map((one) => <Story key={one.id} one={one} now={now} read={read.has(one.id)} onRead={(is) => mark([one], is)} />)}</ul></section> : null }
  return (
    <div className="ws-sheet ws-nw">
      <Head title={t.title} line={!picked || sample || alone ? undefined : last ? t.last.replace('{at}', now - last < 86_400_000 ? clock(last) : when(last)) : t.never}>
        {owner && picked ? <DoLink href={to('briefingnews', 'subjects')} icon={<Settings2 aria-hidden="true" />} label={t.set} /> : null}
      </Head>
      {!picked ? <Nothing scene="reading-room" title={t.none} line={owner ? t.noneLine : t.wait} under>{owner ? <Button type="button" onClick={() => go('briefingnews', 'subjects')}><Plus aria-hidden="true" />{t.pick}</Button> : null}</Nothing> : <>
        <nav className="ws-nw-pills" aria-label={t.title}>
          <a href={to('briefingnews')} aria-current={only ? undefined : 'page'}>{t.all}</a>{subjects.length > 1 ? subjects.map((id) => <a key={id} href={to('briefingnews', id)} aria-current={only === id ? 'page' : undefined}>{name(id)}</a>) : null}
        </nav>
        <div className="ws-nw-tools">
          <button type="button" aria-pressed={left} onClick={() => setLeft(!left)}>{t.left}<b>{fresh.length}</b></button>
          {fresh.length ? <button type="button" onClick={() => mark(fresh, true)}><CheckCheck aria-hidden="true" />{t.mark}</button> : null}
          {owner && !sample && !alone && on.length ? <button type="button" disabled={asked || waits} onClick={() => box.patch('newspick', 'house', { ask: Date.now(), by: me.id })}><RotateCw aria-hidden="true" />{asked ? t.asked : t.again}</button> : null}
        </div>
        {sample ? <p className="ws-nw-note" role="note"><b>{t.sample}.</b> {t.sampleLine}</p> : wrong.length ? <p className="ws-nw-note" role="status"><b>{t.wrong.replace('{who}', `${[...new Set(wrong.map((one) => one.name))].slice(0, 2).join(', ')}${wrong.length > 2 ? t.and.replace('{n}', String(wrong.length - 2)) : ''}`)}.</b> {t.wrongLine}</p> : null}
        {some.length ? <div className="ws-nw-all" data-one={only || subjects.length < 2 ? '' : undefined}>{(only ? [only] : subjects).map(show)}</div>
          : !on.length && !sample ? <Nothing scene="reading-room" title={t.off} line={t.offLine} under />
          : alone && !sample && !stories.length ? <Nothing scene="reading-room" title={t.alone} line={t.aloneLine} under />
          : waits && !sample ? <div role="status" className="ws-nw-wait"><p>{t.fetching}</p><SkeletonText lines={6} /></div>
          : left && stories.length ? <Nothing scene="reading-room" title={t.read} under />
          : <Nothing scene="reading-room" title={t.quiet} line={t.quietLine} under />}
      </>}
    </div>
  )
}
