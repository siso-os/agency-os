// origin: siso build. How much was hidden from models, asked of the server when an owner looks.
import { useEffect, useState } from 'react'
import { useToast } from '@siso-blocks/ui'
import { useBox } from '../base/box.ts'
import type { Masking, MasksSource } from '../masks/names.ts'

export function useMasks(): { said: Masking | null; set: (given: Parameters<MasksSource['set']>[0]) => Promise<void> } {
  const { source: { masks } } = useBox(), { toast } = useToast(), [said, setSaid] = useState<Masking | null>(null)
  useEffect(() => { let off = false; void masks?.look().then((now) => { if (!off) setSaid(now) }, () => {}); return () => { off = true } }, [masks])
  return { said, set: async (given) => { try { setSaid(await masks!.set(given)) } catch (error) { toast({ type: 'error', title: (error as Error).message }) } } }
}
