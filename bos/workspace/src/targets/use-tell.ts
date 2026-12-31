// origin: siso build. Says why something was not taken, or nothing. True when it went through.
import { useToast } from '@siso-blocks/bos/ui'
import { useHouse } from '../base/box.ts'
import type { PostExclusionReason } from './model.ts'
import { wrongSays } from './words.ts'

export function useTell() { const { toast } = useToast(), { lang } = useHouse(); return (wrong: PostExclusionReason | undefined) => { if (wrong) toast({ type: 'error', title: wrongSays(wrong, lang === 'vi') }); return !wrong } }
