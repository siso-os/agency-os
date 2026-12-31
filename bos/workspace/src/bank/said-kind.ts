// origin: siso build. Words, history, worth, walls and role rules for Bank. Never imported by the first page.
import { short } from '../base/cut.ts'
import { to } from '../base/kind.ts'
import type { House } from '../base/model.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { bank } from './kind.ts'

const habitSays = (one: { words: string; heap: string }, lang: 'en' | 'vi') =>
  (lang === 'vi' ? `Luôn ghi ${one.words} vào ${one.heap}` : `Always book ${one.words} to ${one.heap}`)

export const line: PageLine = {
  en: 'The statement beside your bills',
  vi: 'Sao kê cạnh hoá đơn',
}

export const said: SaidFor<typeof bank> = {
  account: {
    worth: 'any',
    reach: 'rows',
    says: 'no',
    wall: 'open',
    // A bank account is nobody's own: whoever sees only their bills sees none of it.
    roleOwn: () => false,
    where: () => ({ path: 'money/bank' }),
    told: {
      en: {
        new: 'Added the bank account {name}|Add the bank account {name}|Added {n} bank accounts|Add {n} bank accounts',
        changed: 'Changed the bank account {name}|Change the bank account {name}|Changed {n} bank accounts|Change {n} bank accounts',
      },
      vi: {
        new: 'Thêm tài khoản {name}|Thêm {n} tài khoản ngân hàng',
        changed: 'Sửa tài khoản {name}|Sửa {n} tài khoản ngân hàng',
      },
      about: (one, _id, here) => ({ name: one.name, where: '', at: '', href: here ? to('money', 'bank', 'lines') : undefined }),
    },
  },
  statement: {
    worth: 'any',
    reach: 'rows',
    says: 'no',
    wall: 'open',
    roleOwn: () => false,
    where: () => ({ path: 'money/bank' }),
    told: {
      en: {
        new: 'Brought in the statement {name}|Bring in the statement {name}|Brought in {n} statements|Bring in {n} statements',
        gone: 'Took out the statement {name}|Take out the statement {name}|Took out {n} statements|Take out {n} statements',
      },
      vi: {
        new: 'Nhập sao kê {name}|Nhập {n} sao kê',
        gone: 'Bỏ sao kê {name}|Bỏ {n} sao kê',
      },
      about: (one, _id, here) => ({ name: one.name, where: '', at: '', href: here ? to('money', 'bank', 'lines') : undefined }),
    },
  },
  entry: {
    worth: 'any',
    reach: 'rows',
    // Whose money it was, a person says.
    opensUp: (_was, now) => !!now.did,
    says: 'no',
    // The bank writes a name as it likes; what was booked for the line says it for certain.
    wall: (one, { thing, says }) =>
      [one.did, ...(one.was ?? [])].some((did) => did?.acts.some((act) => thing(act.do, act.id)))
      || says(`${one.who ?? ''} ${one.words}`),
    roleOwn: () => false,
    where: (id) => ({ path: `money/bank/line/${id}`, of: 'entry', item: id }),
    told: {
      en: {
        new: 'Brought in a line of the bank, {name}|Bring in a line of the bank, {name}|Brought in {n} lines of the bank|Bring in {n} lines of the bank',
        gone: 'Took out a line of the bank, {name}|Take out a line of the bank, {name}|Took out {n} lines of the bank|Take out {n} lines of the bank',
        booked: 'Booked {name}: {where}|Book {name}: {where}|Booked {n} lines of the bank|Book {n} lines of the bank',
        changed: 'Took back what {name} was booked as|Take back what {name} was booked as|Took back {n} lines of the bank|Take back {n} lines of the bank',
      },
      vi: {
        new: 'Nhập một dòng sao kê, {name}|Nhập {n} dòng sao kê',
        gone: 'Bỏ một dòng sao kê, {name}|Bỏ {n} dòng sao kê',
        booked: 'Ghi {name}: {where}|Ghi {n} dòng sao kê',
        changed: 'Gỡ khoản đã ghi của {name}|Gỡ {n} dòng sao kê đã ghi',
      },
      about: (one, id, here) => ({ name: short(one.who || one.words, 60) || one.on, where: '', at: '', href: here ? to('money', 'bank', 'line', id) : undefined }),
      says: (how, _was, now) => (how !== 'gone' && now?.did ? 'booked' : undefined),
    },
  },
  habit: {
    worth: 'any',
    reach: 'money',
    says: 'no',
    wall: 'open',
    roleOwn: () => false,
    where: () => ({ path: 'money/bank/rules' }),
    told: {
      en: {
        new: 'Made a rule: {name}|Make a rule: {name}|Made {n} rules for the bank|Make {n} rules for the bank',
        changed: 'Changed a rule: {name}|Change a rule: {name}|Changed {n} rules for the bank|Change {n} rules for the bank',
        gone: 'Took away a rule: {name}|Take away a rule: {name}|Took away {n} rules for the bank|Take away {n} rules for the bank',
      },
      vi: {
        new: 'Tạo quy tắc: {name}|Tạo {n} quy tắc sao kê',
        changed: 'Sửa quy tắc: {name}|Sửa {n} quy tắc sao kê',
        gone: 'Bỏ quy tắc: {name}|Bỏ {n} quy tắc sao kê',
      },
      about: (one, _id, here, box) => ({ name: habitSays(one, (box.one('house', 'house') as House | undefined)?.lang ?? 'en'), where: '', at: '', href: here ? to('money', 'bank', 'rules') : undefined }),
    },
  },
}
