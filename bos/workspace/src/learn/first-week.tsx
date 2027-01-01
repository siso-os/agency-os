// origin: siso build. Quiet "Tuần đầu của bạn" block for Home (hides itself when finished) plus owner's single-line stuck note.
import { Check, ChevronRight } from 'lucide-react'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { words } from '../base/words.ts'
import { useHas } from '../modules.tsx'
import { pageOn } from '../roles/pages.ts'
import { OWN } from '../own/find.ts'
import { isWeekDone, stuckLine, stuckPeople, tasksFor } from './first-week.ts'
import { openLearn } from './state.ts'
import './learn.css'

const useT = words(
  {
    title: 'Your first week',
    progress: '{n} / {m}',
    ownerLessons: '6 lessons on running agents',
  },
  {
    title: 'Tuần đầu của bạn',
    progress: '{n} / {m}',
    ownerLessons: '6 bài dùng trợ lý',
  },
)

export function FirstWeek() {
  const t = useT()
  const box = useBox()
  const house = useHouse()
  const me = useMe()
  const has = useHas()
  useAll('person')
  useAll('role')
  useAll('job')
  useAll('order')
  useAll('doc')

  const lang = house.lang === 'vi' ? 'vi' : 'en'
  const tasks = tasksFor(box, me, lang, has)
  const showWeek = me.access !== 'guest' && !me.agent && !isWeekDone(tasks)
  const doneCount = tasks.filter((one) => one.done).length
  const owner = isOwner(me)
  const stuck = owner ? stuckLine(stuckPeople(box, lang, Date.now(), (person, id) => pageOn(box, id, person, OWN)), lang) : null

  if (!showWeek && !stuck) return null

  return (
    <section className="ln-home" aria-label={t.title}>
      {showWeek ? (
        <div className="ln-week">
          <header>
            <h2>{t.title}</h2>
            <small>{t.progress.replace('{n}', String(doneCount)).replace('{m}', String(tasks.length))}</small>
          </header>
          <ul>
            {tasks.map((task) => (
              <li key={task.id} data-done={task.done || undefined}>
                <a href={task.href}>
                  <i aria-hidden="true">{task.done ? <Check /> : null}</i>
                  <span>{task.label}</span>
                  <ChevronRight aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
          {owner ? (
            <button type="button" className="ln-week-more" onClick={() => openLearn('owner')}>
              {t.ownerLessons}
              <ChevronRight aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}
      {stuck ? <p className="ln-stuck">{stuck}</p> : null}
    </section>
  )
}
