// What each module of an agency lays in the made-up one (open.ts), in this order: a later part sees what the earlier ones laid.
import type { Held } from '../../base/model.ts'
import { coverOf } from './cover.ts'
import { careOf } from './care.ts'
import type { Agency } from './open.ts'
import { studioOf } from './studio.ts'
import { bespokeOf } from './bespoke.ts'
import { retainerOf } from './retainer.ts'
import { sampleStores } from '../../stores/sample.ts'
import { newsSample } from '../../briefingnews/sample.ts'

import { departmentsOf } from './departments.ts'
import { coachOf } from './coach.ts'
import { talentOf } from './talent.ts'
import { reachOf } from './reach.ts'
import { showsOf } from './shows.ts'
import { partnersOf } from './partners.ts'
import { questsOf } from './quests.ts'
import { saidOf } from './said.ts'
import { movingOf } from './moving.ts'
import { jobsOf } from './jobs.ts'
import { rotaOf } from './rota.ts'
import { docsOf } from './docs.ts'
import { waysOf } from './ways.ts'
import { checksOf } from './checks.ts'
import { flowOf } from './flow.ts'
import { outsideOf } from './outside.ts'
import { filesOf } from './files.ts'
import { payOf } from './pay.ts'
import { repeatsOf } from './repeats.ts'
import { dailyOf } from './daily.ts'
import { dayOf } from './day.ts'
import { accountsOf } from './accounts.ts'

import { claimsOf, clientroomsOf, clientworkOf, driveOf, postsOf, shareOf } from './clientwork.ts'
import { trainingOf } from './training.ts'
import { rolesOf } from './roles.ts'
import { purseOf } from './purse.ts'
export const PARTS: ((a: Agency) => Held)[] = [
  saidOf,
  departmentsOf,
  studioOf,
  bespokeOf,
  coverOf,
  retainerOf,
  ({ now }) => sampleStores(now),
  rotaOf,
  coachOf,
  careOf,
  talentOf,
  reachOf,
  showsOf,
  partnersOf,
  questsOf,
  movingOf,
  jobsOf,
  docsOf,
  waysOf,
  checksOf,
  flowOf,
  outsideOf,
  filesOf,
  repeatsOf,
  // Before the pay: an agreed sale claim is on the month’s pay, and the wages bill in Money counts it.
  claimsOf,
  shareOf,
  payOf,
  dailyOf,
  dayOf,
  accountsOf,
  clientworkOf,
  driveOf,
  postsOf,
  clientroomsOf,
  trainingOf,
  ({ now, house }) => newsSample(now, house.lang === 'vi' ? 'vi' : 'en', 'iris'),
  // After every bill and payment: the bank shows what they moved.
  purseOf,
  // Last: it reads the tables everybody else laid.
  rolesOf,
]
