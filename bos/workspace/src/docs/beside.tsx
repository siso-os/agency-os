// origin: siso build. Two people wrote in one paragraph at once. Ours stands in the page, theirs is held out here until somebody chooses.
import { useBox, usePeople } from '../base/box.ts'
import { Who } from '../agents/face.tsx'
import type { Also } from '../base/model.ts'
import { words } from '../base/words.ts'
import { compare } from './compare.ts'
import { settle } from './keeping.ts'
import { Sheet } from './sheet.tsx'
import { linesOf, type Block } from './write.ts'

const useT = words({ too: 'wrote here too', theirs: 'Take theirs', both: 'Keep both', ours: 'Keep what is here' }, { too: 'cũng viết ở đây', theirs: 'Dùng bản kia', both: 'Giữ cả hai', ours: 'Giữ bản ở đây' })
const find = (all: Block[], id: string): Block | undefined => { for (const one of all) { const found = one.id === id ? one : find(one.children ?? [], id); if (found) return found } return undefined }
export function Beside({ of, id, body, also, onGo }: { of: 'doc' | 'row'; id: string; body: unknown[]; also: Also; onGo?: (block: string) => void }) {
  const box = useBox(), t = useT(), people = usePeople(), [first] = Object.entries(also)
  if (!first) return null
  const [block, { by, block: raw }] = first, theirs = raw as Block, here = find(body as Block[], block), who = people.get(by), many = Object.keys(also).length
  return (
    <aside className="ws-too" key={block} role="status">
      <header><Who person={who} size={28} /><b>{who?.name}</b><span>{t.too}</span>{many > 1 ? <small>1 / {many}</small> : null}</header>
      <button type="button" className="ws-too-words" onClick={() => onGo?.(block)}><Sheet blocks={here && linesOf([here]).length ? compare([here], [theirs]) : [theirs]} /></button>
      <footer>{(['theirs', 'both', 'ours'] as const).map((how) => <button key={how} type="button" data-how={how} onClick={() => settle(box, of, id, block, how)}>{t[how]}</button>)}</footer>
    </aside>
  )
}
