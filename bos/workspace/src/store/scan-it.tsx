// origin: siso build. The press on a paper that begins to scan its goods (./against.tsx).
import { ScanLine } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { go } from '../base/words.ts'
import { useAgainstT } from './against-words.ts'

export function ScanIt({ id, quiet }: { id: string; quiet?: boolean }) { const a = useAgainstT(), run = () => go('goods', 'scan', id); return quiet ? <button type="button" className="ws-quiet" onClick={run}><ScanLine aria-hidden="true" /><span>{a.scanIt}</span></button> : <Button variant="outline" onClick={run}><ScanLine aria-hidden="true" />{a.scanIt}</Button> }
