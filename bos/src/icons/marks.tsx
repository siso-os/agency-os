// origin: another SISO product, redrawn neutral. Three small marks that move while something happens, for a button or the end of a line:
//   SavingMark   it is being saved      DoneMark   it is done (writes itself once)      SendingMark   it is on its way
// They say nothing by themselves: put the word beside them. Someone who asked for less motion sees them standing still.
import { LoaderCircle } from './states.ts'
import { Check } from './arrows.ts'
import { Send } from './actions.ts'
import type { Icon, IconProps } from './draw.tsx'

const moving = (Mark: Icon, how: string) => ({ size = 16, className, ...rest }: IconProps) =>
  <Mark size={size} className={className ? `${how} ${className}` : how} {...rest} />

export const SavingMark = /* @__PURE__ */ moving(LoaderCircle, 'ds-mark-saving')
export const DoneMark = /* @__PURE__ */ moving(Check, 'ds-mark-done')
export const SendingMark = /* @__PURE__ */ moving(Send, 'ds-mark-sending')
