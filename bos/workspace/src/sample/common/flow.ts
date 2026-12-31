// origin: siso build. How recurring work flows at Common: four ready flows and six live cases across every state (late, waiting for yes, handed over, done today, stopped).
import { minorDigits } from '@siso-blocks/bos'
import type { Case, CaseDeed, Flow, Held, Lang } from '../../base/model.ts'
import { READY, readyFlow } from '../../flow/ready.ts'

const HOUR = 3_600_000
const say = (lang: Lang, en: string, vi: string) => (lang === 'vi' ? vi : en)

type Did = [who: string, hoursAgo: number, did: CaseDeed['did'], step: number, given?: unknown[] | string, to?: string]

export function flowOf(currency: string, lang: Lang = 'en'): Pick<Held, 'flow' | 'case'> {
  const now = Date.now()
  const ago = (hours: number) => now - hours * HOUR
  const small = minorDigits(currency) === 0
  const amt = (usd: number, vnd: number) => (small ? vnd : usd)
  const chosen = ['back', 'complaint', 'good', 'spend'] as const
  const picked = chosen.map((id) => READY.find((one) => one.id === id)!).filter(Boolean)

  const flow: Flow[] = picked.map((one, n) => ({
    ...readyFlow(one, lang),
    id: `w-${one.id}`,
    order: n + 1,
    opens: [],
    by: 'priya',
    at: ago(720),
  }))

  const assign = (id: string, step: number, who: string[]) => {
    const target = flow.find((one) => one.id === `w-${id}`)?.steps
    if (target?.[step]) target[step] = { ...target[step]!, who }
  }
  assign('back', 1, ['marcus', 'priya'])
  assign('complaint', 1, ['hana'])
  assign('complaint', 2, ['priya'])
  assign('good', 1, ['tom'])
  assign('good', 2, ['leo'])
  assign('good', 4, ['hana'])
  assign('spend', 1, ['ines'])

  const made: Case[] = []
  const add = (kind: string, name: string, by: string, begun: number, on: Case['on'] | undefined, happened: Did[]) => {
    const of = flow.find((one) => one.id === `w-${kind}`)!
    const trail = happened.map(([who, hours, did, n, given, to], i): CaseDeed => {
      const step = of.steps[n]!
      const at = ago(hours)
      return {
        id: `cd-${made.length + 1}-${i + 1}`,
        did,
        ...(did === 'stop' ? {} : { step: step.id }),
        by: who,
        at,
        ...(to ? { to } : {}),
        ...(typeof given === 'string'
          ? { why: given }
          : given
            ? { answers: Object.fromEntries(given.flatMap((value, k) => (value === undefined || !step.fill[k] ? [] : [[step.fill[k]!.id, { value, by: who, at }]]))) }
            : {}),
      }
    })
    made.push({ id: `cc-${made.length + 1}`, flow: of.id, name, steps: of.steps, ...(on ? { on } : {}), trail, by, made: ago(begun), at: trail.at(-1)?.at ?? ago(begun) })
  }

  // 1. Waiting for a yes (spend approval)
  add('spend', say(lang, 'New label printer for the copy room', 'Máy in nhãn mới cho phòng in'), 'marcus', 18, undefined, [
    ['marcus', 17, 'done', 0, [say(lang, 'Labels for orders and coffee bags smear on the old one', 'Nhãn đơn hàng và túi cà phê hay nhoè trên máy cũ'), amt(320, 7_800_000), say(lang, 'Two thermal ones checked', 'Đã xem hai mẫu in nhiệt')]],
  ])

  // 2. Late (past step SLA)
  add('complaint', say(lang, 'Lantern Foods waited for menu boards', 'Lantern Foods chờ bảng thực đơn'), 'hana', 52, { of: 'order', id: 'o-lantern' }, [
    ['hana', 51, 'done', 0, [say(lang, 'Mei Chen, by phone', 'Mei Chen, qua điện thoại'), say(lang, 'Menu boards were promised yesterday and still sit in the workshop.', 'Hẹn giao bảng thực đơn hôm qua mà vẫn còn ở xưởng.')]],
  ])

  // 3. In progress & handed over
  add('back', say(lang, 'Tideway Boats: one misspelt boat name', 'Tideway Boats: sai một chữ tên thuyền'), 'tom', 34, { of: 'order', id: 'o-tideway' }, [
    ['tom', 33, 'done', 0, [say(lang, 'Cut letters from order 1033', 'Bộ chữ cắt của đơn 1033'), say(lang, 'Wrong one', 'Giao nhầm')]],
    ['marcus', 20, 'take', 1],
    ['marcus', 8, 'hand', 1, say(lang, 'Linh is out ill; cutting the spare letter tomorrow morning.', 'Linh nghỉ ốm, sáng mai cắt lại chữ dự phòng.'), 'priya'],
  ])

  // 4. Done today
  add('back', say(lang, 'Burnt banana bread from yesterday', 'Bánh chuối cháy hôm qua'), 'hana', 19, { of: 'order', id: 'sale-9' }, [
    ['hana', 18, 'done', 0, [say(lang, 'One slice of banana bread, till receipt 1-0009', 'Một miếng bánh chuối, hoá đơn 1-0009'), say(lang, 'Broken', 'Hỏng')]],
    ['marcus', 14, 'done', 1, [say(lang, 'Not to be sold', 'Không bán được'), say(lang, 'Checked oven tray timing', 'Đã chỉnh lại thời gian nướng')]],
    ['priya', 4, 'yes', 2],
    ['hana', 1, 'done', 3, [amt(3.3, 82_000), true]],
  ])

  // 5. In progress (new product)
  add('good', say(lang, 'Pear juice, 330 ml bottle', 'Nước ép lê, chai 330 ml'), 'marcus', 64, undefined, [
    ['marcus', 63, 'done', 0, [say(lang, 'Pear juice from North Quay Drinks', 'Nước ép lê của North Quay Drinks'), amt(1.2, 29_000)]],
    ['tom', 28, 'done', 1, [amt(2.9, 72_000)]],
    ['leo', 6, 'take', 2],
  ])

  // 6. Declined & stopped
  add('spend', say(lang, 'Espresso cart for the open day', 'Xe pha cà phê cho ngày mở cửa'), 'hana', 120, undefined, [
    ['hana', 119, 'done', 0, [say(lang, 'Outdoor coffee bar in the courtyard', 'Quầy cà phê ngoài sân'), amt(1450, 35_000_000)]],
    ['ines', 96, 'no', 1, say(lang, 'Borrow a thermos table for spring; revisit next year.', 'Dùng bàn bình giữ nhiệt cho mùa xuân, năm sau tính lại.')],
    ['hana', 90, 'stop', 1, say(lang, 'Keeping the spring budget small.', 'Giữ ngân sách mùa xuân gọn nhẹ.')],
  ])

  return { flow, case: made }
}
