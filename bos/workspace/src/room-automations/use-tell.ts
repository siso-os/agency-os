// origin: siso build. Says why something was not done, or that it was. True when it went through.
import { useToast } from '@siso-blocks/bos/ui'
import { useHouse } from '../base/box.ts'
import type { RoomAutomationErrorCode } from './model.ts'
import { wrongSays } from './words.ts'

export function useTell() { const { toast } = useToast(), { lang } = useHouse(); return (wrong: RoomAutomationErrorCode | undefined, done?: string) => { if (wrong) toast({ type: 'error', title: wrongSays(wrong, lang === 'vi') }); else if (done) toast({ type: 'success', title: done }); return !wrong } }
