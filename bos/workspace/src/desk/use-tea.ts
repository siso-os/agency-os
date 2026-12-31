// origin: siso build
import { useEffect, useState } from 'react'
import { useBox, useMe, usePeople } from '../base/box.ts'
import type { TeaAction } from '../base/model.ts'
import { useLive, useTea } from '../live/live.ts'
import { useTeaWords } from '../live/round.tsx'

export function useTray(panel?: 'mug' | 'tray') {
  const box = useBox(), me = useMe(), people = usePeople(), t = useTeaWords(), live = useLive(), round = useTea()
  const [how, edit] = useState(me.personal?.['desk.mug']?.value ?? ''), [failed, fail] = useState(false)
  const [visible, show] = useState(true)
  useEffect(() => {
    if (!round?.ready) return
    show(true)
    const timer = setTimeout(() => show(false), 4500)
    return () => clearTimeout(timer)
  }, [round?.ready])
  const close = () => live.showTea()
  async function act(action: TeaAction) {
    try { fail(!await live.brew?.(action, round?.id)) } catch { fail(true) }
  }
  function save() {
    box.patch('person', me.id, { personal: { ...me.personal, 'desk.mug': { v: 1, value: how.trim() } } })
    if (panel === 'mug') close()
  }
  return { me, people, t, round, how, edit, failed, visible, close, act, save }
}
