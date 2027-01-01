// origin: siso build. Registry of built-in daily shop job handlers.
// Each job lives in its own file and registers here so the single `shop-jobs` step
// in `server/server.ts` executes all enabled jobs without a second scheduler.
import { marketingDraftJob } from './marketing-draft.ts'
import { moneyWatchJob } from './money-watch.ts'
import { ordersWatchJob } from './orders-watch.ts'
import { ownerMorningJob } from './owner-morning.ts'
import { productDataJob } from './product-data.ts'
import type { ShopJobHandler } from './runner.ts'
import type { ShopJobId } from './spec.ts'
import { supplierFilesJob } from './supplier-files.ts'

export const SHOP_JOB_HANDLERS: Partial<Record<ShopJobId, ShopJobHandler>> = {
  product_data: productDataJob,
  supplier_files: supplierFilesJob,
  orders_watch: ordersWatchJob,
  money_watch: moneyWatchJob,
  marketing_draft: marketingDraftJob,
  owner_morning: ownerMorningJob,
}
