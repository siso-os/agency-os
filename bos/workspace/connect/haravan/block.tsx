// origin: siso build. Self-declared workspace block for a Haravan shop beside our own.
import { Store } from 'lucide-react'
import { late } from '../../src/base/late.ts'
import { go } from '../../src/base/words.ts'
import { lastSaid } from '../../src/own/ask.ts'
import { block, isOn } from '../../src/own/block.ts'
import { canEditProductPhotos } from './photo-rights.ts'

interface PhotoSummary {
  totalAllPending?: number
  missingPhotoCount?: number
  sync?: { lastReadAt?: number }
}

export default block((t) => ({
  id: 'haravan',
  label: t('Haravan', 'Haravan'),
  line: t(
    'Orders of your Haravan shop come in here, and it hears what is left',
    'Đơn của cửa hàng Haravan vào đây, và Haravan biết còn bao nhiêu hàng',
  ),
  icon: <Store />,
  deep: () => 0,
  page: late(() => import('./page.tsx')),
  asks(box) {
    const house = box.one('house', 'house')
    if (!house || !isOn(house, 'haravan')) return []
    const me = box.one('person', box.me)
    if (!me || !canEditProductPhotos(box, me)) return []
    const said = lastSaid<PhotoSummary>(box, 'haravan', '/photos?limit=1')
    const count = said?.totalAllPending ?? 0
    if (!count) return []
    const vi = house.lang === 'vi'
    const missing = said?.missingPhotoCount ?? 0
    return [{
      id: 'haravan-photos',
      title: vi ? `${count} ảnh sản phẩm chờ duyệt` : `${count} product photo${count === 1 ? '' : 's'} waiting`,
      line: missing
        ? (vi ? `${missing} sản phẩm chưa có ảnh` : `${missing} missing a photo`)
        : (vi ? 'Từ Haravan và tệp nhà cung cấp' : 'From Haravan and supplier files'),
      at: said?.sync?.lastReadAt ?? Date.now(),
      href: '#/haravan/photos',
      yes: {
        label: vi ? 'Mở duyệt ảnh' : 'Review photos',
        opens: true,
        run: () => go('haravan', 'photos'),
      },
    }]
  },
}))
