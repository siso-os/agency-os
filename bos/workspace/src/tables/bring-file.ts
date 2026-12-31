// origin: siso build. A file dropped or chosen on one page of tables, on its way to the page that looks into it.
import { go } from '../base/words.ts'

let waiting: File | undefined
export const bringFile = (file?: File) => { waiting = file; go('tables', 'bring') }
export const takeFile = () => { const file = waiting; waiting = undefined; return file }
