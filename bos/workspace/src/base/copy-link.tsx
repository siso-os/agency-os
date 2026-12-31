// origin: siso build. "Copy link" in the menu of a page: the plain address, without what the page was opened with, and it says whether it worked.
import { Link2 } from 'lucide-react'
import { DropdownMenuItem, useToast } from '@siso-blocks/bos/ui'
import { copyLink } from '../find-link.ts'
import { useHouse } from './box.ts'

export function CopyLink({ href }: { href: string }) {
  const { toast } = useToast(), { lang } = useHouse(), copy = copyLink(href, lang === 'vi', () => true)
  return <DropdownMenuItem onClick={() => { void Promise.resolve(copy.run?.()).then((done) => toast({ type: 'success', title: (done as { words: string }).words }), (fault: Error) => toast({ type: 'error', title: fault.message })) }}><Link2 />{copy.label}</DropdownMenuItem>
}
