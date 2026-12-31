// origin: siso build. How somebody heard of us. The order keeps the word itself, not what it is called, so it counts the same in every language.
export const HEARD = ['again', 'friend', 'passing', 'search', 'social', 'video', 'market', 'paper'] as const
const EN = { again: 'Bought here before', friend: 'A friend told them', passing: 'Walked past', search: 'Searched the web', social: 'Social media', video: 'A video', market: 'An online market', paper: 'A leaflet or an advert' }
const VI: typeof EN = { again: 'Đã từng mua', friend: 'Bạn bè giới thiệu', passing: 'Đi ngang qua', search: 'Tìm trên mạng', social: 'Mạng xã hội', video: 'Xem video', market: 'Sàn thương mại', paper: 'Tờ rơi, quảng cáo' }
export const heardWords = (one: string, lang: string): string => (lang === 'vi' ? VI : EN)[one as keyof typeof EN] ?? one
