// origin: own build. News for a made-up business to look around in. Every story and every source here is made up, says "Sample" where it stands, and leads nowhere.
import type { Held } from '../base/model.ts'
import type { NewsStory } from './kinds.ts'
import { SUBJECTS } from './list.ts'

type Line = [from: string, en: string, vi: string, enText: string, viText: string]
const HOUR = 3_600_000
const LINES: Record<string, Line[]> = {
  business: [['Lantern Gazette', 'Small firms in Sampleton say spring orders look steady', 'Doanh nghiệp nhỏ ở Phố Mẫu nói đơn hàng mùa xuân ổn định', 'A made-up story, so you can see where a real one would stand.', 'Tin dựng sẵn để bạn thấy tin thật sẽ nằm ở đâu.'], ['The Paper Courier', 'Harbour street market opens a second morning', 'Chợ Bến Mẫu mở thêm một buổi sáng', 'Traders there asked for it for years, in this made-up town.', 'Tiểu thương đã đề nghị nhiều năm, ở thị trấn dựng sẵn này.']],
  tech: [['Tin Kettle Weekly', 'A made-up phone maker promises a battery that lasts the weekend', 'Hãng điện thoại tưởng tượng hứa pin dùng hết cuối tuần', 'Nobody has seen it, because it does not exist.', 'Chưa ai thấy, vì nó không có thật.']],
  marketing: [['The Paper Courier', 'Shops in Sampleton swap posters for a shared newsletter', 'Cửa hàng ở Phố Mẫu đổi áp phích lấy bản tin chung', 'Twelve invented shops now write one letter together.', 'Mười hai cửa hàng tưởng tượng cùng viết một lá thư.']],
}
const REST = (en: string, vi: string): Line[] => [['Lantern Gazette', `${en}: this is where the day’s stories stand`, `${vi}: tin trong ngày sẽ nằm ở đây`, 'A sample. With a server, real stories come from the sources of this subject.', 'Tin mẫu. Khi có máy chủ, tin thật đến từ các nguồn của chủ đề này.']]
export function newsSample(now: number, lang: 'en' | 'vi', by: string): Pick<Held, 'newspick' | 'newsstory'> {
  let n = 0
  return {
    newspick: [{ id: 'house', picks: [`${lang}-business`, `${lang}-tech`, 'en-marketing'], off: [], own: [], sample: true, by, at: now }],
    newsstory: SUBJECTS.flatMap((subject) => (LINES[subject.id.slice(3)] ?? REST(subject.en, subject.vi)).map(([from, en, vi, enText, viText], i): NewsStory => ({ id: `sample-${subject.id}-${i}`, source: 'sample', subject: subject.id, from, head: lang === 'vi' ? vi : en, text: lang === 'vi' ? viText : enText, at: now - HOUR * (1 + (n++ % 9)), got: now, sample: true }))),
  }
}
