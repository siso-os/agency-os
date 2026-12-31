// origin: siso build. Money asks waiting for the current user.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import { nextDay } from '../base/need.ts'
import { to } from '../base/words.ts'
import { sayNo } from '../cash/runs.ts'
import { worthOf } from '../chat/worth.ts'
import type { Ask } from '../modules.tsx'
import { above, answers, isOwner, payOf } from '../base/line.ts'
import { agreeBill, agreed, askedSum, askedWith, paysFor } from './agree.ts'
import { dayAt } from '../fields/values.ts'
import { dueSays } from './due-says.ts'
import type { Bill } from './kinds.ts'
import { billSum, inDays, minor, open } from './sums.ts'

export function moneyAsks(box: Box, lang: Lang): Ask[] {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en)
  const today = inDays(0), soon = inDays(3), owner = isOwner(box.one('person', box.me))
  const sum = (one: Bill) => `${one.who} ${minor(billSum(one).all, one.currency)}`
  const question = (one: Bill, all: Bill[]): Ask => ({
    id: one.id,
    whole: all.map((each) => ['bill', each]),
    worth: worthOf(box, all.map((each) => ({ of: 'bill', was: null, now: each }))),
    at: Date.parse(one.sent),
    // The whole of the day it has to be paid by, the first of them where one answer pays several.
    until: nextDay(dayAt(all.map((each) => each.due).sort()[0])) - 1,
    by: one.by,
    title: `${t('Pay', 'Trả')} ${all.length === 1 ? sum(one) : `${all.length} ${t('suppliers', 'nhà cung cấp')} ${minor(askedSum(all), one.currency)}`}`,
    line: dueSays(all, lang),
    href: all.length === 1 ? to('money', one.id) : to('cash', 'pay', one.run!),
    yes: { label: t('Yes', 'Duyệt'), run: () => agreeBill(box, one, t('agreed your bill', 'đã duyệt khoản chi của bạn')) },
    refuse: (why) => { sayNo(box, one.run ?? one.id, why, `${t('said no to your bill', 'chưa duyệt khoản chi của bạn')}: ${why}`) },
  })
  return box.all('bill').filter((one) => one.way === 'out' && open(one) && !one.amountHidden).flatMap((one): Ask[] => (agreed(box, one)
    // Whoever wrote it down pays it; when nobody is above them, any owner sees it too.
    ? one.due <= soon && (paysFor(box, one) === box.me || (owner && !above(box, one.by).length)) ? [{ id: one.id, need: one.due < today ? 'late' : one.due === today ? 'money' : 'rest', at: Date.parse(one.due), title: `${t('Pay', 'Trả')} ${sum(one)}`, line: dueSays([one], lang), href: to('money', one.id) }] : []
    // Those of one payment run are one question, with one answer, and it stands at the first of them.
    : answers(box, one.by, payOf(one, box)).includes(box.me) && askedWith(box, one)[0] === one && !askedWith(box, one).some(b => b.amountHidden) ? [question(one, askedWith(box, one))] : []))
}
