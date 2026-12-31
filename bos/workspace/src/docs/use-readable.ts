import { useMemo } from 'react'
import { useAll, useBox, useMe } from '../base/box.ts'
import { readableDocs } from './readable.ts'

// A role or team change can revoke visibility without changing the page.
export function useReadable(includeStored = false) {
  const box = useBox(), docs = useAll('doc'), roles = useAll('role'), people = useAll('person'), me = useMe()
  return useMemo(() => readableDocs(box, includeStored), [box, includeStored, docs, roles, people, me])
}
