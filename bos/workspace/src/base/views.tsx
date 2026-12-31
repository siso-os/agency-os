// origin: siso build. The views of a list side by side, each with its count: "To do 22", "All 906". A strip that scrolls cuts one of them at its edge, and
// "All 9" is a wrong number people believe. Here only whole views are shown, the one that is on is always among them, and the others wait behind a More
// button with their full counts. As wide as its views where there is room, and then nothing is hidden. Same props as `SegmentedControl`.
import { MoreMenu } from '@siso-blocks/bos/desk'
import { SegmentedControl, type SegmentedControlProps } from '@siso-blocks/bos/ui'
import { useWhole } from './use-whole.ts'
import { words } from './words.ts'
import './views.css'

const useT = words({ more: 'More views' }, { more: 'Mục khác' })

export function Views({ options, value, onValueChange, ...rest }: SegmentedControlProps) {
  const t = useT(), { box, full, waits } = useWhole({ options, value })
  return (
    <div ref={box} className="ws-whole">
      <div className="ws-whole-room" aria-hidden="true"><i ref={full} /></div>
      <div className="ws-whole-row">
        <SegmentedControl {...rest} options={options} value={value} onValueChange={onValueChange} />
        <MoreMenu label={t.more} items={options.map((one) => waits.includes(one.value) && { id: one.value, label: one.accessory ? <>{one.label} {one.accessory}</> : one.label, onSelect: () => onValueChange(one.value) })} />
      </div>
    </div>
  )
}
