// origin: siso build. The words an agent opens the newsletter with. Found by the hands where it stands (`../hands/page-hands.ts`).
import type { PageHand } from '../hands/page-hands.ts'
import { newsHand } from './hand.ts'

const letters: PageHand = { pages: ['newsletter', 'newsletters', 'news', 'thu gui khach'], write: newsHand }
export default letters
