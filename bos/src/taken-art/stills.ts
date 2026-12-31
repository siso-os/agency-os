// origin: siso build. White clay objects that stand on a plain colour: the cover of a page, an empty place, a step of a
// guide. They are the UI Hub's own (list.json); each is its own small file, loaded by the page that shows it.
export interface Still { name: string; url: string; about: { en: string; vi: string } }

export const STILLS: Still[] = [
  { name: 'shopfront', url: new URL('./clay/shopfront.webp', import.meta.url).href, about: { en: 'a little shop', vi: 'một cửa hàng nhỏ' } },
  { name: 'bag', url: new URL('./clay/bag.webp', import.meta.url).href, about: { en: 'a paper bag', vi: 'một túi giấy' } },
  { name: 'shopping-bags', url: new URL('./clay/shopping-bags.webp', import.meta.url).href, about: { en: 'two shopping bags', vi: 'hai túi mua hàng' } },
  { name: 'wallet', url: new URL('./clay/wallet.webp', import.meta.url).href, about: { en: 'a wallet', vi: 'một chiếc ví' } },
  { name: 'calendar', url: new URL('./clay/calendar.webp', import.meta.url).href, about: { en: 'a desk calendar', vi: 'lịch để bàn' } },
  { name: 'alarm-clock', url: new URL('./clay/alarm-clock.webp', import.meta.url).href, about: { en: 'an alarm clock', vi: 'đồng hồ báo thức' } },
  { name: 'chat', url: new URL('./clay/chat.webp', import.meta.url).href, about: { en: 'two speech bubbles', vi: 'hai bong bóng lời nói' } },
  { name: 'phone', url: new URL('./clay/phone.webp', import.meta.url).href, about: { en: 'a phone', vi: 'một chiếc điện thoại' } },
  { name: 'map-pin', url: new URL('./clay/map-pin.webp', import.meta.url).href, about: { en: 'a map pin', vi: 'ghim bản đồ' } },
  { name: 'taxi', url: new URL('./clay/taxi.webp', import.meta.url).href, about: { en: 'a small car', vi: 'một chiếc xe nhỏ' } },
  { name: 'train', url: new URL('./clay/train.webp', import.meta.url).href, about: { en: 'a train', vi: 'một đoàn tàu' } },
  { name: 'jar', url: new URL('./clay/jar.webp', import.meta.url).href, about: { en: 'a glass jar', vi: 'một lọ thủy tinh' } },
  { name: 'coffee-cup', url: new URL('./clay/coffee-cup.webp', import.meta.url).href, about: { en: 'a coffee cup', vi: 'một cốc cà phê' } },
  { name: 'noodle-bowl', url: new URL('./clay/noodle-bowl.webp', import.meta.url).href, about: { en: 'a bowl of noodles', vi: 'một tô mì' } },
  { name: 'sneakers', url: new URL('./clay/sneakers.webp', import.meta.url).href, about: { en: 'a pair of sneakers', vi: 'một đôi giày' } },
  { name: 'hotel', url: new URL('./clay/hotel.webp', import.meta.url).href, about: { en: 'a building', vi: 'một tòa nhà' } },
  { name: 'lantern', url: new URL('./clay/lantern.webp', import.meta.url).href, about: { en: 'a paper lantern', vi: 'một chiếc đèn lồng' } },
  { name: 'temple', url: new URL('./clay/temple.webp', import.meta.url).href, about: { en: 'a temple', vi: 'một ngôi đền' } },
]
export const stillOf = (name: string | undefined): Still | undefined => STILLS.find((one) => one.name === name)
