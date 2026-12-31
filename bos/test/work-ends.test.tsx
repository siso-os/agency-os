import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { WorkEnds } from '../src/scenery/living-door.ts'

const empty = { place: 'inbox', line: 'Inbox is empty', action: <a href="#day">Today</a>, complete: true } as const
it.each(['done', 'new', 'miss'] as const)('reserves a picture only for completed work (%s)', state => {
  const html = renderToStaticMarkup(<WorkEnds {...empty} state={state} />)
  expect(html.includes('lv-scene')).toBe(state === 'done')
  expect(html).toContain('role="status"')
  expect(html).toContain('#day')
  expect(html).not.toContain('<img')
})
it('never calls a partial list done', () => {
  expect(renderToStaticMarkup(<WorkEnds {...empty} state="done" complete={false} />)).toBe('')
})
it('keeps the words when pictures are off', () => {
  const html = renderToStaticMarkup(<WorkEnds {...empty} state="done" pictures={false} />)
  expect(html).toContain(empty.line)
  expect(html).not.toContain('lv-scene')
})
it.each([['en', 'Try again'], ['vi', 'Thử lại']] as const)('offers retry without art in %s', (lang, label) => {
  const html = renderToStaticMarkup(<WorkEnds place="orders" state="error" lang={lang} retry={() => {}} />)
  expect(html).toContain(label)
  expect(html).not.toContain('lv-scene')
})

it.each(['approvals', 'calls', 'delivery', 'purchases', 'drive', 'coaching', 'quests', 'replies', 'copy', 'pages'] as const)('keeps %s neutral until work has been done', place => {
  const render = (state: 'new' | 'done') => renderToStaticMarkup(<WorkEnds {...empty} place={place} state={state} />)
  expect(render('new')).not.toContain('lv-scene')
  expect(render('done')).toContain('lv-scene')
})
