// origin: siso build. What a house wants of a post before it goes out: somebody else's yes, and what becomes of a price that was typed by hand.
import { Switch } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { words } from '../base/words.ts'
import { isOwner, works } from '../base/line.ts'
import { maySayPitch } from './may.ts'

const useT = words(
  { title: 'Before a post goes out', second: 'Somebody else says yes', secondLine: 'Whoever wrote it cannot, not even an owner.', alone: 'Nobody else here may say yes yet. Give somebody a role that changes marketing first.', typed: 'Refuse a price typed by hand', typedLine: 'Off: it is only a warning. The price that is put in by itself is read again when the post goes out, and one that has changed holds it.' },
  { title: 'Trước khi đăng bài', second: 'Phải có người khác duyệt', secondLine: 'Người viết không tự duyệt được, kể cả chủ.', alone: 'Chưa có ai khác được duyệt. Hãy giao cho ai đó vai trò được sửa phần marketing trước.', typed: 'Không nhận giá gõ tay', typedLine: 'Tắt: chỉ nhắc nhở. Giá tự điền được đọc lại lúc đăng bài, và giá đã đổi thì bài được giữ lại.' },
)
export function Rules() {
  const box = useBox(), t = useT(), me = useMe(), { posts = {} } = useHouse(), people = useAll('person'), others = people.filter((one) => one.id !== me.id && works(one) && maySayPitch(box, one, me.id)).length
  if (!isOwner(me)) return null
  const set = (part: typeof posts) => { const { second, typed } = { ...posts, ...part }; box.patch('house', 'house', { posts: second || typed ? { ...(second ? { second } : {}), ...(typed ? { typed } : {}) } : undefined }) }
  return <section className="ws-mk-rules"><h2>{t.title}</h2><ul>
    <li><span><b>{t.second}</b><small>{others || posts.second ? t.secondLine : t.alone}</small></span><Switch label={t.second} hideLabel checked={!!posts.second} disabled={!others && !posts.second} onCheckedChange={(on) => set({ second: on ? true : undefined })} /></li>
    <li><span><b>{t.typed}</b><small>{t.typedLine}</small></span><Switch label={t.typed} hideLabel checked={posts.typed !== 'warn'} onCheckedChange={(on) => set({ typed: on ? undefined : 'warn' })} /></li>
  </ul></section>
}
