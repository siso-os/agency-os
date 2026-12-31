// origin: siso build. The made-up home shop on the web: how it brings things, where it is found, and what it promises. The goods, prices and
// stock are the workspace's own.
import type { Lang, Site } from '../../base/model.ts'
import { newKey } from '../../doors/keys.ts'
import type { Said } from '../../shop/settings.ts'
import { coins } from './goods.ts'
import { LIVING } from './room.ts'
import { STORES, type Both } from './words.ts'

const both = ([en, vi]: Both): Said => ({ en, vi }), say = (en: string, vi: string): Said => ({ en, vi })
export const frontOf = ({ lang, currency, name, by, start }: { lang: Lang; currency: string; name: string; by: string; start: number }): Site => ({
  id: 'shop', kind: 'shop', key: newKey(), on: true, by, at: start,
  shop: {
    tagline: say('Things for the home', 'Đồ dùng cho ngôi nhà'), title: say('A home you like to come back to', 'Ngôi nhà bạn muốn về'), line: say('Sofas, lamps, rugs and everything on the table, from two shops and one back store.', 'Sofa, đèn, thảm và mọi thứ trên bàn ăn, từ hai cửa hàng và một kho.'),
    langs: lang === 'vi' ? ['vi', 'en'] : ['en', 'vi'], hours: '9:00–18:00', sizes: [320, 800, 1400],
    areas: [{ id: 'mill', name: say('Wexmoor', 'Wexmoor'), phone: '+44 20 7946 0100', place: 'mill' }, { id: 'quay', name: say('Harbour side', 'Khu cảng'), phone: '+44 20 7946 0101', place: 'quay' }],
    places: [{ id: 'mill', name: both(STORES.shop), address: '4 Mill Lane, Wexmoor' }, { id: 'quay', name: both(STORES.second), address: '21 Quayside, Wexmoor' }, { id: 'back', name: both(STORES.back), address: '9 Foundry Yard, Wexmoor', store: true }],
    promises: [
      { id: 'mend', mark: 'shield', title: say('Two years of guarantee', 'Bảo hành hai năm'), note: say('We mend it or send another', 'Sửa hoặc đổi cái khác'), text: say('When something breaks within two years, we mend it or send another. Keep the order: that is all we need.', 'Hỏng trong hai năm, chúng tôi sửa hoặc đổi cái khác. Chỉ cần giữ lại đơn hàng.') },
      { id: 'back', mark: 'back', title: say('Send it back within 30 days', 'Đổi trả trong 30 ngày'), note: say('Unused, in its box', 'Chưa dùng, còn hộp'), text: say('Changed your mind? Send it back unused within 30 days and you get the price back.', 'Đổi ý? Gửi lại hàng chưa dùng trong 30 ngày, chúng tôi hoàn tiền.') },
      { id: 'help', mark: 'help', title: say('People who know the goods', 'Người am hiểu tư vấn'), note: say('Ring one of the shops', 'Gọi một trong hai cửa hàng') },
    ],
    ways: [{ id: 'door', name: say('To your door', 'Giao tận nhà'), price: coins(6, currency), free: coins(150, currency), days: [2, 4] }, { id: 'fetch', name: say('Fetch it from a shop', 'Nhận tại cửa hàng'), pickup: true, days: [1, 1] }],
    scenes: [LIVING], closes: 16, pays: ['delivery', 'transfer'], bank: `${name}\nHarbour Bank, 00-11-22\n1234 5678`,
    seller: `${name}, 4 Mill Lane, Wexmoor. ${lang === 'vi' ? 'Ảnh sản phẩm' : 'Product photos'}: Amazon Berkeley Objects, CC BY 4.0.`,
  },
})
