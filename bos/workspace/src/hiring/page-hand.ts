// origin: siso build. The words an agent opens the page of the open jobs with. Found by the hands where it stands (`../hands/page-hands.ts`).
import type { PageHand } from '../hands/page-hands.ts'
import { jobsHand } from './hand.ts'

const jobs: PageHand = { pages: ['jobs', 'job', 'hiring', 'tuyen dung', 'viec lam'], write: jobsHand }
export default jobs
