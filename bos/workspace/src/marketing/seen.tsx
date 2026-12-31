// origin: siso build, on a partner's rules. What came of the posts: how often they were seen in 30 days and on which page, then post by post, from the
// numbers a network gave or somebody wrote down.
import { useNow } from '@siso-blocks/bos'
import { Button, formatNumber } from '@siso-blocks/bos/ui'
import { DataTable, type DeskColumn } from '@siso-blocks/bos/desk'
import { useAll } from '../base/box.ts'
import { Top, Two } from '../base/list.tsx'
import type { Outlet, Pitch } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { hourOf } from './dates.ts'
import { TINT } from './mark.tsx'
import { SPEC, stamp } from './post.ts'
import { fill, usePostWords } from './said.ts'
import { nameOf } from './use.ts'

interface Page { outlet: Outlet; posts: number; seen: number; pressed: number }
interface Row { one: Pitch; at: number; seen: number; pressed: number }
export function Seen({ pictureOf, onOpen, onWrite }: { pictureOf: (good: string | undefined) => string | undefined; onOpen: (id: string) => void; onWrite?: () => void }) {
  const t = usePostWords(), pitches = useAll('pitch'), outlets = useAll('outlet'), since = useNow(3_600_000) - 30 * 86_400_000
  const out = pitches.flatMap((one): Row[] => { const went = one.to.filter((each) => each.state === 'out'); return went.length && !one.hidden ? [{ one, at: Math.max(...went.map((each) => each.at ?? 0)), seen: went.reduce((sum, each) => sum + (each.seen ?? 0), 0), pressed: went.reduce((sum, each) => sum + (each.pressed ?? 0), 0) }] : [] }).sort((a, z) => z.at - a.at)
  const pages = outlets.map((outlet): Page => { const went = out.flatMap(({ one }) => one.to.filter((each) => each.outlet === outlet.id && each.state === 'out' && (each.at ?? 0) >= since)); return { outlet, posts: went.length, seen: went.reduce((sum, each) => sum + (each.seen ?? 0), 0), pressed: went.reduce((sum, each) => sum + (each.pressed ?? 0), 0) } })
  if (!out.length) return <Nothing scene="studio-set" under title={t.noNumbers}>{onWrite ? <Button variant="outline" onClick={onWrite}>{t.write}</Button> : null}</Nothing>
  const sum = pages.reduce((so, one) => ({ posts: so.posts + one.posts, seen: so.seen + one.seen }), { posts: 0, seen: 0 }), number = (id: 'seen' | 'pressed', header: string) => ({ id, header, numeric: true, value: (one: Row) => one[id], cell: (one: Row) => formatNumber(one[id]) })
  return (
    <div className="ws-mk-seen">
      <Top figure={formatNumber(sum.seen)} says={fill(t.seenIn, { n: sum.posts })} parts={pages.map(({ outlet, seen, pressed }) => ({ id: outlet.id, sum: seen, shown: formatNumber(seen), says: `${SPEC[outlet.net].name}, ${fill(t.pressedN, { n: formatNumber(pressed) })}`, tone: TINT[outlet.net] }))} />
      <DataTable label={t.byPost} maxHeight="none" memoryKey="marketing-posts-seen" rows={out} rowKey={({ one }) => one.id} columnFilters={false} onOpen={({ one }) => onOpen(one.id)} columns={[{ id: 'post', header: t.c_post, value: ({ one }) => nameOf(one), cell: ({ one }) => <Two picture={pictureOf(one.good) ?? ''} top={nameOf(one)} /> }, { id: 'when', header: t.s_out, value: ({ at }) => at, cell: ({ at }) => <span className="ws-mk-num">{hourOf(stamp(new Date(at)))}</span> }, number('seen', t.c_seen), number('pressed', t.c_pressed)] satisfies DeskColumn<Row>[]} empty={{ title: t.noNumbers }} />
    </div>
  )
}
