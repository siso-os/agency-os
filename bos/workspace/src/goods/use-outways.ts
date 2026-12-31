// origin: siso build. Which ways to other shops the blocks of this business brought.
import { useEffect, useState } from 'react'
import { useBox } from '../base/box.ts'

export function useOutways() { const box = useBox(), [all, setAll] = useState<{ id: string; name: [string, string] }[]>([]); useEffect(() => { let here = true; void box.source.outways?.().then((some) => { if (here) setAll(some) }, () => undefined); return () => { here = false } }, [box]); return all }
