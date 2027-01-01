// origin: siso build. Search and ranking state for Knowledge OS Browse.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useListen } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useMe, usePeople, useSaving } from '../base/box.ts'
import { fold } from '../base/words.ts'
import { findDocs, findKnowledgeFiles, personal } from './passages.ts'
import { readableDocs, readableName } from './readable.ts'

export function useBrowse(query: string) {
  const box = useBox(), house = useHouse(), me = useMe(), people = usePeople(), saving = useSaving()
  const docs = useAll('doc'), files = useAll('file')
  const [offline, setOffline] = useState(!navigator.onLine), [lost, setLost] = useState(false)
  useListen('offline', () => setOffline(true))
  useListen('online', () => setOffline(false))
  const readable = useMemo(() => readableDocs(box), [box, docs, people])
  const terms = useMemo(() => fold(query.trim()).split(/\s+/).filter(Boolean), [query])
  const hits = useMemo(() => terms.length ? findDocs(box, terms).sort((a, b) => b.worth - a.worth || b.doc.at - a.doc.at) : [], [terms, box, readable, people])
  const fileHits = useMemo(() => terms.length ? findKnowledgeFiles(box, terms).sort((a, b) => b.worth - a.worth || b.at - a.at) : [], [terms, box, files])
  const name = useMemo(() => readableName(box, readable), [box, readable])
  const latest = useMemo(() => personal(readable, me.id, box), [readable, me.id, box])
  const previous = useRef(hits.map(hit => hit.doc.id))
  useEffect(() => {
    const visible = new Set(readable.map(doc => doc.id))
    if (previous.current.some(id => !visible.has(id))) setLost(true)
    previous.current = hits.map(hit => hit.doc.id)
  }, [hits, readable])
  const similar = hits.length > 0 && fileHits.length === 0 && hits.every(hit => hit.marks.some((word, i) => fold(word) !== terms[i]))
  const away = offline || saving.state === 'waiting'
  const stillReadable = (id: string) => readableDocs(box).some(doc => doc.id === id)
  const retry = () => { setOffline(!navigator.onLine); box.retry() }
  return { lang: house.lang, people, terms, hits, fileHits, name, latest, lost, setLost, similar, away, stillReadable, retry }
}
