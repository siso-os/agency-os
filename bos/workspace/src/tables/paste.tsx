// origin: siso build. A clipboard review uses the same field limits, converters and undo step as the grid.
import { CircleSlash, Pencil, Plus, Tag } from 'lucide-react'
import { Button, formatNumber as n, Table as Rows, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@siso-blocks/bos/ui'
import { Sheet } from '@siso-blocks/bos/desk'
import type { Field, Row, Table } from '../base/model.ts'
import type { Laid } from './carry.ts'
import { Value } from './fields.tsx'
import { usePasteWords as useWords, usePasting, type PasteLook } from './use-paste.ts'
import './paste.css'

const ICON = { change: Pencil, add: Plus, choice: Tag, left: CircleSlash }

/** The rows as they will be: the new value, the old one beneath it, and what is left out in the place where it would have stood. */
function Review({ look, cancel, accept }: { look: PasteLook; cancel: () => void; accept: () => void }) {
  const t = useWords(), { plan, table, stale, why, says, rows, name, more, beyond } = look
  return <Sheet open onClose={cancel} size="wide" title={t.review}
    footer={<><Button variant="outline" onClick={cancel}>{t.cancel}</Button><Button disabled={stale || !plan.accepted} onClick={accept}>{look.button}</Button></>}>
    <div className="ws-paste">
      {stale ? <p role="alert">{t.stale}</p> : !plan.accepted ? <p role="status">{t.none}</p> : null}
      <ul className="ws-paste-says">{says.map(({ is, words, names, under }) => { const Icon = ICON[is]; return <li key={words} data-left={is === 'left' ? '' : undefined}><Icon aria-hidden="true" />
        <span>{words}{names ? <>: <b>{names}</b></> : null}{under?.map(one => <small key={one}>{one}</small>)}</span></li> })}</ul>
      {rows.length ? <div className="ws-paste-rows" tabIndex={0} role="region" aria-label={t.review}><Rows>
        <TableHeader><TableRow><TableHead scope="col"><span className="sr-only">{t.row}</span></TableHead>{name ? <TableHead scope="col">{name.name}</TableHead> : null}{plan.columns.map(({ field }) => <TableHead key={field.id} scope="col">{field.name}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{rows.map(({ row, soon, cells }, down) => <TableRow key={down}>
          <TableHead scope="row">{row ? n(down + 1) : <em>{t.new}</em>}</TableHead>
          {name ? <TableCell data-same="">{row ? <Value plain table={table} row={row} field={name} /> : null}</TableCell> : null}
          {cells.map(({ field, left, was, same }) => left
            ? <TableCell key={field.id} data-type={field.type} data-left=""><mark>{left.text || '–'}</mark>{row && was ? <Value plain table={table} row={row} field={field} /> : null}<small>{why(left)}</small></TableCell>
            : <TableCell key={field.id} data-type={field.type} data-same={same || undefined}><Value plain table={plan.soon} row={soon} field={field} />{was && !same ? <small><s>{was}</s></small> : null}</TableCell>)}
        </TableRow>)}</TableBody>
      </Rows></div> : null}
      {more ? <p className="ws-paste-more">{more}</p> : null}
      {beyond.length ? <details className="ws-paste-more"><summary>{t.others}</summary><ul>{beyond.map(issue => <li key={issue.row + '-' + issue.column}>
        {t.row} {n(issue.row)} · {issue.field?.name} · <mark>{issue.text || '–'}</mark> · {why(issue)}</li>)}</ul></details> : null}
    </div>
  </Sheet>
}

export function usePaste(table: Table, fields: Field[], order: Row[], after: (laid: Laid) => void, focus: () => void) {
  const { look, paste, cancel, accept } = usePasting(table, fields, order, after, focus)
  return { paste, review: look && <Review look={look} cancel={cancel} accept={accept} /> }
}
