// origin: siso build. What the search finds in each module, and what can be started from it. It comes with the search (`find.tsx`), not with
// the first page: a new module puts its place in `all.tsx` and these two here.
import { Bot, Flag, KeyRound, ListTodo, Megaphone, MessageCircle, Table2, TrendingUp } from 'lucide-react'
import { askWhat } from './snags/open.ts'
import { taskActions } from './mine/find.ts'
import { personActions } from './people/find.ts'
import { quickAdd } from './mine/quick.ts'
import { withSearchIndex, forgive, freshBoost, nearLine, openedBoost, rankFound, type OpenedMark } from './base/alike.ts'
import { Glyph } from './base/glyph.tsx'
import { hrefOf, rowName } from './base/links.ts'
import { AgentFace, Who } from './agents/face.tsx'
import { say, makeRow } from './fields/values.ts'
import { roomName, seesRoom } from './talk/rooms.ts'
import type { Box } from './base/box.ts'
import type { Row, Table } from './base/model.ts'
import { fold, resolveLang, to, when, type LocaleCode } from './base/words.ts'
import { GATHERED_FINDS } from './finds-kinds.tsx'
import type { Found, Module, Start } from './modules.tsx'

type Find = NonNullable<Module['find']>

const people = (box: Box) => new Map(box.all('person').map((one) => [one.id, one]))
const ROW_TEXT = new WeakMap<Row, { table: Table; name: string; body: string }>()
const MAX_ROW_HITS = 80
const PLAIN_FIELD = new Set(['text', 'email', 'phone', 'url', 'number'])
/** Nothing to read in a line: an address of a picture says nothing about the thing. */
const UNREAD_FIELD = new Set(['picture', 'file', 'url'])

/** What a row says of itself, in few words. Found by something further on in it, that comes first: nobody has to guess why it is here. */
function rowLine(box: Box, table: Table, row: Row, words: string[], byName: boolean): string {
  const all = table.fields.slice(1).filter((field) => !UNREAD_FIELD.has(field.type)).map((field) => say(box, table, row, field)).filter(Boolean), first = all.slice(0, 3)
  const why = byName || first.some((one) => forgive(one, words)) ? undefined : all.slice(3).flatMap((one) => one.split(/(?<=[.!?])\s+/)).find((one) => forgive(one, words))
  return [table.name, ...(why ? [why, ...first.slice(0, 2)] : first)].join(' · ')
}
function rowText(box: Box, table: Table, row: Row): { name: string; body: string } {
  const cached = ROW_TEXT.get(row)
  if (cached && cached.table === table) return cached
  const first = table.fields[0]
  const rawFirst = first ? row.values[first.id] : undefined
  const name = typeof rawFirst === 'string' && first && PLAIN_FIELD.has(first.type) ? rawFirst : rowName(box, row.id)
  let body = '', cacheable = true
  for (let i = 0; i < table.fields.length; i++) {
    const field = table.fields[i]!
    if (field.type === 'picture' || field.type === 'file') continue
    const raw = row.values[field.id]
    let part = ''
    if (PLAIN_FIELD.has(field.type)) part = raw == null ? '' : String(raw)
    else { cacheable = false; part = say(box, table, row, field) }
    if (part) body = body ? `${body} ${part}` : part
  }
  const entry = { table, name, body }
  if (cacheable) ROW_TEXT.set(row, entry)
  return entry
}

export const langOf = (box: Box): 'en' | 'vi' => resolveLang(box.one('house', 'house')?.lang)

/** One entry for each module that has something to find, by the module's id. A business's own block brings its own `find`. */
export const findsIn = (rawLang: LocaleCode, modules?: readonly Module[]): Partial<Record<string, Find>> => { const lang = resolveLang(rawLang), t = (en: string, viet: string) => (lang === 'vi' ? viet : en); return {
    tables: (box, words) => {
      const tableList = box.all('table')
      const tableMap = new Map(tableList.map((one) => [one.id, one]))
      const foundTables = tableList.flatMap((one) => { const s = forgive(one.name, words); return s ? [{ id: one.id, title: one.name, icon: <Glyph icon={one.icon} />, href: to('tables', one.id), worth: 5 + Math.min(6, s * 0.5) }] : [] })
      const rows = box.all('row'), now = Date.now()
      const hits: { row: Row; table: Table; name: string; byName: boolean; worth: number; rank: number; href: string }[] = []
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i]!
        if (row.bin) continue
        const table = tableMap.get(row.table)
        if (!table) continue
        const { name, body } = rowText(box, table, row)
        const nameScore = name ? forgive(name, words) : 0
        const bodyScore = nameScore || body === name ? 0 : forgive(body, words)
        if (!nameScore && !bodyScore) continue
        const worth = nameScore ? 4 + Math.min(6, nameScore * 0.5) : 1.5 + Math.min(3.5, bodyScore * 0.35)
        const href = to('tables', row.table, row.id)
        hits.push({ row, table, name, byName: !!nameScore, worth, rank: worth + freshBoost(row.at, now) + openedBoost(href, now), href })
      }
      const chosen = hits.length > MAX_ROW_HITS ? hits.sort((a, z) => z.rank - a.rank || (z.row.at ?? 0) - (a.row.at ?? 0)).slice(0, MAX_ROW_HITS) : hits
      return [
        ...foundTables,
        ...chosen.map(({ row, table, name, byName, worth }) => ({
          id: row.id,
          actions: () => taskActions(box, row, table, lang),
          title: name,
          line: rowLine(box, table, row, words, byName),
          icon: <Glyph icon={table.icon} />,
          href: hrefOf(box, { of: 'row', id: row.id }),
          worth,
          at: row.at,
        })),
      ]
    },
    talk: (box, words) => {
      const names = people(box)
      return box.all('message').flatMap((one) => {
        const room = box.one('room', one.room)
        if (!room || !seesRoom(room, box.me)) return []
        const s = forgive(one.words, words)
        if (!s) return []
        return [{ id: one.id, title: one.words.replace(/@\[\w+:[^\]]+\]/g, '').replace(/\*\*/g, '').slice(0, 100), line: `${names.get(one.by)?.name}, ${roomName(room, box.me, names)}, ${when(one.at)}`, icon: <MessageCircle />, href: hrefOf(box, { of: 'room', id: room.id, at: one.id }), worth: 1.5 + Math.min(3.5, s * 0.3), at: one.at }]
      }).sort((a, z) => (z.worth ?? 0) - (a.worth ?? 0) || (z.at ?? 0) - (a.at ?? 0)).slice(0, 12)
    },
    agents: (box, words) => box.all('job').flatMap((one) => {
      const nameScore = forgive(one.title, words), text = nameScore ? '' : one.lines.map((line) => line.words).join('\n'), bodyScore = nameScore ? 0 : forgive(text, words)
      if (!nameScore && !bodyScore) return []
      return [{ id: one.id, title: one.title, line: nameScore ? box.one('person', one.agent)?.name : nearLine(text, words).slice(0, 120), icon: <AgentFace person={box.one('person', one.agent)} size={22} />, href: to('agents', one.id), worth: nameScore ? 4 + Math.min(5, nameScore * 0.4) : 2 + Math.min(3, bodyScore * 0.3), at: one.at }]
    }),
    adverts: (box, words) => box.all('advert').flatMap((one) => { const s = forgive(one.name, words); return s ? [{ id: one.id, title: one.name, icon: <TrendingUp />, href: to('adverts', 'at', one.id), worth: 2 + Math.min(4, s * 0.35), at: one.at }] : [] }),
    posts: (box, words) => box.all('pitch').flatMap((one) => { const s = forgive(`${one.title ?? ''} ${one.words}`, words); return s ? [{ id: one.id, title: one.title ?? one.words.slice(0, 60), icon: <Megaphone />, href: to('posts', 'at', one.id), worth: 2.5 + Math.min(4, s * 0.35), at: one.at }] : [] }),
    people: (box, words) => [
      ...box.all('person').flatMap((one) => {
        const nameScore = forgive(one.name, words)
        const allScore = nameScore || forgive(`${one.name} ${one.role} ${one.team} ${one.email} ${one.about ?? ''}`, words)
        if (!allScore) return []
        const worth = one.left ? 1.5 : nameScore ? 4.5 + Math.min(6, nameScore * 0.5) : 3 + Math.min(4, allScore * 0.35)
        return [{ id: one.id, title: one.name, actions: () => personActions(box, one, lang, modules?.some(module => module.id === 'talk')), line: one.left ? t('Left', 'Đã nghỉ việc') : one.role, icon: <Who person={one} size={22} />, href: to('people', one.id), worth }]
      }),
      ...box.all('login').flatMap((one) => { const s = forgive(`${one.name} ${one.url ?? ''}`, words); return s ? [{ id: one.id, title: one.name, line: t('Login', 'Tài khoản chung'), icon: <KeyRound />, href: to('people', 'logins', one.id), worth: 3 + Math.min(4, s * 0.35), at: one.at }] : [] }),
    ],
    ...Object.fromEntries(Object.entries(GATHERED_FINDS).flatMap(([id, make]) => { const { find } = make(lang, t); return find ? [[id, find]] : [] })),
  } }

/** What can be started from the search, by the module's id. */
export const startsIn = (rawLang: LocaleCode): Partial<Record<string, Start[]>> => { const lang = resolveLang(rawLang), t = (en: string, viet: string) => (lang === 'vi' ? viet : en); return {
    day: [{ id: 'task', label: t('New task', 'Việc mới'), icon: <ListTodo />, run: () => { quickAdd(); return location.hash } }],
    tables: [{ id: 'row', label: t('New row', 'Dòng mới'), icon: <Table2 />, run: (box) => { const table = [...box.all('table')].sort((a, z) => a.order - z.order)[0]; return table ? hrefOf(box, { of: 'row', id: makeRow(box, table).id }) : to('tables') } }],
    agents: [{ id: 'job', label: t('Give an agent a job', 'Giao việc cho trợ lý'), icon: <Bot />, run: () => to('agents') }],
    posts: [{ id: 'pitch', label: t('Write a post', 'Viết bài'), icon: <Megaphone />, run: () => to('posts', 'new') }],
    problems: [{ id: 'wrong', label: t('Something is not right', 'Có chỗ chưa đúng'), icon: <Flag />, run: () => { askWhat(true); return location.hash } }],
    ...Object.fromEntries(Object.entries(GATHERED_FINDS).flatMap(([id, make]) => { const { starts } = make(lang, t); return starts ? [[id, starts]] : [] })),
  } }

/** Everything the modules find for some words, forgiving typos and missing accents, with newest and often-opened first. */
export function findAll(box: Box, modules: Module[], asked: string, options?: { now?: number; opened?: ReadonlyMap<string, OpenedMark> }): (Found & { of: string })[] {
  const said = fold(asked).split(/\s+/).filter(Boolean), finds = findsIn(langOf(box), modules)
  if (!said.length) return []
  // A search looks through the long texts too. What is here is found at once, the rest when they have come: the page is drawn again then.
  void box.bringTexts?.()
  const all = withSearchIndex(box.projection, said, () => modules.flatMap((one) => ((one.find ?? finds[one.id])?.(box, said) ?? []).map((found) => ({ ...found, of: one.label }))))
  return rankFound(all, options?.now, options?.opened)
}
