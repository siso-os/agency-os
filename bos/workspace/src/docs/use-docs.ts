// origin: siso build. Document import and trash-bin hooks for Knowledge OS.
import { useToast } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import { go } from '../base/words.ts'
import { fetchDoc } from './pages.ts'
import { useReadable } from './use-readable.ts'

export function useBringDocs(inPage: string | null, cannotText: string) {
  const box = useBox(), { toast } = useToast()
  return async (files: File[]) => {
    const { bring, canBring } = await import('./bring.ts'), good = files.filter(canBring)
    if (!good.length) return void (files.length && toast({ type: 'error', title: cannotText }))
    try { const [first] = await bring(box, good, inPage); if (first) go('docs', first.id) } catch { toast({ type: 'error', title: cannotText }) }
  }
}

export function useBinDocs() {
  const box = useBox()
  const docs = useReadable(true).filter((one) => one.bin && !box.one('doc', one.parent)?.bin).sort((a, z) => z.bin! - a.bin!)
  const restore = (id: string) => { fetchDoc(box, id); go('docs', id) }
  return { docs, restore }
}
