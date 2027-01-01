// origin: siso build, on a partner's rules. What came of the posts: how often they were seen in 30 days and on which page, then post by post.
// Missing figures display plainly as "chưa có số" / "no numbers yet" instead of misleading zeros.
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

interface Page { outlet: Outlet; posts: number; seen: number | undefined; pressed: number | undefined }
interface Row { one: Pitch; at: number; seen: number | undefined; pressed: number | undefined }
const sumOpt = (values: (number | undefined)[]): number | undefined => {
  const present = values.filter((v): v is number => v !== undefined)
  return present.length ? present.reduce((a, b) => a + b, 0) : undefined
}
export function Seen({ pictureOf, onOpen, onWrite }: { pictureOf: (good: string | undefined) => string | undefined; onOpen: (id: string) => void; onWrite?: () => void }) {
  const t = usePostWords(), pitches = useAll('pitch'), outlets = useAll('outlet'), since = useNow(3_600_000) - 30 * 86_400_000
  const out = pitches.flatMap((one): Row[] => {
    const went = one.to.filter((each) => each.state === 'out')
    return went.length && !one.hidden ? [{ one, at: Math.max(...went.map((each) => each.at ?? 0)), seen: sumOpt(went.map((each) => each.seen)), pressed: sumOpt(went.map((each) => each.pressed)) }] : []
  }).sort((a, z) => z.at - a.at)
  const pages = outlets.map((outlet): Page => {
    const went = out.flatMap(({ one }) => one.to.filter((each) => each.outlet === outlet.id && each.state === 'out' && (each.at ?? 0) >= since))
    return { outlet, posts: went.length, seen: sumOpt(went.map((each) => each.seen)), pressed: sumOpt(went.map((each) => each.pressed)) }
  })
  if (!out.length) return <Nothing scene="studio-set" under title={t.noNumbers}>{onWrite ? <Button variant="outline" onClick={onWrite}>{t.write}</Button> : null}</Nothing>
  const totalSeen = sumOpt(pages.map((p) => p.seen))
  const totalPosts = pages.reduce((acc, p) => acc + p.posts, 0)
  const number = (id: 'seen' | 'pressed', header: string) => ({
    id,
    header,
    numeric: true,
    value: (one: Row) => one[id] ?? -1,
    cell: (one: Row) => one[id] !== undefined ? formatNumber(one[id]!) : <span className="ws-mk-small">{t.noFigure}</span>,
  })
  return (
    <div className="ws-mk-seen">
      <Top
        figure={totalSeen !== undefined ? formatNumber(totalSeen) : t.noFigure}
        says={fill(t.seenIn, { n: totalPosts })}
        parts={pages.map(({ outlet, seen, pressed }) => ({
          id: outlet.id,
          sum: seen ?? 0,
          shown: seen !== undefined ? formatNumber(seen) : t.noFigure,
          says: pressed !== undefined ? `${SPEC[outlet.net].name}, ${fill(t.pressedN, { n: formatNumber(pressed) })}` : `${SPEC[outlet.net].name}, ${t.noFigure}`,
          tone: TINT[outlet.net],
        }))}
      />
      <DataTable
        label={t.byPost}
        maxHeight="none"
        memoryKey="marketing-posts-seen"
        rows={out}
        rowKey={({ one }) => one.id}
        columnFilters={false}
        onOpen={({ one }) => onOpen(one.id)}
        columns={[
          { id: 'post', header: t.c_post, value: ({ one }) => nameOf(one), cell: ({ one }) => <Two picture={pictureOf(one.good) ?? ''} top={nameOf(one)} /> },
          { id: 'when', header: t.s_out, value: ({ at }) => at, cell: ({ at }) => <span className="ws-mk-num">{hourOf(stamp(new Date(at)))}</span> },
          number('seen', t.c_seen),
          number('pressed', t.c_pressed),
        ] satisfies DeskColumn<Row>[]}
        empty={{ title: t.noNumbers }}
      />
    </div>
  )
}
