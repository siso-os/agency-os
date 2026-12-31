// origin: siso build. The made-up businesses, in the order a showroom shows them.
import type { Shelved } from '../business.ts'
import { clinic } from './clinic.tsx'
import { courier } from './courier.tsx'
import { law } from './law.tsx'
import { nursery } from './nursery.tsx'
import { rental } from './rental.tsx'
import { restaurant } from './restaurant.tsx'
import { roastery } from './roastery.tsx'
import { studio } from './studio.tsx'

export const MADE_UP: Shelved[] = [restaurant, rental, law, studio, clinic, courier, nursery, roastery]
