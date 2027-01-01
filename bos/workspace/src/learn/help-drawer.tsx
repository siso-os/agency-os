// origin: siso build. The single in-page help drawer ("Cách làm việc này"): <=5 lines + matching short film, and owner's 6 agent lessons.
import { useState } from 'react'
import { ArrowRight, Check, Route, MousePointer2 } from 'lucide-react'
import { Drawer } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { words } from '../base/words.ts'
import { beginRound, guideEn, guideVi, showHow } from '../every-page/api.ts'
import { formatDuration } from './films.ts'
import { guideForPage } from './guides.ts'
import { ownerLessons } from './owner-lessons.ts'
import { closeLearn, setLearnNotesHost, setLearnTab, useLearnState } from './state.ts'
import './learn.css'

const useT = words(
  {
    title: 'How to do this',
    close: 'Close',
    tabPage: 'This page',
    tabOwner: 'Running agents',
    videoMissing: 'No video attached on this server yet. Follow the short steps above.',
    filmLabel: 'Short guide ({d})',
    doneCount: '{n} / {m} done',
    done: 'Done',
    show: 'Show me on the page',
    every: 'Walk through every page',
    quiet: 'Each lesson ticks itself once you do the real step in the app.',
  },
  {
    title: 'Cách làm việc này',
    close: 'Đóng',
    tabPage: 'Trang này',
    tabOwner: '6 bài dùng trợ lý',
    videoMissing: 'Máy chủ này chưa gắn tệp video hướng dẫn. Xem các bước ngắn ở trên.',
    filmLabel: 'Video ngắn ({d})',
    doneCount: 'Đã xong {n} / {m}',
    done: 'Đã xong',
    show: 'Chỉ cho tôi trên trang',
    every: 'Xem lần lượt từng trang',
    quiet: 'Mỗi bài tự đánh dấu khi bạn làm thật trong ứng dụng.',
  },
)

export default function HelpDrawer({ pageId, pageLabel }: { pageId: string; pageLabel?: string }) {
  const t = useT()
  const box = useBox()
  const house = useHouse()
  const me = useMe()
  const lang = house.lang === 'vi' ? 'vi' : 'en'
  const owner = isOwner(me)
  const { open, tab } = useLearnState()
  const activeTab = owner && tab === 'owner' ? 'owner' : 'page'
  const help = guideForPage(pageId, lang, box.demo ? null : undefined)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const videoFailed = Boolean(open && help.film?.src && failedSrc === help.film.src)
  const shown = pageId in (lang === 'vi' ? guideVi : guideEn), walks = !box.still && !me.agent && !me.left && me.access !== 'guest'
  const handleClose = () => { setFailedSrc(null); closeLearn() }

  const heading = activeTab === 'owner'
    ? t.tabOwner
    : pageLabel ? `${t.title} · ${pageLabel}` : t.title

  return (
    <Drawer open={open} onClose={handleClose} title={heading} closeLabel={t.close}>
      {open ? (
      <div className="ln-drawer">
        {owner ? (
          <nav className="ln-tabs" aria-label={t.title}>
            <button type="button" aria-pressed={activeTab === 'page'} onClick={() => setLearnTab('page')}>{t.tabPage}</button>
            <button type="button" aria-pressed={activeTab === 'owner'} onClick={() => setLearnTab('owner')}>{t.tabOwner}</button>
          </nav>
        ) : null}

        {activeTab === 'page' ? (
          <section className="ln-page">
            <ol className="ln-steps">
              {help.lines.map((line, i) => (
                <li key={i}>
                  <span className="ln-step-n" aria-hidden="true">{i + 1}</span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
            {shown || walks ? (
              <nav className="ln-ways" aria-label={t.title}>
                {shown ? <button type="button" className="ws-quiet" onClick={() => { handleClose(); showHow(pageId) }}><MousePointer2 aria-hidden="true" />{t.show}</button> : null}
                {walks ? <button type="button" className="ws-quiet" onClick={() => { handleClose(); beginRound({ greet: true }) }}><Route aria-hidden="true" />{t.every}</button> : null}
              </nav>
            ) : null}
            <div className="ws-side-guide-notes" ref={setLearnNotesHost} />
            {help.film ? (
              <figure className="ln-film">
                <figcaption>
                  <b>{lang === 'vi' ? help.film.titleVi : help.film.titleEn}</b>
                  <small>{t.filmLabel.replace('{d}', formatDuration(help.film.durationSec))}</small>
                </figcaption>
                {videoFailed ? (
                  <p className="ln-film-fallback">{t.videoMissing}</p>
                ) : (
                  <video
                    key={help.film.src}
                    controls
                    playsInline
                    preload={help.film.lang ? 'none' : 'metadata'}
                    crossOrigin={help.film.lang ? 'anonymous' : undefined}
                    poster={help.film.poster}
                    onError={() => setFailedSrc(help.film?.src ?? null)}
                  >
                    <source src={help.film.src} type="video/mp4" onError={() => setFailedSrc(help.film?.src ?? null)} />
                    <track kind="subtitles" srcLang={help.film.lang ?? 'vi'} label={help.film.lang === 'en' ? 'English' : 'Tiếng Việt'} src={help.film.vtt} default />
                  </video>
                )}
              </figure>
            ) : null}
          </section>
        ) : (
          <OwnerLessonsPanel lang={lang} />
        )}
      </div>
      ) : null}
    </Drawer>
  )
}

function OwnerLessonsPanel({ lang }: { lang: 'vi' | 'en' }) {
  const t = useT()
  const box = useBox()
  const me = useMe()
  useAll('person')
  useAll('job')
  useAll('deed')
  const lessons = ownerLessons(lang)
  const completed = lessons.filter((l) => l.isDone(box, me)).length
  return (
    <section className="ln-owner">
      <header className="ln-owner-head">
        <p>{t.quiet}</p>
        <small>{t.doneCount.replace('{n}', String(completed)).replace('{m}', String(lessons.length))}</small>
      </header>
      <ul className="ln-lessons">
        {lessons.map((lesson) => {
          const done = lesson.isDone(box, me)
          return (
            <li key={lesson.id} data-done={done || undefined}>
              <div className="ln-lesson-head">
                <i aria-hidden="true">{done ? <Check /> : null}</i>
                <h3>{lesson.title}</h3>
                {done ? <small>{t.done}</small> : null}
              </div>
              <div className="ln-lesson-body">
                {lesson.lines.map((line, i) => <p key={i}>{line}</p>)}
              </div>
              <a className="ln-lesson-go" href={lesson.href} onClick={closeLearn}>
                {lesson.actionLabel}
                <ArrowRight aria-hidden="true" />
              </a>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
