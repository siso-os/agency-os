// origin: siso build. Selling-platform statements stored in the box beside bank statements: shows matched, held, and released
// statements in the same clean layout as Proof, lets owners bring a CSV (quotes, semicolons, both decimal marks, BOM), and
// lets a named person release a held difference with a written reason.
import { useState } from 'react'
import { Check, FileUp } from 'lucide-react'
import { Button, Field, Input, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { Drawer } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { newId, type Statement } from '../base/model.ts'
import { words } from '../base/words.ts'
import { dayWords } from '../fields/values.ts'
import { holdText, parsePlatformCsv, reconcileStatement, releaseHold } from './statement.ts'

const useS = words(
  {
    title: 'Statements of the shops you sell in',
    bring: 'Bring in a CSV',
    source: 'Platform name',
    sourceDefault: 'Marketplace',
    counted: 'What we counted ourselves',
    dayOk: 'Its days begin when ours do',
    save: 'Save statement',
    primary: 'Statement says',
    countedLabel: 'We counted',
    diff: 'Difference',
    others: 'Also on it',
    unknown: 'We do not know what this is',
    byDay: 'Day by day',
    pendingTz: 'Say first whether its days begin when ours do',
    matches: 'Matches',
    countedMore: 'We counted {n} more',
    statedMore: 'It says {n} more',
    releaseTitle: 'It waits, because the two do not agree',
    releaseNote: 'Why it may be paid',
    release: 'Let it be paid',
    released: '{who} let it be paid',
    none: 'No statements yet.',
    badCsv: 'Could not read statement: {why}',
    saved: 'Statement saved',
    close: 'Close',
    a_private: 'Private',
    a_refund: 'Refunds',
    a_fee: 'Fees',
    a_other: 'Other',
    d_private: 'Not among the sales above',
    d_refund: 'Taken off what they pay you',
    d_fee: 'Platform fee',
    allGood: 'It says what we counted.',
  },
  {
    title: 'Sao kê nền tảng bán',
    bring: 'Nhập tệp CSV',
    source: 'Tên nền tảng',
    sourceDefault: 'Sàn bán hàng',
    counted: 'Số chúng ta tự đếm',
    dayOk: 'Ngày của họ bắt đầu cùng giờ với mình',
    save: 'Lưu sao kê',
    primary: 'Sao kê ghi',
    countedLabel: 'Hệ thống đếm',
    diff: 'Chênh lệch',
    others: 'Các khoản khác trên sao kê',
    unknown: 'Chưa rõ đây là khoản gì',
    byDay: 'Từng ngày',
    pendingTz: 'Hãy cho biết ngày của họ có bắt đầu cùng giờ không',
    matches: 'Khớp nhau',
    countedMore: 'Hệ thống đếm nhiều hơn {n}',
    statedMore: 'Sao kê nhiều hơn {n}',
    releaseTitle: 'Đang chờ, vì hai bên chưa khớp',
    releaseNote: 'Lý do được phép trả',
    release: 'Cho trả',
    released: '{who} đã cho trả',
    none: 'Chưa có sao kê nền tảng nào.',
    badCsv: 'Không đọc được sao kê: {why}',
    saved: 'Đã lưu sao kê',
    close: 'Đóng',
    a_private: 'Riêng',
    a_refund: 'Hoàn tiền',
    a_fee: 'Phí',
    a_other: 'Khác',
    d_private: 'Tách riêng khỏi doanh thu chính',
    d_refund: 'Trừ khỏi khoản chi trả',
    d_fee: 'Phí nền tảng',
    allGood: 'Sao kê khớp với số đã đếm.',
  },
)

export function StatementPanel() {
  const s = useS(), box = useBox(), { lang } = useHouse(), people = usePeople(), { toast } = useToast()
  const statements = useAll('statement').filter((one) => !!one.platform).sort((a, z) => z.at - a.at)
  const [pickedId, setPickedId] = useState<string>()
  const [openAdd, setOpenAdd] = useState(false)
  const [source, setSource] = useState(s.sourceDefault)
  const [csv, setCsv] = useState('')
  const [countedText, setCountedText] = useState('0')
  const [verified, setVerified] = useState(true)
  const [error, setError] = useState<string>()
  const [note, setNote] = useState('')

  const active: Statement | undefined = statements.find((one) => one.id === pickedId) ?? statements[0]
  const plat = active?.platform
  const recon = plat ? reconcileStatement({
    source: plat.source,
    dayVerified: plat.dayVerified,
    stated: plat.stated.map((one) => ({ ...one, kinds: one.kinds as Record<string, number> })),
    countedByDay: plat.countedByDay,
    ...(plat.credit ? { credit: plat.credit } : {}),
  }) : undefined

  const readFiles = async (list: FileList | null) => {
    const file = list?.[0]; if (!file) return
    const text = await file.text()
    setCsv(text)
    if (!source.trim() || source === s.sourceDefault) setSource(file.name.replace(/\.\w+$/, ''))
    setError(undefined)
    setOpenAdd(true)
  }

  const saveStatement = () => {
    const out = parsePlatformCsv(csv)
    if (!out.ok) { setError(s.badCsv.replace('{why}', out.why)); return }
    const days = out.days.map((one) => one.day).sort()
    const from = days[0]!, until = days.at(-1)!
    const countedNum = Math.round(Number(countedText))
    const countedByDay = Number.isFinite(countedNum) && countedNum > 0 ? { [from]: countedNum } : {}
    const id = newId(), account = box.all('account')[0]?.id ?? 'platform'
    const record: Statement = {
      id,
      account,
      name: source.trim() || s.sourceDefault,
      format: 'csv',
      from,
      until,
      many: out.days.length,
      twice: 0,
      by: box.me,
      at: Date.now(),
      platform: {
        source: source.trim() || s.sourceDefault,
        dayVerified: verified,
        stated: out.days,
        countedByDay,
        unknownLabels: out.unknownLabels,
      },
    }
    box.put('statement', record)
    setPickedId(id); setOpenAdd(false); setCsv(''); setError(undefined)
    toast({ type: 'success', title: s.saved })
  }

  const release = () => {
    if (!active || !plat || !recon?.hold) return
    const res = releaseHold(recon.hold, box.me, note)
    if ('error' in res) return
    box.patch('statement', active.id, { platform: { ...plat, release: { by: res.by, note: res.note, at: res.at } } })
    setNote('')
    toast({ type: 'success', title: s.released.replace('{who}', people.get(res.by)?.name ?? res.by) })
  }

  const verdictText = (v: NonNullable<typeof recon>['verdict']) =>
    !v ? '' : v.tone === 'pending' ? s.pendingTz : v.tone === 'ok' ? s.matches : v.tone === 'more' ? s.countedMore.replace('{n}', formatNumber(v.diff)) : s.statedMore.replace('{n}', formatNumber(-v.diff))
  const otherDesc = (action: 'private' | 'refund' | 'fee' | 'other') =>
    action === 'other' && plat?.unknownLabels.length
      ? `${s.unknown}: ${plat.unknownLabels.join(', ')}`
      : action === 'other' ? s.a_other : s[`d_${action}`]
  const diffShown = !recon?.verdict ? '—' : recon.verdict.tone === 'pending' ? '—' : recon.verdict.diff === 0 ? '0' : `${recon.verdict.diff > 0 ? '+' : '−'}${formatNumber(Math.abs(recon.verdict.diff))}`

  return (
    <div className="ws-bank-proof">
      <h2 className="sr-only">{s.title}</h2>
      <div className="ws-bank-on">
        <div className="ws-layers" role="group" aria-label={s.title}>
          {statements.map((one) => <button key={one.id} type="button" aria-pressed={one.id === active?.id} onClick={() => setPickedId(one.id)}>{one.name}</button>)}
        </div>
        <label className="ws-quiet"><FileUp aria-hidden="true" />{s.bring}<input type="file" className="sr-only" onChange={(e) => { void readFiles(e.target.files); e.target.value = '' }} /></label>
      </div>

      {!active || !plat || !recon ? <p className="ws-none">{s.none}</p> : <>
        <dl data-same={recon.verdict?.tone === 'ok' || undefined}>
          <div><dt>{s.primary}</dt><dd>{formatNumber(recon.statedPrimary)}</dd></div>
          <div><dt>{s.countedLabel}</dt><dd>{formatNumber(recon.countedPrimary)}</dd></div>
          <div><dt>{s.diff}</dt><dd>{diffShown}</dd></div>
        </dl>

        {recon.verdict?.tone === 'ok' && !recon.hold ? (
          <p className="ws-bank-good"><Check aria-hidden="true" /><span><b>{s.matches}.</b> {s.allGood}</span></p>
        ) : null}

        {recon.days.length ? (
          <section>
            <h3>{s.byDay}</h3>
            <ul className="ws-bank-rows">
              {recon.days.map((d) => (
                <li key={d.day}><div><span>{dayWords(d.day)}</span><b>{verdictText(d.verdict)}</b><strong>{`${formatNumber(d.stated)} / ${formatNumber(d.counted)}`}</strong></div></li>
              ))}
            </ul>
          </section>
        ) : null}

        {recon.others.length || plat.unknownLabels.length ? (
          <section>
            <h3>{s.others}</h3>
            <ul className="ws-bank-rows">
              {recon.others.map((o) => <li key={o.action}><div><span>{s[`a_${o.action}`]}</span><b>{otherDesc(o.action)}</b><strong>{formatNumber(o.units)}</strong></div></li>)}
            </ul>
          </section>
        ) : null}

        {plat.release ? (
          <p className="ws-bank-good"><Check aria-hidden="true" /><span><b>{s.released.replace('{who}', people.get(plat.release.by)?.name ?? plat.release.by)}.</b> {plat.release.note}</span></p>
        ) : recon.hold ? (
          <form className="ws-bank-blind" onSubmit={(e) => { e.preventDefault(); release() }}>
            <label>
              <b>{s.releaseTitle}</b>
              <small>{holdText(recon.hold, lang)}</small>
              <span><input className="ws-box" value={note} placeholder={s.releaseNote} onChange={(e) => setNote(e.target.value)} /><button type="submit" className="ws-do" data-quiet="" disabled={!note.trim()}>{s.release}</button></span>
            </label>
          </form>
        ) : null}
      </>}

      <Drawer open={openAdd} onClose={() => setOpenAdd(false)} title={s.bring} closeLabel={s.close}>
        <form className="ws-field-form" onSubmit={(e) => { e.preventDefault(); saveStatement() }}>
          <Field label={s.source}>{(props) => <Input {...props} value={source} onChange={(e) => setSource(e.target.value)} />}</Field>
          <Field label={s.counted}>{(props) => <Input {...props} inputMode="numeric" value={countedText} onChange={(e) => setCountedText(e.target.value)} />}</Field>
          <label className="ws-quiet"><input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} /> {s.dayOk}</label>
          {error ? <p className="ws-bank-warn" role="alert">{error}</p> : null}
          <footer><Button type="submit">{s.save}</Button></footer>
        </form>
      </Drawer>
    </div>
  )
}
