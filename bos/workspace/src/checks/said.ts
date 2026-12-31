// origin: siso build. Words, history, worth, walls and role rules for Checklists. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { Checklist, checks, Round } from './kinds.ts'

export const line: PageLine = {
  en: 'What comes back every week',
  vi: 'Việc lặp lại mỗi tuần',
}

export const said: SaidFor<typeof checks> = {
  list: {
    worth: 'free',
    reach: 'setup',
    says: 'no',
    wall: 'open',
    roleOwn: (one, { own }) => !one.who.length || one.who.some(own),
    where: (id) => ({ path: `checks/${id}`, of: 'list', item: id }),
    told: {
      en: { new: 'Made the checklist {name}|Make the checklist {name}|Made {n} checklists|Make {n} checklists' },
      vi: { new: 'Tạo danh sách việc {name}|Tạo {n} danh sách việc' },
      about: (one, id, here) => ({ name: one.name ?? '…', where: '', at: '', href: here ? to('checks', id) : undefined }),
    },
  },
  round: {
    worth: 'free',
    reach: 'rows',
    says: 'always',
    wall: (one, { on }) => on(one.on),
    roleOwn: (one, { one: get, own }) => {
      const list = get('list', one.list) as Checklist | undefined
      return !!list && (!list.who.length || list.who.some(own))
    },
    where: (id, box) => {
      const round = box.one('round', id) as Round | undefined
      return round ? { path: `checks/${round.list}`, of: 'list', item: round.list } : null
    },
    told: {
      en: {
        new: 'Ticked in {name}|Tick in {name}|Ticked in {n} checklists|Tick in {n} checklists',
        changed: 'Ticked in {name}|Tick in {name}|Ticked in {n} checklists|Tick in {n} checklists',
      },
      vi: {
        new: 'Đánh dấu trong {name}|Đánh dấu trong {n} danh sách',
        changed: 'Đánh dấu trong {name}|Đánh dấu trong {n} danh sách',
      },
      about: (one, id, _here, box) => {
        const list = box.one('list', one.list) as Checklist | undefined
        return { name: list?.name ?? '…', where: '', at: list?.id ?? '', href: list ? to('checks', list.id, id.slice(list.id.length + 1)) : undefined }
      },
    },
  },
}
