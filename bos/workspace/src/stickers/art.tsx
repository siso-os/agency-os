// uihub: agency-chat-stickers
import { PEOPLE } from '@siso-blocks/bos'
import { CLAY_SPOTS } from '@siso-blocks/bos/scenery'
import { useHouse, usePeople } from '../base/box.ts'
import { words } from '../base/words.ts'
import type { Person } from '../base/model.ts'
import './paper.css'

export const useLabels = words(
  { open:'Stickers', animals:'Animals', team:'Team', clay:'Clay', tip:'Drag onto a message or tap to send', close:'Close', done:'Done', peek:'Peeking', remove:'Remove sticker', removed:'Sticker removed', undo:'Undo', attach:'Space to pick up, arrows to choose a message, Enter to place', squirrel:'Special handling', mouse:'Breadwinner', otter:'Tea at sea', fox:'Special delivery', badger:'On the lookout', hedgehog:'Mending hearts' },
  { open:'Nhãn dán', animals:'Thú nhỏ', team:'Đồng đội', clay:'Đất sét', tip:'Kéo vào tin nhắn hoặc chạm để gửi', close:'Đóng', done:'Xong', peek:'Nhìn trộm', remove:'Gỡ nhãn dán', removed:'Đã gỡ nhãn dán', undo:'Hoàn tác', attach:'Nhấn phím cách, dùng mũi tên chọn tin rồi Enter để dán', squirrel:'Sóc ôm hàng', mouse:'Chuột đội bánh mì', otter:'Rái cá uống trà', fox:'Cáo giao bánh', badger:'Lửng quan sát', hedgehog:'Nhím vá tim' },
)
export const animals = ['squirrel','mouse','otter','fox','badger','hedgehog'] as const
export const clay = CLAY_SPOTS.map(spot => spot.name)
export const stamps = { yes:'answer-yes', love:'answer-love', done:'answer-done', seen:'answer-seen', hooray:'answer-hooray', laugh:'answer-laugh' }
const paper = (name: string) => new URL(`./paper/${name}.webp`, import.meta.url).href
export const stamp = (name: keyof typeof stamps) => paper(stamps[name])
const portraits = new Map(PEOPLE.map(p => [p.url, 'person-'+p.name.replaceAll(' ','-')]))
// The demo server and the browser may serve the same kit file under different origins.
function portrait(photo: string) {
  const key = photo.split(/[?#]/)[0]?.split('/').pop()?.replace(/\.webp$/, '')
  return portraits.get(photo) ?? [...portraits.values()].find(name => name === key || key?.startsWith(name+'-'))
}
function initials(person: Person) {
  const letters = person.name.trim().split(/\s+/).slice(0,2).map(w => w[0]).join('').toUpperCase().replace(/[^\p{L}\p{N}]/gu,'')
  return 'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="120" height="110"><rect x="6" y="6" width="108" height="98" rx="44" fill="hsl(${person.id.charCodeAt(0)*13},44%,40%)" stroke="white" stroke-width="10"/><text x="60" y="72" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="46" fill="white">${letters}</text></svg>`)
}
export function useArt() {
  const people = usePeople(), t = useLabels(), lang = useHouse().lang
  return (id: string) => {
    const animal = animals.find(a => a === id)
    if (animal) return { src:paper(animal), label:t[animal] }
    const spot = CLAY_SPOTS.find(s => s.name === id)
    if (spot) return { src:paper(id), label:spot.label[lang === 'vi' ? 'vi' : 'en'] }
    const pose = id.split(':')[0]
    if (pose !== 'face' && pose !== 'peek' && pose !== 'done') return
    const person = people.get(id.slice(5))
    if (!person || person.agent || person.left) return
    const cut = person.photo && portrait(person.photo)
    return { src:cut ? paper(cut) : person.photo || initials(person), label:person.name+(pose === 'face' ? '' : ' · '+t[pose]), pose, round:!!person.photo && !cut }
  }
}
export function Picture({ id }: {id:string}) {
  const art = useArt()(id), t = useLabels()
  return art ? <span className="st-picture" data-pose={art.pose}><img draggable={false} src={art.src} alt={art.label} data-round={art.round || undefined}/>{art.pose === 'done' && <b>{t.done}</b>}</span> : null
}
