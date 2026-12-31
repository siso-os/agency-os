// origin: siso build
// Public exports for the Agency OS awards family: medals, tilting cards, progression badges, quest bars and shelves.
export { Award } from './award.tsx'
export { AwardCard } from './award-card.tsx'
export { AwardWall } from './award-wall.tsx'
export { Cabinet, TrophyArt, type CabinetFinish, type CabinetItem, type CabinetProps } from './cabinet.tsx'
export { Level, Rank, Streak, QuestBar, type LevelProps, type RankProps, type StreakProps } from './progression.tsx'
export { AWARDS, AWARD_LIST, AWARD_NAMES, isAwardName } from './catalog.ts'
export type {
  AwardCardProps,
  AwardMounting,
  AwardName,
  AwardProps,
  AwardShapeKind,
  AwardSpec,
  AwardTier,
  AwardWallItem,
  AwardWallProps,
  PrizeKind,
  QuestBarProps,
  QuestStop,
} from './types.ts'
export { LiftOut } from './lift.tsx'
export { TurningTrophy, type TurningTrophyProps } from './turning.tsx'
