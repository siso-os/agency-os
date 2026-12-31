// origin: siso build. A file somebody wants to send: what kind it is, and in words why it cannot be taken. Some phones and older computers give a
// file no kind at all; then its name says it. The same for a page and for the server. Pure.
import { FILE_BYTES, TAKEN } from './answer.ts'

const BY_NAME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', heic: 'image/heic', heif: 'image/heic', pdf: 'application/pdf', zip: 'application/zip', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet', txt: 'text/plain', csv: 'text/csv', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' }
/** What it says it is, and when it says nothing, what its name says. */
export function typeFor({ name, type }: { name: string; type: string }): string {
  const said = type.split(';')[0]!.trim().toLowerCase()
  return said && said !== 'application/octet-stream' ? said : BY_NAME[/\.([a-z0-9]{2,5})$/i.exec(name.trim())?.[1]?.toLowerCase() ?? ''] ?? said
}
export type NotTaken = 'big' | 'kind' | 'many'
export const whyNot = (file: { name: string; type: string; size: number }, had: number, most: number): NotTaken | null => (file.size > FILE_BYTES ? 'big' : !TAKEN.test(typeFor(file)) ? 'kind' : had >= most ? 'many' : null)
/** Each by its name, why, and what to do. `name` is what they called it themselves, so it is said to them and never kept. */
export function saysNot(all: { name: string; why: NotTaken }[], most: number, vi: boolean): string {
  const t = (en: string, viet: string) => (vi ? viet : en), mb = Math.floor(FILE_BYTES / 1_000_000)
  const why = { big: t(`is larger than ${mb} MB. Send a smaller one, or a link to it`, `lớn hơn ${mb} MB. Hãy gửi tệp nhỏ hơn hoặc gửi liên kết`), kind: t('is a kind we cannot open. Send it as a picture, a PDF or an office file', 'là loại chúng tôi không mở được. Hãy gửi dạng ảnh, PDF hoặc tệp văn phòng'), many: t(`is one too many. ${most} go at one time`, `là quá số lượng. Mỗi lần gửi được ${most} tệp`) }
  const some = all.slice(0, 3).map((one) => `“${one.name.length > 40 ? `${one.name.slice(0, 37)}…` : one.name}” ${why[one.why]}.`)
  return [...some, ...(all.length > 3 ? [t(`And ${all.length - 3} more.`, `Và ${all.length - 3} tệp nữa.`)] : []), t('Nothing was sent yet.', 'Chưa có gì được gửi.')].join(' ')
}
