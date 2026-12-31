// origin: siso build. How far a claim is and how far a visit is, in one word and its colour. A file of its own: a chat says it too, and that is there from the first page on.
import type { Tone, ClaimState, ErrandState, Lang } from '../base/model.ts'

type Both = [en: string, vi: string]
const pick = (lang: Lang, both: Both) => both[lang === 'vi' ? 1 : 0]
const CLAIM: Record<ClaimState, [Both, Tone]> = { asked: [['Told us', 'Khách báo'], 'warn'], in: [['Taken in', 'Đã nhận'], 'action'], seen: [['Looked at', 'Đã xem'], 'action'], parts: [['Waiting for parts', 'Chờ linh kiện'], 'warn'], ready: [['Ready', 'Đã xong'], 'ok'], back: [['Given back', 'Đã trả khách'], 'neutral'], off: [['Called off', 'Đã huỷ'], 'neutral'] }
export const claimSays = (lang: Lang, state: ClaimState) => ({ label: pick(lang, CLAIM[state][0]), tone: CLAIM[state][1] })
const VISIT: Record<ErrandState, [Both, Tone]> = { open: [['Planned', 'Đã hẹn'], 'info'], going: [['On the way', 'Đang đi'], 'action'], there: [['There', 'Đang làm'], 'action'], done: [['Done', 'Xong'], 'ok'], missed: [['Nobody was there', 'Không gặp'], 'crit'], off: [['Called off', 'Đã huỷ'], 'neutral'] }
export const visitSays = (lang: Lang, state: ErrandState) => ({ label: pick(lang, VISIT[state][0]), tone: VISIT[state][1] })
