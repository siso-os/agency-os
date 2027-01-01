// origin: siso build. The made-up home shop on the web: how it brings things, where it is found, and what it promises. The goods, prices and
// stock are the workspace's own.
import type { Lang, Site } from '../../base/model.ts'
import { newKey } from '../../doors/keys.ts'
import type { Said } from '../../shop/settings.ts'
import { coins, TABLE } from './goods.ts'
import { stagesAt } from './corners.ts'
import { closeAt } from './close.ts'
import { lineupsAt } from './lineups.ts'
import { kitchenAt, LIVING, livingAt } from './room.ts'
import { KINDS } from './kinds.ts'
import { GROUPS, STORES, type Both } from './words.ts'

const both = ([en, vi]: Both): Said => ({ en, vi }), say = (en: string, vi: string): Said => ({ en, vi })
const artAt = (at: string) => ({ band: `${at}/art/band-1400.webp`, gift: `${at}/art/gifts-1400.webp`, giftShape: 1.346, foot: `${at}/art/foot-silk-1400.webp`, footShade: 28, know: { bring: `${at}/art/why-brought-1400.webp`, back: `${at}/art/know-back-1400.webp`, promise: `${at}/art/why-made-1400.webp`, pay: `${at}/art/know-paid-1400.webp` } })
/** Three things worth knowing, each on a picture of its own. */
const panelsAt = (at: string): NonNullable<Site['shop']>['panels'] => [
  { id: 'made', title: say('Things that last', 'Đồ dùng bền lâu'), note: say('Two years of guarantee. We mend it or send another.', 'Bảo hành hai năm. Sửa hoặc đổi cái khác.'), picture: `${at}/art/why-made-1400.webp`, dark: true },
  { id: 'brought', title: say('Brought to your door', 'Giao tận cửa nhà'), note: say('In two to four days.', 'Trong hai đến bốn ngày.'), picture: `${at}/art/why-brought-1400.webp`, dark: true },
  { id: 'shown', title: say('Come and see it', 'Mời bạn ghé xem'), note: say('Two shops in Wexmoor, open 9:00–18:00.', 'Hai cửa hàng ở Wexmoor, mở 9:00–18:00.'), picture: `${at}/art/why-shown-1400.webp`, dark: true },
]
/** The colour and the name its art was made for. */
export const OWN = { name: 'Hearth & Loam', look: '#1d5a45', second: '#c99b4a' }
/** Its logo, on a light page and on its own green, and the emblem alone where the whole of it has no room. */
export const logoAt = (at: string): NonNullable<Site['shop']>['logo'] => ({ url: `${at}/art/logo-day.webp`, night: `${at}/art/logo-night.webp`, wide: 5.175, reads: 'light', colours: ['#c99b4a'], symbol: { url: `${at}/art/emblem.webp`, wide: 1, reads: 'any', colours: ['#c99b4a'] } })
/** Who stands at its counter: hello, let me think, here it is, I write it down. */
const keeperAt = (at: string): NonNullable<NonNullable<Site['shop']>['keeper']> => { const as = (pose: string) => `${at}/keeper/keeper-${pose}-800.webp`; return { hello: as('hello'), think: as('think'), here: as('here'), note: as('note') } }
const frontIn = (at: string, id: string) => ({ picture: `${at}/art/shop-${id}-day-1400.webp`, pictureEvening: `${at}/art/shop-${id}-evening-1400.webp` })
/** `pictures`: where they lie. With them it opens on its kitchen. `dressed`: it wears the art made for it, green and brass. A shop lent to somebody with a
 *  name or colours of their own wears that of the kit instead, in their colours. */
export const frontOf = ({ lang, currency, name, by, start, pictures, dressed = false }: { lang: Lang; currency: string; name: string; by: string; start: number; pictures?: string; dressed?: boolean }): Site => ({
  id: 'shop', kind: 'shop', key: newKey(), on: true, by, at: start,
  shop: {
    tagline: say('Things for the home', 'Đồ dùng cho ngôi nhà'), title: say('A home you like to come back to', 'Ngôi nhà bạn muốn về'), line: say('Sofas, lamps, rugs and everything on the table, from two shops and one back store.', 'Sofa, đèn, thảm và mọi thứ trên bàn ăn, từ hai cửa hàng và một kho.'),
    ask: true, ...(pictures && dressed ? { keeper: keeperAt(pictures) } : {}),
    langs: lang === 'vi' ? ['vi', 'en'] : ['en', 'vi'], shelfNames: Object.fromEntries(Object.entries(GROUPS).flatMap(([id, one]) => [[`${TABLE}.${id}`, both(one.say)], ...Object.entries(KINDS[id] ?? {}).map(([kind, [called]]) => [`${TABLE}.${id}.${kind}`, both(called)])])), hours: '9:00–18:00', sizes: [320, 800, 1400],
    areas: [{ id: 'mill', name: say('Wexmoor', 'Wexmoor'), phone: '+44 20 7946 0100', place: 'mill' }, { id: 'quay', name: say('Harbour side', 'Khu cảng'), phone: '+44 20 7946 0101', place: 'quay' }],
    places: [{ id: 'mill', name: both(STORES.shop), address: '4 Mill Lane, Wexmoor', hours: { days: [1, 2, 3, 4, 5, 6], from: '09:00', until: '18:00' }, ...(pictures && dressed ? frontIn(pictures, 'mill') : {}) }, { id: 'quay', name: both(STORES.second), address: '21 Quayside, Wexmoor', hours: { days: [1, 2, 3, 4, 5, 6, 7], from: '09:00', until: '18:00' }, ...(pictures && dressed ? frontIn(pictures, 'quay') : {}) }, { id: 'back', name: both(STORES.back), address: '9 Foundry Yard, Wexmoor', store: true }],
    promises: [
      { id: 'mend', mark: 'shield', title: say('Two years of guarantee', 'Bảo hành hai năm'), note: say('We mend it or send another', 'Sửa hoặc đổi cái khác'), text: say('When something breaks within two years, we mend it or send another. Keep the order: that is all we need.', 'Hỏng trong hai năm, chúng tôi sửa hoặc đổi cái khác. Chỉ cần giữ lại đơn hàng.') },
      { id: 'back', mark: 'back', title: say('Send it back within 30 days', 'Đổi trả trong 30 ngày'), note: say('Unused, in its box', 'Chưa dùng, còn hộp'), text: say('Changed your mind? Send it back unused within 30 days and you get the price back.', 'Đổi ý? Gửi lại hàng chưa dùng trong 30 ngày, chúng tôi hoàn tiền.') },
      { id: 'help', mark: 'help', title: say('People who know the goods', 'Người am hiểu tư vấn'), note: say('Ring one of the shops', 'Gọi một trong hai cửa hàng') },
    ],
    ways: [{ id: 'door', name: say('To your door', 'Giao tận nhà'), price: coins(6, currency), free: coins(150, currency), days: [2, 4] }, { id: 'fetch', name: say('Fetch it from a shop', 'Nhận tại cửa hàng'), pickup: true, days: [1, 1] }],
    scenes: pictures ? [kitchenAt(pictures), livingAt(pictures)] : [LIVING], ...(pictures && dressed ? { art: artAt(pictures), stagePictures: Object.fromEntries(Object.entries(stagesAt(pictures)).map(([group, stage]) => [`${TABLE}.${group}`, stage])), lineups: lineupsAt(pictures), close: closeAt(pictures), panels: panelsAt(pictures) } : {}), closes: 16, pays: ['delivery', 'transfer'], bank: `${name}\nHarbour Bank, 00-11-22\n1234 5678`,
    seller: `${name}, 4 Mill Lane, Wexmoor. ${lang === 'vi' ? 'Ảnh sản phẩm' : 'Product photos'}: Amazon Berkeley Objects, CC BY 4.0.${pictures ? (lang === 'vi' ? ' Ảnh căn bếp và đồ bếp mới: vẽ riêng cho cửa hàng mẫu này.' : ' The kitchen and its new things: drawn for this example.') : ''}`,
  },
})
