// origin: siso build. What the pages of studio do with a piece: change it, make a new one, and hang a dropped film on the wall before it is even kept.
import { useCallback, useState } from 'react'
import { useToast } from '@siso-blocks/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { newId, type Clip, type ClipRatio } from '../base/model.ts'
import { go } from '../base/words.ts'
import { dayIn, zoneOf } from '../base/clock.ts'
import { makeAnotherFrom, nearestRatio, titleFrom } from './engine.ts'
import { lookInto, useKeep } from './use-film.ts'

export interface Coming { id: string; url: string; film: boolean; ratio: ClipRatio; title: string }
export function useStudio(cannot: string) {
  const box = useBox(), house = useHouse(), keep = useKeep(), { toast } = useToast(), [coming, setComing] = useState<Coming[]>([]), clips = useAll('clip').filter((one) => !one.bin), today = dayIn(Date.now(), zoneOf(box)), vi = house.lang === 'vi'
  const change = useCallback((id: string, part: Partial<Clip>) => { box.patch('clip', id, { ...part, at: Date.now() }) }, [box])
  const blank = (id: string, one: Pick<Clip, 'title' | 'kind' | 'ratio'>): Clip => ({ ...one, id, state: 'idea', maker: box.me, shots: [], versions: [], remarks: [], approvals: [], by: box.me, at: Date.now(), made: Date.now() })
  const make = (one: Pick<Clip, 'title' | 'kind' | 'ratio' | 'due' | 'brief'>) => {
    const id = `cl-${newId().slice(0, 8)}`, still = one.kind === 'photo' || one.kind === 'poster' || one.kind === 'song', shot = (n: number, label: string, frame: 'medium' | 'detail' | 'close') => ({ id: `${id}-s${n}`, order: n, label, frame, seconds: 3 })
    box.put('clip', { ...blank(id, one), due: one.due || today, ...(one.brief ? { brief: one.brief } : {}), shots: still ? [shot(1, vi ? 'Bức ảnh' : 'The picture', 'medium')] : [shot(1, vi ? 'Cảnh mở đầu' : 'Opening shot', 'medium'), shot(2, vi ? 'Cảnh chi tiết' : 'Detail', 'detail'), shot(3, vi ? 'Cảnh kết' : 'Closing shot', 'close')] })
    go('studio', id)
  }
  const another = (from: Clip) => { const next = makeAnotherFrom(from, `cl-${newId().slice(0, 8)}`, box.me, Date.now(), today); box.put('clip', { ...next, title: vi ? `${from.title}, bài nữa` : `${from.title}, once more` }); go('studio', next.id) }
  const bring = async (files: FileList | null) => {
    await Promise.all([...(files ?? [])].filter((one) => /^(image|video)\//.test(one.type)).map(async (file) => {
      const id = `cl-${newId().slice(0, 8)}`, url = URL.createObjectURL(file), film = file.type.startsWith('video/'), title = titleFrom(file.name)
      setComing((was) => [{ id, url, film, ratio: film ? '9:16' : '1:1', title }, ...was])
      try {
        const seen = await lookInto(file), ratio = seen ? nearestRatio(seen.wide, seen.high) : film ? '9:16' : '1:1'
        setComing((was) => was.map((one) => (one.id === id ? { ...one, ratio } : one)))
        const kept = `up-${newId().slice(0, 8)}`, clip = blank(id, { title, kind: film ? ((seen?.seconds ?? 0) > 90 ? 'video' : 'short') : 'photo', ratio })
        // The piece first: its files belong to it, and whoever may see it may see them.
        box.put('clip', { ...clip, state: 'check', checker: box.me, due: today })
        const got = await keep(id, kept, file, file.name)
        change(id, { versions: [{ id: `${id}-1`, label: '1', n: 1, file: kept, ...(got.still ? { poster: got.still } : {}), ...(got.seconds ? { duration: got.seconds } : {}), by: box.me, at: Date.now(), source: 'upload' }] })
      } catch { box.drop('clip', id); toast({ type: 'error', title: file.name, description: cannot }) }
      setComing((was) => was.filter((one) => one.id !== id)); URL.revokeObjectURL(url)
    }))
  }
  return { box, clips: clips.filter((one) => !coming.some((each) => each.id === one.id)), today, coming, change, make, another, bring }
}
