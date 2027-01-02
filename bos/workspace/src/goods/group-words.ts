// origin: siso build. The words of a product with variants, in the list.
import { words } from '../base/words.ts'

export const useLabels=words({
  variants:'Variants', remove:'Remove from group', removed:'Removed from group', varies:'Varies',
  out:'{n} sold out', low:'{n} low', blank:'{n} not counted', online:'{n} of {all} online',
  hereShort:'in stock', outShort:'out', askShort:'ask',
},{
  variants:'Biến thể', remove:'Tách khỏi nhóm', removed:'Đã tách khỏi nhóm', varies:'Khác nhau',
  out:'{n} hết hàng', low:'{n} sắp hết', blank:'{n} chưa đếm', online:'{n}/{all} trên web',
  hereShort:'sẵn', outShort:'hết', askShort:'liên hệ',
})
