// origin: siso build. Words, history, worth, walls and role rules for Supplier stock. Never imported by the first page.
import type { Box } from '../base/box.ts'
import { rowName } from '../base/href.ts'
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { supply } from './kinds.ts'

export const line: PageLine = {
  en: 'What suppliers have, and their price',
  vi: 'Nhà cung cấp có gì, giá nào',
}

export const said: SaidFor<typeof supply> = {
  supply: {
    worth: 'any',
    reach: 'rows',
    says: 'no',
    wall: (one, { row }) => row(one.seller),
    where: (id) => ({ path: `supply/sources/${id}` }),
    told: {
      en: {
        new: 'Brought in the list of {name}|Bring in the list of {name}|Brought in {n} lists of suppliers|Bring in {n} lists of suppliers',
        changed: 'Brought the list of {name} up to date|Bring the list of {name} up to date|Brought {n} lists of suppliers up to date|Bring {n} lists of suppliers up to date',
        gone: 'Took out the list of {name}|Take out the list of {name}|Took out {n} lists of suppliers|Take out {n} lists of suppliers',
      },
      vi: {
        new: 'Nhập danh sách của {name}|Nhập {n} danh sách nhà cung cấp',
        changed: 'Cập nhật danh sách của {name}|Cập nhật {n} danh sách nhà cung cấp',
        gone: 'Bỏ danh sách của {name}|Bỏ {n} danh sách nhà cung cấp',
      },
      about: (one, id, here, box) => ({ name: one.name || rowName(box as unknown as Box, one.seller) || '…', where: '', at: one.seller, href: here ? to('supply', 'sources', id) : undefined }),
    },
  },
  pair: {
    worth: 'any',
    reach: 'rows',
    says: 'always',
    wall: (one, { row }) => row(one.seller),
    where: () => ({ path: 'supply/codes' }),
    told: {
      en: {
        new: 'Said which thing the code {name} is|Say which thing the code {name} is|Matched {n} codes of a supplier|Match {n} codes of a supplier',
        changed: 'Looked at the code {name} again|Look at the code {name} again|Looked at {n} codes of a supplier again|Look at {n} codes of a supplier again',
        gone: 'Undid the match of {name}|Undo the match of {name}|Undid {n} matches|Undo {n} matches',
      },
      vi: {
        new: 'Ghép mã {name}|Ghép {n} mã nhà cung cấp',
        changed: 'Xem lại mã {name}|Xem lại {n} mã nhà cung cấp',
        gone: 'Bỏ ghép mã {name}|Bỏ ghép {n} mã',
      },
      about: (one, _id, here, box) => ({ name: one.code, where: rowName(box as unknown as Box, one.seller), at: one.seller, href: here ? to('supply', 'codes') : undefined }),
    },
  },
}
