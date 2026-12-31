// origin: siso build. Everything about you, behind your face in the bar over a page. Its code comes right after the first page.
import { AccountMenu, type AccountMenuProps } from '@siso-blocks/bos'

export default function Me(props: Omit<AccountMenuProps, 'face' | 'side' | 'align'>) { return <AccountMenu {...props} side="bottom" align="end" /> }
