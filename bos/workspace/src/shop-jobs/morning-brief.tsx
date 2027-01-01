// origin: siso build. Compact 390px-first owner morning brief shown at top of Home.
// Shows at most 5 lines needing the owner + yesterday's autonomous actions with one-tap Undo.
// Nothing to say = renders literally nothing.
import { Undo2 } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { words } from '../base/words.ts'
import { takeBack } from '../hands/door.ts'
import { buildOwnerMorning } from './owner-morning.ts'
import './shop-jobs.css'

const useT = words(
  {
    title: 'This morning',
    autoHead: 'Done by agents yesterday',
    undo: 'Undo',
    undone: 'Undone',
    moved: 'Changed since — left as is.',
  },
  {
    title: 'Sáng nay cần bạn',
    autoHead: 'Trợ lý đã tự làm hôm qua',
    undo: 'Hoàn tác',
    undone: 'Đã hoàn tác',
    moved: 'Đã có người sửa sau đó — giữ nguyên.',
  },
)

export function OwnerMorningCard() {
  const box = useBox()
  useAll('notice')
  useAll('deed')
  useHouse()
  useMe()
  const now = useNow(60_000)
  const t = useT()
  const { toast } = useToast()

  const brief = buildOwnerMorning(box, now)
  if (!brief) return null

  return (
    <section className="sj-brief" aria-label={t.title} data-testid="owner-morning-brief">
      <h2>{t.title}</h2>
      {brief.lines.length ? (
        <ul className="sj-brief-lines">
          {brief.lines.map((line) => (
            <li key={line.id} data-tone={line.tone}>
              <a href={line.href}>{line.words}</a>
            </li>
          ))}
        </ul>
      ) : null}
      {brief.yesterdayAuto.length ? (
        <div className="sj-brief-auto">
          <span className="sj-brief-auto-head">{t.autoHead}</span>
          <ul className="sj-brief-lines">
            {brief.yesterdayAuto.map(({ deed, label }) => (
              <li key={deed.id}>
                <span>{label}</span>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`${t.undo}: ${label}`}
                  onClick={() => {
                    const out = takeBack(box, deed)
                    toast({ title: out === 'moved' ? t.moved : t.undone })
                  }}
                >
                  <Undo2 aria-hidden="true" />
                  {t.undo}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  )
}
