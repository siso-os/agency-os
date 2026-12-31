// origin: workspace. The bell's keyboard, selection and reversible actions.
import { useRef, useState, type KeyboardEvent } from 'react'
import { UNDO_MS, useAfter, useNews, useNextFrame } from '@siso-blocks/bos'
import { useAll, useBox } from '../base/box.ts'
import { newsFirst, noticeUnread, type Notice } from '../base/model.ts'
import { changeNews, markShown, reverseNews, routine, type Edit, type Receipt } from './read.ts'
import { useNewsWords } from './words.ts'

type Feedback = { text: string; undo?: Receipt[]; retry?: () => void }
export function useNewsList({ notes, questions, now, complete }: { notes: Notice[]; questions: ReadonlyMap<string, unknown>; now: number; complete: boolean }) {
  const box = useBox(), t = useNewsWords()
  useAll('day')
  const [view, setView] = useState<'unread' | 'all' | 'later'>('unread'), [choosing, setChoosing] = useState(false)
  const [status, setStatus] = useState<Feedback>(), sequence = useRef(0)
  const host = useRef<HTMLDivElement>(null), frame = useNextFrame()
  const unread = (one: Notice) => noticeUnread(one, now), later = (one: Notice) => !!one.remindAt && one.remindAt > now
  const filtered = notes.filter(one => view === 'all' || (view === 'later' ? later(one) : unread(one)))
  filtered.sort(view === 'later' ? (a, b) => a.remindAt! - b.remindAt! : newsFirst)
  const enabled = !box.still && complete
  const may = (one: Notice) => enabled && !questions.has(one.id) && routine(box, one)
  const page = useNews(filtered, one => may(one) && unread(one))
  const clear = () => { page.clear(); setChoosing(false) }
  useAfter(status && !status.retry && status.text !== t.wait && status, UNDO_MS, () => setStatus(undefined))
  const rows = () => Array.from(host.current?.querySelectorAll<HTMLElement>('li:not([data-gone]) [data-news-open]') ?? [])
  const focus = (n: number) => { const all = rows(); (all[Math.min(Math.max(0, n), all.length - 1)] ?? host.current?.querySelector<HTMLElement>('[aria-pressed="true"]'))?.focus() }
  const at = (id: string) => rows().findIndex(one => one.dataset.newsOpen === id)

  // Await the write. Box rolls back refusals and retains work that lost its connection during the write.
  const save = async (run: () => Receipt[], text: string, undo = true) => {
    if (!enabled || box.saving.state === 'waiting') return
    const token = ++sequence.current, changes = run()
    if (!changes.length) { setStatus({ text: t.changed }); return }
    setStatus({ text: t.wait })
    const result = await box.settled()
    if (token !== sequence.current) return
    if (result.state === 'refused') {
      const retry = () => {
        const edits: Edit[] = changes.flatMap(({ before, after }) => {
          const one = box.one('notice', before.id)
          return one && may(one) && one.at === before.at && one.words === before.words && one.read === before.read && one.remindAt === before.remindAt
            ? [{ one, next: { read: after.read, remindAt: after.remindAt } }] : []
        })
        void save(() => changeNews(box, edits), text, undo)
      }
      setStatus({ text: t.failed, retry })
    } else setStatus({ text: result.state === 'waiting' ? t.waiting : text.replace('{n}', String(changes.length)), undo: undo ? changes : undefined })
  }
  const change = (one: Notice, read: boolean, text: string, remindAt?: number) => {
    const n = at(one.id)
    void save(() => changeNews(box, [{ one, next: { read, remindAt } }]), text)
    frame(() => focus(n))
  }
  const toggle = (one: Notice) => change(one, unread(one), unread(one) ? t.done : t.back)
  const mark = () => {
    const n = at(page.selected[0]!.id)
    void save(() => markShown(box, page.selected, now), t.done)
    clear(); frame(() => focus(n))
  }
  const open = (one: Notice, link: boolean) => {
    if (!enabled || !unread(one) || box.one('notice', one.id) !== one || one.to !== box.me) return
    if (may(one) && !link) { toggle(one); return }
    box.quietly(() => box.patch('notice', one.id, { read: true, remindAt: undefined }))
  }
  const undo = () => {
    if (!status?.undo) return
    void save(() => changeNews(box, reverseNews(status.undo!)), t.undone, false)
    frame(() => focus(0))
  }
  const keys = (event: KeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || !host.current?.contains(target) || target.closest('textarea, select, [contenteditable], input:not([type=checkbox])')) return
    const key = event.key.toLowerCase(), id = target.closest<HTMLElement>('[data-news]')?.dataset.news
    const one = page.shown.find(item => item.id === id)
    if (key === 'escape' && choosing) { clear(); frame(() => focus(id ? at(id) : 0)) }
    else if (['j', 'k', 'arrowup', 'arrowdown'].includes(key)) focus((id ? at(id) : -1) + (key === 'j' || key === 'arrowdown' ? 1 : -1))
    else if (!one || !may(one) || event.repeat) return
    else if (key === 'u') toggle(one)
    else if (key === 'h' && !choosing) target.closest('[data-news]')?.querySelector<HTMLButtonElement>('[data-remind]')?.click()
    else if (key === ' ' && target.hasAttribute('data-news-open') && unread(one)) { host.current?.focus({ preventScroll: true }); setChoosing(true); page.toggle(one.id); frame(() => focus(at(one.id))) }
    else return
    event.preventDefault(); event.stopPropagation()
  }
  return { box, t, view, setView, choosing, setChoosing, status, host, unread, later, enabled, may, page, clear, change, toggle, mark, keys, open, undo }
}
