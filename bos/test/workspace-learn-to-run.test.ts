import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Person } from '../workspace/src/base/model.ts'
import { allFilms, filmForPage, formatDuration } from '../workspace/src/learn/films.ts'
import {
  isWeekDone,
  STUCK_AFTER_MS,
  stuckLine,
  stuckPeople,
  tasksFor,
} from '../workspace/src/learn/first-week.ts'
import { guideForPage, MAX_GUIDE_LINES } from '../workspace/src/learn/guides.ts'
import { ownerLessons } from '../workspace/src/learn/owner-lessons.ts'
import { recordLearnAct, recordLearnVisit, trainingFolded } from '../workspace/src/learn/state.ts'
import guideVi from '../workspace/src/every-page/guide-vi.ts'
import guideEn from '../workspace/src/every-page/guide-en.ts'
import '../workspace/src/kinds.ts'

const BANNED = /\b(tesseract|whisper|ffmpeg|yt-dlp|data-os|AFFiNE)\b/i

function makeBox(extra: Partial<Held> = {}) {
  const base = bare({ name: 'Nhà Mẫu', lang: 'vi' }, { id: 'owner', name: 'Anh Minh' })
  return new Box(memorySource(), { ...base, ...extra, person: [...(base.person ?? []), ...(extra.person ?? [])] } as unknown as Held)
}

describe('learn: page-aware help and 5 films', () => {
  it('keeps every page guide at 1..5 plain lines with zero partner or tool names', () => {
    const ids = [...new Set([...Object.keys(guideVi), ...Object.keys(guideEn), 'home', 'door', 'docs', 'agents', 'paper', 'stock', 'orders', 'yes', 'money', 'unknown-page'])]
    for (const id of ids) {
      for (const lang of ['vi', 'en'] as const) {
        const help = guideForPage(id, lang, '/help-video')
        expect(help.lines.length, `${lang}:${id}`).toBeGreaterThanOrEqual(1)
        expect(help.lines.length, `${lang}:${id}`).toBeLessThanOrEqual(MAX_GUIDE_LINES)
        for (const line of help.lines) {
          expect(line, `${lang}:${id}`).not.toMatch(BANNED)
        }
      }
    }
  })

  it('shows a demo only its own films, in the language it is read in, and a client its own host', () => {
    const own = { id: 'home', lang: 'en', titleEn: 'Home', titleVi: 'Trang chủ', durationSec: 52, pages: ['home'], src: 'https://films.example/home.mp4', poster: 'https://films.example/home.jpg', vtt: 'https://films.example/home.vtt' }
    expect(guideForPage('home', 'en', null).film).toBeUndefined()
    vi.stubGlobal('__HELP_FILMS__', [own])
    expect(guideForPage('home', 'en', null).film?.src).toBe(own.src)
    expect(guideForPage('home', 'vi', null).film).toBeUndefined()
    expect(guideForPage('stock', 'en', null).film).toBeUndefined()
    expect(guideForPage('home', 'vi').film?.src).toBe('/help-video/dang-nhap.mp4')
    vi.unstubAllGlobals()
  })

  it('maps the 5 tutorial films by page id with mp4, poster and vi.vtt tracks', () => {
    const films = allFilms('/help-video')
    expect(films.map((f) => f.id)).toEqual(['dang-nhap', 'ton-kho', 'ban-hang', 'duyet', 'doanh-thu-cong-no'])
    for (const film of films) {
      expect(film.src).toBe(`/help-video/${film.id}.mp4`)
      expect(film.poster).toBe(`/help-video/${film.id}.jpg`)
      expect(film.vtt).toBe(`/help-video/${film.id}.vi.vtt`)
      expect(film.titleVi).not.toMatch(BANNED)
      expect(film.titleEn).not.toMatch(BANNED)
    }
    expect(filmForPage('door')?.id).toBe('dang-nhap')
    expect(filmForPage('stock')?.id).toBe('ton-kho')
    expect(filmForPage('orders')?.id).toBe('ban-hang')
    expect(filmForPage('yes')?.id).toBe('duyet')
    expect(filmForPage('debts')?.id).toBe('doanh-thu-cong-no')
    expect(filmForPage('docs')).toBeUndefined()
    expect(formatDuration(51)).toBe('0:51')
    expect(formatDuration(62)).toBe('1:02')
  })
})

describe('learn: 6 owner lessons auto-tick from real app state', () => {
  it('starts unticked and ticks each lesson strictly from real actions/records', () => {
    const agent: Person = { id: 'bot-1', name: 'Trợ lý kho', role: 'Kho', team: 'AI', email: '', access: 'member', agent: true }
    const box = makeBox({ person: [agent] })
    const me = () => box.one('person', 'owner')!

    expect(ownerLessons('vi').map((l) => l.id)).toEqual(['what_may', 'four_lines', 'morning_summary', 'undo', 'money_limit', 'when_off'])
    expect(ownerLessons('vi').filter((l) => l.isDone(box, me()))).toEqual([])
    for (const lesson of ownerLessons('vi')) {
      expect(lesson.title).not.toMatch(BANNED)
      for (const line of lesson.lines) expect(line).not.toMatch(BANNED)
    }

    // 1. what_may
    recordLearnVisit(box, ['agents', 'may'], 100)
    // 2. four_lines
    box.put('job', { id: 'j1', agent: 'bot-1', by: 'owner', title: 'Kiểm kho sáng', state: 'running', at: 200, cost: 0, lines: [], steps: [] } as never)
    // 3. morning_summary
    recordLearnVisit(box, ['paper'], 300)
    // 4. undo
    recordLearnAct(box, 'undo', 400)
    // 5. money_limit
    box.patch('house', 'house', { ai: { most: 500_000 } })
    // 6. when_off
    recordLearnAct(box, 'agent_off', 600)

    const doneIds = ownerLessons('vi').filter((l) => l.isDone(box, me())).map((l) => l.id)
    expect(doneIds).toEqual(['what_may', 'four_lines', 'morning_summary', 'undo', 'money_limit', 'when_off'])
  })
})

describe('learn: per-position first week and one-line stuck summary', () => {
  const now = Date.UTC(2026, 11, 31, 10, 0, 0)

  it('gives 3..5 role-specific tasks, hides when finished, and ignores missing modules', () => {
    const seller: Person = { id: 'lan', name: 'Nguyễn Lan', role: 'Bán hàng', team: 'Bán', email: 'lan@example.com', access: 'member', roles: ['r-seller'], since: '2026-12-20' }
    const mkt: Person = { id: 'huy', name: 'Trần Huy', role: 'Marketing', team: 'Nội dung', email: 'huy@example.com', access: 'member', roles: ['r-marketing'], since: '2026-12-20', learn: { 'page:goods': now - 3600_000, 'page:posts': now - 3000_000, 'page:docs': now - 1000_000 } }
    const box = makeBox({ person: [seller, mkt] })

    const sellerTasks = tasksFor(box, seller, 'vi')
    expect(sellerTasks.length).toBeGreaterThanOrEqual(3)
    expect(sellerTasks.length).toBeLessThanOrEqual(5)
    expect(isWeekDone(sellerTasks)).toBe(false)

    // Filter out unavailable module
    const filtered = tasksFor(box, seller, 'vi', (id) => id !== 'docs')
    expect(filtered.some((t) => t.id === 'docs')).toBe(false)

    // Finished marketing user sees no block
    const mktTasks = tasksFor(box, mkt, 'vi')
    expect(isWeekDone(mktTasks)).toBe(true)

    // Stuck summary is literally one single sentence
    const fresh: Person = { id: 'tam', name: 'Lê Tâm', role: 'Kho', team: 'Kho', email: 'tam@example.com', access: 'member', roles: ['r-warehouse'], learn: { 'page:stock': now - 1000 } }
    const bot: Person = { id: 'bot', name: 'Trợ lý', role: 'AI', team: 'AI', email: '', access: 'member', agent: true, since: '2026-12-01' }
    const left: Person = { id: 'cu', name: 'Người cũ', role: 'Kho', team: 'Kho', email: '', access: 'member', since: '2026-11-01', left: now - 10_000 }
    const box2 = makeBox({ person: [seller, mkt, fresh, bot, left] })
    const stuck = stuckPeople(box2, 'vi', now)
    expect(stuck.map((s) => s.person.id)).toEqual(['lan'])
    const line = stuckLine(stuck, 'vi')
    expect(line).toBe('Đang vướng: Lan ở bước “Xem danh sách sản phẩm”.')
    expect(line).not.toContain('\n')

    // After Lan finishes her first task right now, stuck clears until 24h elapses (then both Lan and Tâm show in one sentence)
    box2.patch('person', 'lan', { learn: { 'page:goods': now - 100 } })
    expect(stuckPeople(box2, 'vi', now)).toEqual([])
    const laterLine = stuckLine(stuckPeople(box2, 'vi', now + STUCK_AFTER_MS + 1), 'vi')
    expect(laterLine).toBe('Đang vướng: 2 người — Lan ở “Lên hoặc mở một đơn hàng”, Tâm ở “Mở sản phẩm”.')
    expect(laterLine).not.toContain('\n')
  })

  it('folds the training address into help, unless the app carries a training page of its own', () => {
    expect(trainingFolded('training', new Set())).toBe(true)
    expect(trainingFolded('training', new Set(['training']))).toBe(false)
    expect(trainingFolded('home', new Set())).toBe(false)
  })

  it('folds the training page and the tour that opens by itself out of the app shell; the walk comes only when asked for', () => {
    const root = resolve(import.meta.dirname, '../workspace/src')
    const pagesSrc = readFileSync(resolve(root, 'pages.tsx'), 'utf8')
    const osSrc = readFileSync(resolve(root, 'os.tsx'), 'utf8')
    const sideSrc = readFileSync(resolve(root, 'shell/side.tsx'), 'utf8')
    const readySrc = readFileSync(resolve(root, 'roles/ready.ts'), 'utf8')
    expect(pagesSrc).not.toContain('training')
    expect(readySrc).not.toContain("'training'")
    expect(osSrc).not.toContain('TourHere')
    expect(osSrc).toContain('{round ? <Suspense fallback={null}><RoundBar at={at} round={round} /></Suspense> : null}')
    expect(osSrc).toContain('{useHow() ? <HowHere at={at}')
    expect(osSrc).toContain('LearnDrawer')
    expect(sideSrc).not.toContain('guideOpen')
    expect(sideSrc).toContain("openLearn('page')")
  })
})
