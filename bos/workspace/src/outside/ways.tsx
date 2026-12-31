// origin: siso build. What stands beside every page outside: whether it is open, its link, a code to print for the door.
import { useState, type ReactNode } from 'react'
import { Check, Copy, ExternalLink, Printer, QrCode } from 'lucide-react'
import { Switch } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { Pop } from '../base/pop.tsx'
import { words } from '../base/words.ts'
import { code, codePath } from '../doors/qr.ts'
import { addressFor, useCopied } from '../doors/use-window.ts'

const useT = words({ on: 'Open to the world', copy: 'Copy link', copied: 'Copied', code: 'Code for the door', print: 'Print', see: 'Open it', scan: 'Book here' }, { on: 'Mở cho mọi người', copy: 'Chép liên kết', copied: 'Đã chép', code: 'Mã dán cửa', print: 'In', see: 'Mở xem', scan: 'Đặt lịch tại đây' })
export function Code({ text, className }: { text: string; className?: string }) { const grid = code(text), wide = grid.length + 8; return <svg className={className} viewBox={`0 0 ${wide} ${wide}`} role="img" aria-label={text} shapeRendering="crispEdges"><rect width={wide} height={wide} fill="#fff" /><path d={codePath(grid)} fill="#000" /></svg> }
/** A sheet of paper with the name, the code, and nothing to explain. */
export function printCode(name: string, words_: string, svg: string, lang: string) {
  const frame = document.createElement('iframe'); frame.style.cssText = 'position:fixed;inline-size:0;block-size:0;border:0'; document.body.append(frame)
  const page = frame.contentDocument!, font = getComputedStyle(document.documentElement).getPropertyValue('--sys-font-display') || 'serif'
  page.documentElement.lang = lang; page.title = name
  page.head.innerHTML = `<style>@page{margin:18mm}body{margin:0;display:grid;justify-items:center;align-content:center;min-height:100vh;gap:14mm;text-align:center;font-family:${font};color:#000}h1{margin:0;font-size:54pt;line-height:1;letter-spacing:-.04em}svg{width:120mm;height:120mm}p{margin:0;font-size:30pt;font-weight:600}</style>`
  const h1 = page.createElement('h1'), p = page.createElement('p'), box = page.createElement('div'); h1.textContent = name; p.textContent = words_; box.innerHTML = svg; page.body.append(h1, box, p)
  frame.contentWindow!.addEventListener('afterprint', () => frame.remove()); frame.contentWindow!.print()
}
export function Ways({ to, name, say, bare }: { to: string; name: string; /** What stands under the code on paper. */ say?: string; bare?: boolean }) {
  const t = useT(), box = useBox(), house = useHouse(), at = addressFor(box, to), [did, copy] = useCopied(at)
  return (
    <div className="ws-out-ways">
      <button type="button" className="ws-out-way" data-did={did || undefined} title={t.copy} onClick={copy}>{did ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}<span>{did ? t.copied : t.copy}</span></button>
      {bare ? null : <Pop label={t.code} className="ws-out-code" trigger={<button type="button" className="ws-out-way" title={t.code} aria-label={t.code}><QrCode aria-hidden="true" /></button>}><Code text={at} /><button type="button" className="ws-do" onClick={(event) => printCode(house.name, say ?? name, event.currentTarget.previousElementSibling!.outerHTML, house.lang)}><Printer aria-hidden="true" /><span>{t.print}</span></button></Pop>}
      <a className="ws-out-way" href={at} title={t.see} aria-label={t.see} {...(box.source.rules ? { target: '_blank', rel: 'noopener' } : {})}><ExternalLink aria-hidden="true" /></a>
    </div>
  )
}
export function OnOff({ on, onChange, name }: { on: boolean; onChange: (on: boolean) => void; name: string }) { const t = useT(); return <Switch label={<span className="sr-only">{`${name}: ${t.on}`}</span>} checked={on} onCheckedChange={onChange} /> }
/** Words, and what sets them, on one line. */
export function Line({ label, children }: { label: string; children: ReactNode }) { return <div className="ws-out-line"><span>{label}</span><div>{children}</div></div> }
/** A few usual values to press, and any other to type. */
export function Usual({ value, all, say, label, least = 0, most = 9999, unit, onPick }: { value: number; all: number[]; say: (n: number) => string; label: string; least?: number; most?: number; unit: string; onPick: (n: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null), own = !all.includes(value)
  const keep = () => { const n = Math.round(Number(typed)); if (typed && Number.isFinite(n) && n >= least && n <= most) onPick(n); setTyped(null) }
  return <div className="ws-out-usual" role="group" aria-label={label}>{all.map((one) => <button key={one} type="button" aria-pressed={one === value} onClick={() => onPick(one)}>{say(one)}</button>)}<label data-own={own || undefined}><input inputMode="numeric" aria-label={label} value={typed ?? (own ? String(value) : '')} placeholder="…" onChange={(event) => setTyped(event.target.value.replace(/\D/g, ''))} onBlur={keep} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} />{unit}</label></div>
}
