import { dayIn } from '../../calendar/times.ts'
import { cardOptions, CONSENT, giftProduct, giftWords } from '../gift.ts'
import { href, shop, type Lang } from '../lib/now.ts'
import type { ShellData } from '../lib/shell.ts'
import { ChatButtons, HotlineRows } from './shell/header-menus.tsx'
import { FIELD, FULL } from './ask/ask-page.tsx'

export function GiftPage({ lang, shell, query }: { lang: Lang; shell: ShellData; query: URLSearchParams }) {
  const w = giftWords[lang], { goods, now, zone, once } = shop()
  const compact = query.get('campaign') === '1'
  const title = giftProduct(goods, query.get('mau') ?? ''), card = cardOptions.find(key => key === query.get('thiep')) ?? 'none'
  if (query.get('sent') === '1') return <div className="wrap py-8"><h1>{w.title}</h1><p role="status">{w.sent}</p></div>
  return <section className="wrap py-8">
    <h1 className="font-display text-3xl">{w.title}</h1>
    <p className="text-mute">{w.intro}</p>
    <form action={href(lang, 'quote')} method="post" encType="multipart/form-data" data-gift={JSON.stringify(w)} className="grid gap-6 lg:grid-cols-2">
      <input type="hidden" name="source" value={compact ? 'campaign' : 'quote'} />
      <input type="hidden" name="once" value={once} /><input type="hidden" name="version" value={CONSENT} />
      <input type="text" hidden name="extra_ref" tabIndex={-1} autoComplete="off" />
      <div className="grid min-w-0 gap-3">
        {(['company', 'name', 'email', 'phone', 'quantity', 'budget', 'delivery'] as const).filter(key => !compact || key !== 'budget').map(key =>
          <label className="grid min-w-0 gap-1" key={key}>{w[key]}<input className={FIELD} name={key} maxLength={120}
            required={key !== 'budget' && key !== 'delivery'} type={key === 'quantity' ? 'number' : key === 'delivery' ? 'date' : key === 'phone' ? 'tel' : key === 'email' ? 'email' : 'text'}
            min={key === 'quantity' ? 1 : key === 'delivery' ? dayIn(now, zone) : undefined} /></label>)}
        {!compact && title && <label>{w.model}<input readOnly className={FIELD} value={title} /><input type="hidden" name="model" value={query.get('mau')!} /></label>}
        <label>{w.card}<select className={FIELD} name="card" defaultValue={card}>{cardOptions.map(key => <option key={key} value={key}>{w[key]}</option>)}</select></label>
        <label>{w.note}<textarea className={FIELD} rows={3} name="note" maxLength={1200} /></label>
      </div>
      <div className="grid min-w-0 content-start gap-4 rounded-card bg-card p-4 shadow-card">
        {compact ? <a className="font-semibold text-brand" href={href(lang, 'quote')}>{w.files}</a> : <>
        <b>{w.files}</b>
        <a className="font-semibold text-brand" href={href(lang, 'quote/recipients.csv')} download>{w.template}</a>
        {(['recipients', 'logo'] as const).map(key => <label key={key} className="grid min-w-0 gap-2">{key === 'logo' ? w.artwork + ' (PNG, PDF, AI)' : w.recipients + ' (XLSX, CSV)'}
          <input className="min-h-12 w-full min-w-0" type="file" name={key} accept={key === 'logo' ? '.png,.pdf,.ai' : '.xlsx,.csv'} />
          <span className="text-sm text-sale" data-error={key} role="alert" />
        </label>)}
        </>}
        {(['contact', 'privacy', 'marketing'] as const).map(key => <label key={key} className="flex min-h-11 items-center gap-2"><input type="checkbox" name={key} required={key !== 'marketing'} />{w[key]}</label>)}
        <p className="m-0 text-sm text-mute">{w.warning}</p>
        <button type="submit" className={FULL}>{w.send}</button>
        <button type="button" data-summary="" hidden className="min-h-12 text-brand">{w.copy}</button>
        <span role="status" data-gift-status="" />
        <HotlineRows data={shell} /><ChatButtons data={shell} />
      </div>
    </form>
  </section>
}
