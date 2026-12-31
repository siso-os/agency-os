// origin: siso build. A customer who wants to be gone. Said once in plain words, what goes and what stays, before an owner does it: there
// is no way back. What they signed is named, and can be saved first. The server does the work (`server/forget.ts`).
import { useState } from 'react'
import { Check, Download } from 'lucide-react'
import { Button, ConfirmDialog, useToast } from '@siso-blocks/bos/ui'
import { useBox, useMe } from '../base/box.ts'
import { Asked, type Mention, type Table } from '../base/model.ts'
import { itemName } from '../base/href.ts'
import { words } from '../base/words.ts'
import { dayKey, dayWords } from '../fields/api.ts'
import { isOwner } from '../base/line.ts'
import { openItem, useGoes } from './use-goes.ts'
import './erase.css'

export const useEraseWords = words(
  { erase: 'Erase for good', title: 'Erase personal details for {name}?', goes: 'This removes linked conversations, private files and personal details from the records below and their history.', stays: 'Orders, invoices and payments keep their amounts, dates and payment terms under “Erased customer”. This cannot be undone.',
    copies: 'Earlier backups keep the original details until those copies are deleted.', retained: 'Earlier backups keep the original details for up to {time}.', months: '{n} months', days: '{n} days', hours: '{n} hours', years: '{n} years',
    historyOnly: 'Records with only their history cleared ({n})', hiddenMentions: 'You cannot see {n} more possible mentions. They will stay as they are.', hidden: 'You cannot see {n} additional linked records.', records: 'Linked records ({n})', done: 'Personal details erased', later: 'The database file will be cleaned when the shop is quiet.', maybe: 'Showing {shown} of {many} possible mentions. These stay unless you clear a field yourself.', take: 'Take it out here', field: 'This clears the entire field and its history immediately.', removed: 'Field cleared', waits: 'Waiting for approval',
    signed: 'Save these {n} papers before erasing.', signedOne: 'Save this paper before erasing.', more: 'You cannot see {n} more. Ask the sender to save them first.', save: 'Save papers', saveOne: 'Save paper', saved: 'Saved in one file', file: 'Papers for {name}' },
  { erase: 'Xoá vĩnh viễn', title: 'Xoá thông tin cá nhân của {name}?', goes: 'Các cuộc trò chuyện, tệp riêng và thông tin cá nhân trong những mục liên kết dưới đây cùng lịch sử của chúng sẽ bị xoá.', stays: 'Đơn hàng, hoá đơn và khoản thanh toán vẫn giữ nguyên số tiền, ngày và điều khoản thanh toán dưới tên “Khách đã xoá”. Không thể hoàn tác.',
    copies: 'Bản sao lưu cũ vẫn chứa thông tin gốc cho đến khi bản sao bị xoá.', retained: 'Bản sao lưu cũ vẫn chứa thông tin gốc trong tối đa {time}.', months: '{n} tháng', days: '{n} ngày', hours: '{n} giờ', years: '{n} năm',
    historyOnly: 'Có {n} mục từng liên kết với khách này. Chỉ lịch sử của các mục đó sẽ thay đổi.', hiddenMentions: 'Có thêm {n} chỗ có thể nhắc đến khách này mà bạn không có quyền xem. Nội dung ở đó sẽ được giữ nguyên.', hidden: 'Bạn không có quyền xem {n} mục liên kết khác.', records: 'Mục liên kết ({n})', done: 'Đã xoá thông tin cá nhân', later: 'Tệp dữ liệu sẽ được dọn khi cửa hàng ít việc.', maybe: 'Đang hiện {shown} trong số {many} chỗ có thể nhắc đến khách này. Mỗi trường vẫn được giữ cho đến khi bạn tự xoá.', take: 'Xoá ở đây', field: 'Toàn bộ nội dung trường này và lịch sử của nó sẽ bị xoá ngay.', removed: 'Đã xoá nội dung trường', waits: 'Đang chờ duyệt',
    signed: 'Hãy lưu {n} giấy tờ này trước khi xoá.', signedOne: 'Hãy lưu giấy tờ này trước khi xoá.', more: 'Bạn không có quyền xem {n} giấy tờ khác. Hãy nhờ người gửi lưu lại trước.', save: 'Lưu giấy tờ', saveOne: 'Lưu giấy tờ', saved: 'Đã lưu vào một tệp', file: 'Giấy tờ của {name}' },
)
/** A table of people from outside: it has a field for a number or an address. */
export const holdsPeople = (table: Table) => table.fields.some((one) => one.type === 'phone' || one.type === 'email')
/** Only for whoever runs the business, and only where a server keeps it. */
export function useMayErase(): boolean { const { source } = useBox(), me = useMe(); return !!source.forget && isOwner(me) }
export function EraseDialog({ of, id, name, open, onOpen, onDone }: { of: 'row' | 'thread'; id: string; name: string; open: boolean; onOpen: (open: boolean) => void; onDone: () => void }) {
  const box = useBox(), { source } = box, t = useEraseWords(), { toast } = useToast(), [saved, setSaved] = useState(false), [again, setAgain] = useState(0)
  const goes = useGoes(of, id, open, (error) => { toast({ type: 'error', title: error instanceof Error ? error.message : String(error) }); onOpen(false) }, again), all = goes ? goes.papers.length + goes.more : 0
  const time = goes?.retention?.match(/^(\d+)([hdmy])$/)
  const unit = time && ({ h: t.hours, d: t.days, m: t.months, y: t.years } as Record<string, string>)[time[2]!]
  const copies = unit && time ? t.retained.replace('{time}', unit.replace('{n}', time[1]!)) : t.copies
  const take = async (one: Mention) => {
    try { await source.forget!(of, id, all, goes!.is, one); toast({ type: 'success', title: t.removed }) }
    catch (error) { toast({ type: 'error', title: error instanceof Error ? error.message : String(error) }) }
    finally { setSaved(false); setAgain(n => n + 1) }
  }
  const erase = async () => {
    if (goes?.papers.length && !saved) throw new Error(all === 1 ? t.signedOne : t.signed.replace('{n}', String(all)))
    try { const { later } = await source.forget!(of, id, all, goes!.is); toast({ type: 'success', title: t.done, description: later ? t.later : undefined }); onDone() }
    catch (error) {
      // Something about them is another way now: the question is put again, with what there is.
      if (!(error instanceof Asked)) { toast({ type: 'error', title: error instanceof Error ? error.message : String(error) }); setSaved(false); setAgain((n) => n + 1); throw error }
      toast({ type: 'info', title: t.waits, description: error.message })
    }
  }
  const save = async () => { const { saveSigned } = await import('../print/here.ts'); await saveSigned(box, goes!.papers, t.file.replace('{name}', name)); setSaved(true) }
  return <ConfirmDialog open={open && !!goes} onOpenChange={(next) => { onOpen(next); setSaved(false) }} variant="danger" title={t.title.replace('{name}', name)} description={<>{t.goes}<br /><br />{t.stays}<br /><br />{copies}</>} confirmLabel={t.erase} onConfirm={erase}>
    {goes?.list?.length ? <details className="ws-erase"><summary>{t.records.replace('{n}', String(goes.list.length))}</summary>
      <ul>{goes.list.map(key => { const [kind, item] = key.split('/'); return <li key={key}>{itemName(box)(kind!, item!)}<small>{key}</small></li> })}</ul>
    </details> : null}
    {goes?.hidden ? <p>{t.hidden.replace('{n}', String(goes.hidden))}</p> : null}
    {goes?.historyOnly ? <p>{t.historyOnly.replace('{n}', String(goes.historyOnly))}</p> : null}
    {goes?.hiddenMentions ? <p>{t.hiddenMentions.replace('{n}', String(goes.hiddenMentions))}</p> : null}
    {goes?.maybe ? <div className="ws-erase">
      <p>{t.maybe.replace('{shown}', String(goes.mentions?.length ?? 0)).replace('{many}', String(goes.maybe))} {t.field}</p>
      <ul>{goes.mentions?.map(one => <li key={[one.kind, one.id, one.field].join('/')}>
        <a href={openItem(box, one)} target="_blank" rel="noopener noreferrer">{one.text}</a>
        <small>{one.field}</small><Button type="button" variant="outline" onClick={() => void take(one)}>{t.take}</Button>
      </li>)}</ul>
    </div> : null}
    {goes && all ? <div className="ws-erase">
      <p><b>{all === 1 ? t.signedOne : t.signed.replace('{n}', String(all))}</b></p>
      {goes.papers.length ? <ul tabIndex={goes.papers.length > 6 ? 0 : undefined}>{goes.papers.map((one, n) => <li key={n}><span>{one.title}</span><small>{one.name}, {dayWords(dayKey(one.at))}</small></li>)}</ul> : null}
      {goes.more ? <p>{t.more.replace('{n}', String(goes.more))}</p> : null}
      {goes.papers.length ? <Button type="button" variant="outline" onClick={() => void save()}>{saved ? <Check aria-hidden="true" /> : <Download aria-hidden="true" />}<span role="status">{saved ? t.saved : goes.papers.length === 1 ? t.saveOne : t.save}</span></Button> : null}
    </div> : null}
  </ConfirmDialog>
}
