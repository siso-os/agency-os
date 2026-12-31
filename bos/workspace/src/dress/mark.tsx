// origin: siso build. The one button into Customize, for a first page that is not laid out of cards.
import { HomeBoardToggle } from '../home-board/index.ts'
import { turnDress, useDressOpen } from './open.ts'

export function CustomizeMark() { const open = useDressOpen(); return <HomeBoardToggle open={open} onToggle={turnDress} /> }
