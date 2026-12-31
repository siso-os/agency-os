// origin: siso build. The made-up company in clothes of its own, as an agent proposes it: a logo drawn for it, and the colour, the frame and the
// letters that go with it. Drawn in lines, so it looks the same on every machine.
import { logoFrom } from '@siso-blocks/bos'
import type { House } from './base/model.ts'

const LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 566 100"><circle cx="38" cy="50" r="36" fill="#6a35f2"/><circle cx="78" cy="50" r="36" fill="#ff8f66"/><path d="M58 20.07A36 36 0 0 1 58 79.93A36 36 0 0 1 58 20.07Z" fill="#2b1250"/><path fill="none" stroke="#2b1250" stroke-width="13" d="M190.1 33.3A25 25 0 1 0 190.1 66.7M210.5 50A25 25 0 1 0 260.5 50A25 25 0 1 0 210.5 50M283.5 81.5V18.5M283.5 81.5V40A15 15 0 0 1 313.5 40V81.5M313.5 40A15 15 0 0 1 343.5 40V81.5M366.5 81.5V18.5M366.5 81.5V40A15 15 0 0 1 396.5 40V81.5M396.5 40A15 15 0 0 1 426.5 40V81.5M448.5 50A25 25 0 1 0 498.5 50A25 25 0 1 0 448.5 50M521.5 81.5V18.5M521.5 81.5V43A18 18 0 0 1 557.5 43V81.5"/></svg>'
export const inItsOwn = (house: House): House => ({ ...house, logo: logoFrom(LOGO).logo, look: '#6a35f2', frame: 'colour', letters: 'round' })
