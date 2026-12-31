// origin: siso build. Each optional calendar can fail independently, during loading or while projecting its records.
import { use, useEffect, useMemo, useState } from 'react'
import { useBox, useHeard } from '../base/box.ts'
import { ModulesContext } from '../modules.tsx'
import type { Days } from './dated.ts'
import type { AgendaRules } from './kinds.ts'
import { readBand, sources, type Band } from './sources.ts'

const had = new Map<string, Days>()
export function useDated(from: number, until: number, rules: AgendaRules) {
  const box = useBox(), heard = useHeard(), modules = use(ModulesContext)
  const [attempt,again] = useState(0), [slow,delay] = useState(false)
  const [loaded,set] = useState<Record<string,'ok'|'error'|'absent'>>({})
  useEffect(() => {
    let here = true
    for (const { id, days } of modules) if (days && !had.has(id) && !rules.off.includes('of-'+id)) {
      void Promise.resolve().then(days).then(one => {
        if (one.default) had.set(id,one.default)
        if (here) set(old=>({...old,[id]:one.default?'ok':'absent'}))
      }).catch(()=>{if(here)set(old=>({...old,[id]:'error'}))})
    }
    return () => { here = false }
  }, [modules,rules,attempt])
  const loading = modules.some(({id,days})=>days && !had.has(id) && !rules.off.includes('of-'+id) && !loaded[id])
  useEffect(() => {
    if (!loading) { delay(false); return }
    const timer = setTimeout(()=>delay(true),200)
    return () => clearTimeout(timer)
  },[loading])
  const linked = useMemo(() => [
    ...sources(box,from,until,rules),
    ...modules.flatMap(({id,label,days}):Band[]=>{
      const one=had.get(id), key='of-'+id, off=rules.off.includes(key)
      if(!days || (!one && !loaded[id] && !off)) return []
      const result=readBand(off,()=>one?.between(box,from,until))
      return [{id:key,name:label,icon:one?.icon??'CalendarDays',days:result.days,status:!off&&!one&&loaded[id]==='error'?'error':result.status}]
    }),
  ], [box,modules,from,until,heard,loaded,rules,attempt])
  return {linked,loading,pending:loading && slow,retry:()=>{set({});again(n=>n+1)}}
}
