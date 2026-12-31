import { useState } from 'react'
import { useBox, useHouse } from '../../base/box.ts'
import { dayKey } from '../../fields/values.ts'
import type { Refused, Report, Took } from './file.ts'
import { applyChanges, planReport, planUndo } from './history.ts'
import { readFile } from './read.ts'

type Result = { report: Pick<Report, 'rows' | 'from' | 'until' | 'unsure'>; took: Took }
export type News = { name: string } & (Result | { refused: Refused })
export function useReports() {
  const box = useBox(), house = useHouse(), [news, setNews] = useState<News[]>([]), [busy, setBusy] = useState(false)
  const run = async (name: string, file?: File, undo?: string): Promise<News | undefined> => {
    try {
      if (box.source.advertRequest) {
        const response = await box.source.advertRequest(new URLSearchParams(undo ? { undo } : { file: name }), file)
        const result = await response.json() as Refused | Result
        if ('wrong' in result) return { name, refused: result }
        if (!response.ok) return { name, refused: { wrong: 'open' } }
        return undo ? undefined : { name, ...result }
      }
      const read = file && await readFile(file, house.currency, dayKey(Date.now()))
      if (read && 'wrong' in read) return { name, refused: read }
      const plan = read ? planReport(box, box.me, read.report, { name, sha256: read.sha256 }) : planUndo(box, box.me, undo!)
      if ('wrong' in plan) return { name, refused: plan }
      box.quietly(() => applyChanges(box, plan.changes))
      if (read) return { name, report: read.report, took: plan.took }
    } catch { return { name, refused: { wrong: 'open' } } }
  }
  const take = async (files: File[]) => {
    setBusy(true)
    const said: News[] = []
    for (const file of files) { const next = await run(file.name, file); if (next) said.push(next) }
    setNews(said)
    setBusy(false)
  }
  const undo = async (name: string, id: string) => {
    setBusy(true)
    const result = await run(name, undefined, id)
    setNews(result ? [result] : [])
    setBusy(false)
  }
  return { news, busy, take, undo }
}
