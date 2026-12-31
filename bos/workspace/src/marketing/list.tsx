// origin: a partner's screen, taken over as code and set on the box. Search the publishing calendar by title or body.
import { useState } from 'react'
import { best, DataTable, FilterMenu, FilterGroup, type DeskColumn } from '@siso-blocks/bos/desk'
import { StatusBadge, SearchInput } from '@siso-blocks/bos/ui'
import { Two } from '../base/list.tsx'
import { usePeople, useAll } from '../base/box.ts'
import type { Pitch } from '../base/model.ts'
import { useNowStamp, useHeld, nameOf } from './use.ts'
import { STANDS, standOf, SPEC, type Stand } from './post.ts'
import { usePostWords, fill } from './said.ts'
import { Mark } from './mark.tsx'
import { hourOf } from './dates.ts'

const tones = { out: 'ok', failed: 'crit', draft: 'quiet', planned: 'next', yes: 'next', asks: 'warn', due: 'warn' } as const
export function StandBadge({ one }: { one: Pitch }) {
  const words = usePostWords(), status = standOf(one, useNowStamp()), held = useHeld(one)
  return <>
    <StatusBadge tone={held ? 'crit' : tones[status]}>{held ? words.held : words[`s_${status}`]}</StatusBadge>
    {one.hidden && <StatusBadge tone="quiet">{words.hidden}</StatusBadge>}
  </>
}
interface ListProps {
  show: Stand | ''
  onShow: (stand: Stand | '') => void
  onOpen: (id: string) => void
  pictureOf: (good: string | undefined) => string | undefined
}

export function List({ show, onShow, onOpen, pictureOf }: ListProps) {
  const [text, search] = useState(''), t = usePostWords(), people = usePeople(), clock = useNowStamp()
  const accounts = new Map(useAll('outlet').map(page => [page.id, page.net]))
  const posts = useAll('pitch').toSorted((a, b) => (b.when ?? '~').localeCompare(a.when ?? '~') || b.at - a.at)
  const matches = best(text, posts, post => ({ more: [post.words], label: nameOf(post) }))
  const rows = show ? matches.filter(post => standOf(post, clock) === show) : matches
  const networks = (post: Pitch) => Array.from(new Set(post.to.flatMap(target => accounts.get(target.outlet) ?? [])))
  const columns: DeskColumn<Pitch>[] = [
    { id: 'post', header: t.c_post, value: post => nameOf(post),
      cell: post => <Two top={nameOf(post)} under={people.get(post.by)?.name} picture={pictureOf(post.good) ?? ''} /> },
    { id: 'when', header: t.when, value: post => post.when ?? '',
      cell: post => <span className="ws-mk-num">{hourOf(post.when) || '–'}</span> },
    { id: 'page', priority: 2, header: t.c_page, value: post => networks(post).map(net => SPEC[net].name).join(', '),
      cell: post => <span className="ws-mk-nets">{networks(post).map(net =>
        <span key={net}><Mark net={net} />{SPEC[net].name}</span>)}</span> },
    { id: 'state', phone: 'end', header: t.c_state, value: post => t[`s_${standOf(post, clock)}`],
      cell: post => <span className="ws-mk-badges"><StandBadge one={post} /></span> },
  ]
  const empty = show ? { title: fill(t.noneOf, { state: t[`s_${show}`].toLowerCase() }) } : { title: t.noPosts, why: t.noPostsWhy }
  const options = STANDS.map(value => ({ label: t[`s_${value}`], value }))
  const clear = () => onShow('')
  return <div className="ws-mk-list">
    <div className="dk-tools">
      <SearchInput value={text} onValueChange={search} label={t.search} placeholder={t.search} />
      <FilterMenu onClear={clear} count={Number(Boolean(show))}>
        <FilterGroup options={options} all={t.every} name={t.c_state} value={show} onValueChange={next => onShow(next as Stand | '')} />
      </FilterMenu>
    </div>
    <DataTable columns={columns} rows={rows} label={t.all} empty={empty} memoryKey="marketing-posts" maxHeight="none"
      rowKey={post => post.id} onOpen={post => onOpen(post.id)} columnFilters={false} onClearFilters={() => { search(''); clear() }} />
  </div>
}
