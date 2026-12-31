// origin: siso build. Words, history, worth, walls and role rules for Screens. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { Part, Screen, screens } from './kinds.ts'

export const line: PageLine = {
  en: 'Pages you build yourself',
  vi: 'Trang bạn tự ghép',
}

export const said: SaidFor<typeof screens> = {
  screen: {
    worth: 'free',
    reach: 'pages',
    says: 'no',
    wall: 'open',
    where: (id) => ({ path: `screens/${id}`, of: 'screen', item: id }),
    told: {
      en: {
        new: 'Made the screen {name}|Make the screen {name}|Made {n} screens|Make {n} screens',
        changed: 'Changed the screen {name}|Change the screen {name}|Changed {n} screens|Change {n} screens',
        gone: 'Threw away the screen {name}|Throw away the screen {name}|Threw away {n} screens|Throw away {n} screens',
      },
      vi: {
        new: 'Tạo màn hình {name}|Tạo {n} màn hình',
        changed: 'Sửa màn hình {name}|Sửa {n} màn hình',
        gone: 'Xoá màn hình {name}|Xoá {n} màn hình',
      },
      about: (one, id, _here, box) => {
        const cur = box.one('screen', id) as Screen | undefined
        return { name: cur?.name || one.name || '…', where: '', at: id, href: cur ? to('screens', id) : undefined }
      },
    },
  },
  part: {
    worth: 'free',
    reach: 'pages',
    says: 'no',
    wall: 'open',
    where: (id, box) => {
      const part = box.one('part', id) as Part | undefined
      return part ? { path: `screens/${part.screen}`, of: 'screen', item: part.screen, on: `${id}/` } : null
    },
    told: {
      en: {},
      vi: {},
      about: (one, _id, _here, box) => {
        const cur = box.one('screen', one.screen) as Screen | undefined
        return { name: cur?.name || '…', where: '', at: one.screen, href: cur ? to('screens', one.screen) : undefined }
      },
      says: () => 'screen.changed',
    },
  },
}
