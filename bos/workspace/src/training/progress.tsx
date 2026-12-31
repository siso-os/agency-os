// uihub: siso:kit-base-ui
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@siso-blocks/bos/ui'
import type { Library, Reading } from './rules.ts'
import { useTrainingWords } from './words.ts'

export function Code({ value }: { value: string }) {
  return <code translate="no" className="notranslate">{value}</code>
}

export function Status({ state }: { state: Reading['state'] }) {
  const t = useTrainingWords()
  return <span className="training-status" data-state={state}>{t[state]}</span>
}

export function TeamProgress({ matrix }: Pick<Library, 'matrix'>) {
  const t = useTrainingWords()
  const columns = matrix[0]?.cells
  if (!columns?.length) return <p>{t.noLessons}</p>
  return <div className="training-matrix">
    <Table aria-label={t.teamProgress}>
      <TableHeader><TableRow>
        <TableHead scope="col">{t.staff}</TableHead>
        {columns.map(({ lesson }) => <TableHead scope="col" key={lesson.code}>
          <Code value={lesson.code} /> · v{lesson.version}<br />{lesson.title}
        </TableHead>)}
      </TableRow></TableHeader>
      <TableBody>{matrix.map(person => <TableRow key={person.id}>
        <TableHead scope="row">{person.name}</TableHead>
        {person.cells.map(({ lesson, result }) => <TableCell key={lesson.code}>
          <span className="training-cell"><Code value={lesson.code} /> · v{lesson.version}<br />{lesson.title}</span>
          {result ? <Status state={result.state} /> : t.unassigned}
        </TableCell>)}
      </TableRow>)}</TableBody>
    </Table>
  </div>
}
