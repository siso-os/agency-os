// origin: siso build. The words a job is told with on more than one page: what shows that it is done, and how much of that is there.
import { words } from '../base/words.ts'

export const useTerms = words(
  { seen: 'Done and seen', says: 'Says it is done', words: 'An answer', thing: 'Something you can open', file: 'A picture or a file', person: 'Somebody looks at it', back: 'Take back all of it', gone: 'All of it is taken back', left: 'Taken back, except what went out or somebody has changed since' },
  { seen: 'Đã xong, có bằng chứng', says: 'Trợ lý nói là xong', words: 'Một câu trả lời', thing: 'Một thứ mở ra xem được', file: 'Hình hoặc tệp', person: 'Có người xem lại', back: 'Rút lại tất cả', gone: 'Đã rút lại tất cả', left: 'Đã rút lại, trừ những gì đã gửi đi hoặc có người đã sửa' },
)
