// origin: siso build. What each page asks of whoever runs the business and of the team, and how often. Each language comes only when the round is on.
import { useEffect, useState } from 'react'
import type { Lang } from '../base/kind.ts'

/** For the owner, and for the team. */
/** `looks`: what it is for somebody whose job may only look there, where the line for the team says to change something. */
export type Duty = readonly [you: string, team: string, looks?: string]
export type Duties = Record<string, Duty>
export type When = 'morning' | 'day' | 'evening' | 'week' | 'month' | 'need' | 'once'
/** How often an owner opens it. Whatever is not here is for when it is needed. */
export const WHEN: Readonly<Record<string, When>> = {
  home: 'morning', paper: 'morning', briefingnews: 'morning', company: 'morning', day: 'day', inbox: 'day', orders: 'day', deliver: 'day', cover: 'day', shows: 'day', studio: 'day', talk: 'day', yes: 'day', 'task-os': 'day', dept: 'day',
  till: 'evening', daily: 'evening', story: 'evening', cash: 'evening',
  calendar: 'week', customers: 'week', calls: 'week', reach: 'week', flow: 'week', checks: 'week', after: 'week', goods: 'week', stock: 'week', buying: 'week', making: 'week', money: 'week', debts: 'week', bank: 'week', marketing: 'week', posts: 'week', adverts: 'week', rota: 'week', time: 'week', numbers: 'week', deck: 'week', wins: 'week', agents: 'week', 'client-drive': 'week', stores: 'week', targets: 'week',
  profit: 'month', pay: 'month', accounts: 'month', news: 'month', found: 'month', 'post-views': 'month', retainer: 'month', revshare: 'month', repeats: 'month', partners: 'month', claims: 'month', coach: 'month', supply: 'need', xin: 'need',
  begin: 'once', whatsapp: 'once', haravan: 'once', settings: 'once', ways: 'once', rules: 'once', outside: 'once',
}
export const whenOf = (id: string): When => WHEN[id] ?? 'need'

/** For a page somebody added themselves, which nobody has written this for. */
const ANY: Record<Lang, Duty> = {
  en: ['A page of your own. Say in a line what it is for, so the team uses it the same way.', 'Look things up here, and add what is missing.'],
  vi: ['Trang riêng của bạn. Ghi một dòng trang này để làm gì, để cả nhóm dùng giống nhau.', 'Tra cứu ở đây và thêm những gì còn thiếu.'],
}
export async function dutyOf(id: string, lang: Lang): Promise<Duty> {
  const { default: all } = await (lang === 'vi' ? import('./duty-vi.ts') : import('./duty-en.ts'))
  return (all as Duties)[id] ?? ANY[lang]
}
export function useDuty(id: string, lang: Lang): Duty | undefined {
  const [had, setHad] = useState<{ of: string; duty: Duty }>(), of = `${lang}:${id}`
  useEffect(() => {
    let here = true
    void dutyOf(id, lang).then((duty) => { if (here) setHad({ of, duty }) }, () => { /* Without a line to the server the round goes on without its card. */ })
    return () => { here = false }
  }, [id, lang, of])
  return had?.of === of ? had.duty : undefined
}
