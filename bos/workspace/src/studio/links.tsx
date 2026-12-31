// origin: siso build. Ways in for people without a login: one folder, thirty days, taken back with one press.
import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button, Select } from '@siso-blocks/bos/ui'
import { MoreMenu } from '@siso-blocks/bos/desk'
import type { Clip } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { promised, to } from '../base/words.ts'
import { fill } from '../base/money-say.ts'
import { isLinkOpen, makeKey, makeLink } from './engine.ts'
import { Still } from './screen.tsx'
import { useCopy } from './use-copy.ts'
import { useT } from './words.ts'

export function Links({ clips, today, me, onUpdate }: { clips: Clip[]; today: string; me: string; onUpdate: (id: string, part: Partial<Clip>) => void }) {
  const t = useT(), { copiedKey, copy } = useCopy(), [folder, setFolder] = useState(''), [of, setOf] = useState(''), all = clips.filter((one) => one.upload).sort((a, z) => Number(isLinkOpen(z.upload, today)) - Number(isLinkOpen(a.upload, today)) || z.upload!.at - a.upload!.at), free = clips.filter((one) => !isLinkOpen(one.upload, today) && one.state !== 'out'), on = free.find((one) => one.id === of) ?? free[0]
  const address = (key: string) => `${window.location.origin}${window.location.pathname}${to('studio', 'upload', key)}`
  const make = () => { if (!on) return; const link = makeLink(makeKey(), me, Date.now(), today, 30, folder.trim() || on.title); onUpdate(on.id, { upload: link }); setFolder(''); copy(link.key, address(link.key)) }
  return (
    <div className="ws-st-page">
      <p className="ws-st-say">{t.linksSay}</p>
      {on ? <form className="ws-st-ask" onSubmit={(event) => { event.preventDefault(); make() }}>
        <label><span>{t.forPiece}</span><Select className="ws-box" value={on.id} onChange={(event) => setOf(event.target.value)}>{free.map((one) => <option key={one.id} value={one.id}>{one.title}</option>)}</Select></label>
        <label><span>{t.folderName}</span><input className="ws-box" value={folder} placeholder={on.title} onChange={(event) => setFolder(event.target.value)} /></label>
        <Button type="submit" size="lg">{t.newUploadLink}</Button>
      </form> : null}
      {all.length ? <ul className="ws-st-rows">{all.map((one) => { const link = one.upload!, open = isLinkOpen(link, today); return (
        <li key={one.id} data-off={!open || undefined}>
          <a href={to('studio', one.id)} aria-label={one.title}><Still clip={one} /></a>
          <div><b>{link.folder ?? one.title}</b><span>{link.off ? t.takenBack : fill(open ? t.openTill : t.wasTill, { d: promised(link.until) })}{link.count ? `, ${fill(link.count === 1 ? t.file1 : t.fileN, { n: link.count })}` : ''}</span></div>
          {open ? <button type="button" className="ws-quiet" onClick={() => copy(link.key, address(link.key))}>{copiedKey === link.key ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}{copiedKey === link.key ? t.copied : t.copyLink}</button> : <span />}
          {open ? <MoreMenu label={link.folder ?? one.title} items={[{ id: 'off', label: t.revoke, onSelect: () => onUpdate(one.id, { upload: { ...link, off: Date.now() } }) }]} /> : <span />}
        </li>) })}</ul> : <Nothing scene="studio-set" title={t.noLinks} line={t.noLinksLine} under />}
    </div>
  )
}
