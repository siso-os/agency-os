import type { SaidSpec } from '../base/said-kind.ts'
import type { PriceRun } from './batch.ts'

export const runStory: SaidSpec<PriceRun> = {
  worth: 'any', reach: 'rows', says: 'no', wall: 'open', where: () => ({ path: 'goods/batches' }),
  told: {
    en: { new: 'Changed prices in {name}|Change prices in {name}', changed: 'Changed {name}', gone: 'Removed {name}' },
    vi: { new: 'Đổi giá theo đợt {name}', changed: 'Sửa {name}', gone: 'Xoá {name}' },
    about: run => ({ name: run.id, where: '', at: '' }),
  },
}
