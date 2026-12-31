// origin: own build. The ready lists of News: subjects in English and from Vietnam, each with sources that hand out RSS or Atom to anybody, no key. Every
// one answered our server on 2026-12-30. A source that turns our server away is not here: we say who we are and do not pretend to be a browser.
import { fold } from '../base/fold.ts'
import type { NewsPick } from './kinds.ts'

export type ListOf = 'en' | 'vi'
export interface Subject { id: string; list: ListOf; en: string; vi: string }
export interface Source { id: string; subject: string; name: string; url: string; /** Minutes from UTC, where a feed writes its times without saying which. */ zone?: number }

const subject = (list: ListOf) => ([id, en, vi]: [string, string, string]): Subject => ({ id: `${list}-${id}`, list, en, vi })
export const SUBJECTS: Subject[] = [
  ...([['business', 'Business', 'Kinh doanh'], ['money', 'Markets', 'Thị trường'], ['shops', 'Shops and retail', 'Bán lẻ'], ['food', 'Food and restaurants', 'Ẩm thực, nhà hàng'], ['marketing', 'Marketing', 'Tiếp thị'], ['tech', 'Technology', 'Công nghệ'], ['property', 'Property', 'Bất động sản'], ['travel', 'Travel', 'Du lịch'], ['health', 'Health', 'Sức khoẻ'], ['world', 'World', 'Thế giới'], ['vietnam', 'Vietnam in English', 'Việt Nam (tiếng Anh)']] as [string, string, string][]).map(subject('en')),
  ...([['business', 'Business', 'Kinh doanh'], ['money', 'Markets', 'Chứng khoán'], ['today', 'Current affairs', 'Thời sự'], ['law', 'Law', 'Pháp luật'], ['tech', 'Technology', 'Công nghệ'], ['property', 'Property', 'Bất động sản'], ['travel', 'Travel', 'Du lịch'], ['health', 'Health', 'Sức khoẻ'], ['world', 'World', 'Thế giới']] as [string, string, string][]).map(subject('vi')),
]
/** Feeds of their own stand under this one. */
export const OWN_SUBJECT = 'own'
const VN = 420, bbc = (at: string) => `https://feeds.bbci.co.uk/news/${at}/rss.xml`, cnbc = (n: number) => `https://www.cnbc.com/id/${n}/device/rss/rss.html`, dive = (of: string) => `https://www.${of}dive.com/feeds/news/`
const vne = (at: string) => `https://vnexpress.net/rss/${at}.rss`, tt = (at: string) => `https://tuoitre.vn/rss/${at}.rss`, tn = (at: string) => `https://thanhnien.vn/rss/${at}.rss`
const from = (of: string, ...all: [name: string, url: string, zone?: number][]): Source[] => all.map(([name, url, zone]) => ({ id: `${of}-${fold(name).replace(/[^a-z\d]/g, '')}`, subject: of, name, url, ...(zone === undefined ? {} : { zone }) }))
export const SOURCES: Source[] = [
  ...from('en-business', ['BBC News', bbc('business')], ['NPR', 'https://feeds.npr.org/1006/rss.xml']),
  ...from('en-money', ['CNBC', cnbc(10000664)]),
  ...from('en-shops', ['Retail Dive', dive('retail')], ['CNBC', cnbc(10000116)]),
  ...from('en-food', ['Restaurant Dive', dive('restaurant')], ['Eater', 'https://www.eater.com/rss/index.xml'], ['Food Dive', dive('food')]),
  ...from('en-marketing', ['Marketing Dive', dive('marketing')], ['Digiday', 'https://digiday.com/feed/'], ['Search Engine Journal', 'https://www.searchenginejournal.com/feed/']),
  ...from('en-tech', ['BBC News', bbc('technology')], ['TechCrunch', 'https://techcrunch.com/feed/'], ['The Verge', 'https://www.theverge.com/rss/index.xml'], ['Ars Technica', 'https://feeds.arstechnica.com/arstechnica/index']),
  ...from('en-property', ['CNBC', cnbc(10000115)]),
  ...from('en-travel', ['Skift', 'https://skift.com/feed/'], ['BBC Travel', 'https://www.bbc.com/travel/feed.rss']),
  ...from('en-health', ['BBC News', bbc('health')], ['NPR', 'https://feeds.npr.org/1128/rss.xml']),
  ...from('en-world', ['BBC News', bbc('world')], ['Al Jazeera', 'https://www.aljazeera.com/xml/rss/all.xml']),
  ...from('en-vietnam', ['VnExpress International', 'https://e.vnexpress.net/rss/news.rss']),
  ...from('vi-business', ['VnExpress', vne('kinh-doanh')], ['Tuổi Trẻ', tt('kinh-doanh'), VN], ['Thanh Niên', tn('kinh-te')], ['Dân trí', 'https://dantri.com.vn/rss/kinh-doanh.rss']),
  ...from('vi-money', ['CafeF', 'https://cafef.vn/thi-truong-chung-khoan.rss']),
  ...from('vi-today', ['VnExpress', vne('thoi-su')], ['Tuổi Trẻ', tt('thoi-su'), VN], ['Thanh Niên', tn('thoi-su')]),
  ...from('vi-law', ['VnExpress', vne('phap-luat')], ['Tuổi Trẻ', tt('phap-luat'), VN], ['Dân trí', 'https://dantri.com.vn/rss/phap-luat.rss']),
  ...from('vi-tech', ['VnExpress', vne('khoa-hoc-cong-nghe')], ['Tuổi Trẻ', tt('nhip-song-so'), VN], ['Thanh Niên', tn('cong-nghe')]),
  ...from('vi-property', ['VnExpress', vne('bat-dong-san')], ['CafeF', 'https://cafef.vn/bat-dong-san.rss'], ['Dân trí', 'https://dantri.com.vn/rss/bat-dong-san.rss']),
  ...from('vi-travel', ['VnExpress', vne('du-lich')], ['Tuổi Trẻ', tt('du-lich'), VN], ['Thanh Niên', tn('du-lich')]),
  ...from('vi-health', ['VnExpress', vne('suc-khoe')], ['Tuổi Trẻ', tt('suc-khoe'), VN], ['Thanh Niên', tn('suc-khoe')]),
  ...from('vi-world', ['VnExpress', vne('the-gioi')], ['Tuổi Trẻ', tt('the-gioi'), VN], ['Thanh Niên', tn('the-gioi')]),
]
export const MOST_OWN = 12

/** The address of a feed as somebody typed it: https, a name with a dot, no port and no password in it. Where that name leads is looked at by the server. */
export function feedAddress(said: string): string | null {
  const text = said.trim()
  if (!text || text.length > 1000) return null
  try {
    const at = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`)
    return at.protocol === 'https:' && !at.port && !at.username && !at.password && /[^.]\.[a-z\d-]{2,}$/i.test(at.hostname) && !/^[\d.]+$/.test(at.hostname) ? at.href : null
  } catch { return null }
}
export const hostOf = (url: string): string => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url } }
/** The sources of the subjects that are picked, and their own. */
export const sourcesOf = (pick: NewsPick | undefined): Source[] => (pick ? [...SOURCES.filter((one) => pick.picks.includes(one.subject)), ...pick.own.map((one) => ({ id: one.id, subject: OWN_SUBJECT, name: one.name ?? hostOf(one.url), url: one.url }))] : [])
export const sourcesOn = (pick: NewsPick | undefined): Source[] => sourcesOf(pick).filter((one) => !pick!.off.includes(one.id))
/** Something is picked, so there is a page to fill. */
export const isPicked = (pick: NewsPick | undefined): pick is NewsPick => !!pick && (pick.picks.length > 0 || pick.own.length > 0)
export const subjectName = (id: string, lang: string): string => { const one = SUBJECTS.find((each) => each.id === id); return one ? (lang === 'vi' ? one.vi : one.en) : lang === 'vi' ? 'Nguồn của bạn' : 'Your own feeds' }

/** Why a choice cannot be kept, or null. The server asks this of whatever a page sends. */
export function wrongPick(one: NewsPick): 'unfit' | null {
  const words = (all: unknown, most: number): all is string[] => Array.isArray(all) && all.length <= most && all.every((each) => typeof each === 'string' && each.length <= 80)
  return one.id === 'house' && words(one.picks, 60) && one.picks.every((id) => SUBJECTS.some((each) => each.id === id)) && words(one.off, 200) && Array.isArray(one.own) && one.own.length <= MOST_OWN
    && new Set(one.own.map((each) => each?.id)).size === one.own.length
    && one.own.every((each) => !!each && typeof each.id === 'string' && /^own-[\w-]{4,40}$/.test(each.id) && typeof each.url === 'string' && feedAddress(each.url) === each.url && (each.name === undefined || (typeof each.name === 'string' && each.name.length <= 60)))
    && (one.ask === undefined || Number.isFinite(one.ask)) ? null : 'unfit'
}
