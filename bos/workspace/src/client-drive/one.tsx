// origin: siso build. One file: a preview with whose it is written across it until somebody looked at it, what is known of it, and what can be done.
import { useState } from 'react'
import { Button, Field, formatNumber, Input, StatusBadge, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import { useClients } from '../base/clients.tsx'
import { fill } from '../base/money-say.ts'
import { drawnAt } from '../base/shots.tsx'
import { useShots } from '../base/use-shots.ts'
import { formatDate, when } from '../base/words.ts'
import { bringBack, look, putAway } from './acts.ts'
import type { DriveFile } from './kinds.ts'
import { sizeSays } from './look.ts'
import type { ClientDriveErrorCode } from './model.ts'
import { TONE_OF, useT, wrongSays } from './words.ts'

/** Drawn over the preview and never into the file: whoever opens the file gets it as it came. */
function Preview({ one, client }: { one: DriveFile; client: string }) {
  const t = useT(), box = useBox(), house = useHouse(), kept = `kept:${one.id}`, url = useShots([kept])[kept] ?? drawnAt(box, one.id), stamp = `${house.name} · ${client} · ${t.draft}`
  const shown = !url ? null : one.type.startsWith('image/') ? <img src={url} alt={t.preview} /> : one.type.startsWith('video/') ? <video src={url} controls preload="metadata" aria-label={t.preview} /> : one.type.startsWith('audio/') ? <audio src={url} controls aria-label={t.preview} /> : null
  return <div className="cd-look"><figure className="cd-shown" data-plain={!shown || undefined}>{shown ?? <p>{t.noPreview}</p>}{shown && one.state === 'new' ? <span className="cd-stamp" aria-hidden="true">{Array.from({ length: 6 }, (_, n) => <i key={n}>{stamp}</i>)}</span> : null}</figure>{url ? <a className="cd-open" href={url} target="_blank" rel="noreferrer" download={one.path.split('/').at(-1)}>{t.open}</a> : null}</div>
}
export function OneFile({ one }: { one: DriveFile }) {
  const t = useT(), box = useBox(), people = usePeople(), { lang } = useHouse(), { toast } = useToast(), { name } = useClients(), [why, setWhy] = useState<string>(), who = (id: string) => people.get(id)?.name ?? '–'
  const tell = (wrong: ClientDriveErrorCode | undefined) => { if (wrong) toast({ type: 'error', title: wrongSays(wrong, lang === 'vi') }); else setWhy(undefined) }
  return (
    <div className="cd-one">
      <Preview one={one} client={name(one.client)} />
      <div className="cd-about">
        <StatusBadge tone={TONE_OF[one.state]}>{t[one.state]}</StatusBadge>
        <dl><div><dt>{t.file}</dt><dd translate="no">{one.path}</dd></div><div><dt>{t.by}</dt><dd>{who(one.by)}, {formatDate(one.at)}</dd></div><div><dt>{t.kind}</dt><dd>{one.type}, {sizeSays(one.size, formatNumber)}</dd></div><div><dt>{t.print}</dt><dd translate="no"><code>{one.sha.slice(0, 16)}</code></dd></div></dl>
        <ul>{one.seen.slice(-5).map((each) => <li key={`${each.by}${each.at}`}>{fill(t.seenBy, { who: who(each.by), when: when(each.at) })}</li>)}{one.away ? <li>{fill(t.awayBy, { who: who(one.away.by), when: when(one.away.at) })}{one.away.why ? <><br />{fill(t.reason, { why: one.away.why })}</> : null}</li> : null}</ul>
        {one.state === 'archived' ? <div className="cd-acts"><Button onClick={() => tell(bringBack(box, one))}>{t.back}</Button></div>
          : why === undefined ? <div className="cd-acts"><Button onClick={() => tell(look(box, one))}>{t.looked}</Button><Button variant="outline" onClick={() => setWhy('')}>{t.away}</Button></div>
            : <form className="cd-form" onSubmit={(event) => { event.preventDefault(); tell(putAway(box, one, why)) }}><Field label={t.why}>{(part) => <Input {...part} autoFocus value={why} maxLength={300} onChange={(event) => setWhy(event.target.value)} />}</Field><Button type="submit">{t.away}</Button></form>}
      </div>
    </div>
  )
}
