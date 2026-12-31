// origin: siso build. Looking at a question is neither a decision nor an acknowledgement of its notice.
import { useEffect } from 'react'
import { keepLook } from './list.ts'

export function useLooked(me: string, ids: string) {
  useEffect(() => { if (ids) keepLook(me, ids.split('\n')) }, [me, ids])
}
