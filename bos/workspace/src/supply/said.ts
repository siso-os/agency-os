// origin: siso build. Words, history, worth, walls and role rules for Supplier stock. Never imported by the first page.
import type { Box } from '../base/box.ts'
import { rowName } from '../base/href.ts'
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { Pair, supply } from './kinds.ts'
import { standsAt } from './pairs.ts'

export const line: PageLine = {
  en: 'What suppliers have, and their price',
  vi: 'Nhà cung cấp có gì, giá nào',
}

/** The thing it was on, where the last word took it off. */
const partedFrom = (was: Pair | null, now: Pair): string | undefined => { const had = standsAt(was ?? undefined).held?.row; return had && standsAt(now).held?.row !== had ? had : undefined }
/** The same, read from the pair alone: its last word is a no. */
const offLast = (one: Pair): string | undefined => { const last = one.steps.at(-1); return last && !last.undoes && (last.to === 'refused' || last.to === 'off') ? last.row : undefined }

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
    // An agent that takes a code off a thing of ours asks first, whatever it may do by itself.
    opensUp: (was, now) => !!partedFrom(was, now),
    says: 'always',
    wall: (one, { row }) => row(one.seller),
    where: () => ({ path: 'supply/codes' }),
    told: {
      en: {
        new: 'Said which thing the code {name} is|Say which thing the code {name} is|Matched {n} codes of a supplier|Match {n} codes of a supplier',
        changed: 'Looked at the code {name} again|Look at the code {name} again|Looked at {n} codes of a supplier again|Look at {n} codes of a supplier again',
        parted: 'Parted {name}|Part {name}|Parted {n} matches|Part {n} matches',
        gone: 'Undid the match of {name}|Undo the match of {name}|Undid {n} matches|Undo {n} matches',
      },
      vi: {
        new: 'Ghép mã {name}|Ghép {n} mã nhà cung cấp',
        changed: 'Xem lại mã {name}|Xem lại {n} mã nhà cung cấp',
        parted: 'Gỡ khớp {name}|Gỡ khớp {n} mã',
        gone: 'Bỏ ghép mã {name}|Bỏ ghép {n} mã',
      },
      says: (how, was, now) => (how === 'changed' && now && partedFrom(was, now) ? 'parted' : undefined),
      about: (one, _id, here, box) => ({ name: [one.code, rowName(box as unknown as Box, offLast(one) ?? '')].filter(Boolean).join(' · '), where: rowName(box as unknown as Box, one.seller), at: one.seller, href: here ? to('supply', 'codes') : undefined }),
    },
  },
  sellAsk: {
    worth: 'any',
    reach: 'rows',
    says: 'always',
    wall: (one, { row }) => row(one.seller),
    roleOwn: (one, { own }) => own(one.by) || own(one.decidedBy),
    where: () => ({ path: 'supply/codes' }),
    told: {
      en: {
        new: 'Asked to sell {name}|Ask to sell {name}|Asked to sell {n} lines of suppliers|Ask to sell {n} lines of suppliers',
        approved: 'Agreed to sell {name}|Agree to sell {name}|Agreed to sell {n} lines of suppliers|Agree to sell {n} lines of suppliers',
        refused: 'Said no to selling {name}|Say no to selling {name}|Said no to selling {n} lines of suppliers|Say no to selling {n} lines of suppliers',
      },
      vi: {
        new: 'Xin bán {name}|Xin bán {n} dòng của nhà cung cấp',
        approved: 'Đồng ý bán {name}|Đồng ý bán {n} dòng của nhà cung cấp',
        refused: 'Không bán {name}|Không bán {n} dòng của nhà cung cấp',
      },
      about: (one, _id, here, box) => ({ name: one.name || one.code, where: rowName(box as unknown as Box, one.seller), at: one.seller, href: here ? to('supply', 'codes') : undefined }),
      says: (how, was, now) => (how === 'changed' && was?.state !== now?.state ? (now?.state === 'made' ? 'approved' : now?.state) : undefined),
    },
  },
  night: {
    worth: 'free',
    reach: 'rows',
    says: 'no',
    wall: (one, { row }) => row(one.seller),
    roleSees: (one, { sees }) => sees('pair', { id: one.id, seller: one.seller, code: '', steps: [], by: one.by, at: one.at }),
    where: () => ({ path: 'supply/codes/night' }),
    told: {
      en: {
        new: 'Prepared the codes of {name}|Prepare the codes of {name}|Prepared the codes of {n} suppliers|Prepare the codes of {n} suppliers',
        changed: 'Went through the codes of {name}|Go through the codes of {name}|Went through the codes of {n} suppliers|Go through the codes of {n} suppliers',
        gone: 'Cleared the codes of {name}|Clear the codes of {name}|Cleared the codes of {n} suppliers|Clear the codes of {n} suppliers',
      },
      vi: {
        new: 'Chuẩn bị mã của {name}|Chuẩn bị mã của {n} nhà cung cấp',
        changed: 'Xem mã của {name}|Xem mã của {n} nhà cung cấp',
        gone: 'Dọn mã của {name}|Dọn mã của {n} nhà cung cấp',
      },
      about: (one, _id, here, box) => ({ name: rowName(box as unknown as Box, one.seller) || '…', where: '', at: one.seller, href: here ? to('supply', 'codes', 'night') : undefined }),
    },
  },
}
