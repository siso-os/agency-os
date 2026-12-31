// uihub: ours — quiet skies for the frame. One SVG per workspace, coloured by the current house.
const skies = {
  dawn: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 360" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
<defs><radialGradient id="sky-dawn" cx="82%" cy="36%" r="56%"><stop stopColor="var(--tint)" stopOpacity=".16"/><stop offset=".52" stopColor="var(--tint-2)" stopOpacity=".06"/><stop offset="1" stopColor="var(--tint-2)" stopOpacity="0"/></radialGradient></defs>
<path fill="var(--sheet)" d="M0 0H960V360H0z"/><path fill="url(#sky-dawn)" d="M0 0H960V360H0z"/>
<circle cx="788" cy="149" r="54" fill="var(--tint)" opacity="0.24"/><path fill="var(--tint-2)" opacity="0.11" d="M0 235L248 213L362 225L525 190L568 195L629 167L726 192L839 158L884 172L960 139V360H0Z"/><path fill="var(--ink)" opacity="0.06" d="M0 290L198 233L294 257L382 246L510 267L685 213L752 218L910 173L960 183V360H0Z"/><path stroke="var(--tint)" opacity="0.18" fill="none" strokeWidth="1.5" d="M675 253h189m-113 12h142m-200 13h107m-31 16h76"/>
</svg>,
  folds: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 360" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
<defs><radialGradient id="sky-folds" cx="96%" cy="18%" r="56%"><stop stopColor="var(--tint)" stopOpacity=".16"/><stop offset=".52" stopColor="var(--tint-2)" stopOpacity=".06"/><stop offset="1" stopColor="var(--tint-2)" stopOpacity="0"/></radialGradient></defs>
<path fill="var(--sheet)" d="M0 0H960V360H0z"/><path fill="url(#sky-folds)" d="M0 0H960V360H0z"/>
<path fill="var(--tint-2)" opacity="0.055" d="M175 360L629 0H777L458 360Z"/><path fill="var(--tint)" opacity="0.08" d="M350 360L815 0H960L520 360Z"/><path fill="var(--ink)" opacity="0.035" d="M570 360L960 49V360Z"/><path stroke="var(--tint)" opacity="0.12" fill="none" strokeWidth="1.5" d="M505 360L948 0M540 360L960 19"/>
</svg>,
  garden: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 360" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
<defs><radialGradient id="sky-garden" cx="81%" cy="60%" r="56%"><stop stopColor="var(--tint)" stopOpacity=".16"/><stop offset=".52" stopColor="var(--tint-2)" stopOpacity=".06"/><stop offset="1" stopColor="var(--tint-2)" stopOpacity="0"/></radialGradient></defs>
<path fill="var(--sheet)" d="M0 0H960V360H0z"/><path fill="url(#sky-garden)" d="M0 0H960V360H0z"/>
<path fill="var(--tint)" opacity="0.13" d="M919 360Q731 329 723 137Q905 150 919 360M920 360Q830 128 960 32V360Z"/><path fill="var(--tint-2)" opacity="0.11" d="M817 360Q697 223 537 256Q663 367 817 360M925 360Q952 204 960 201V360Z"/><path stroke="var(--ink)" opacity="0.07" fill="none" strokeWidth="1.5" d="M907 360Q837 245 770 188M932 286Q914 160 951 83M793 355Q691 292 583 269"/>
</svg>,
  harbour: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 360" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
<defs><radialGradient id="sky-harbour" cx="74%" cy="45%" r="56%"><stop stopColor="var(--tint)" stopOpacity=".16"/><stop offset=".52" stopColor="var(--tint-2)" stopOpacity=".06"/><stop offset="1" stopColor="var(--tint-2)" stopOpacity="0"/></radialGradient></defs>
<path fill="var(--sheet)" d="M0 0H960V360H0z"/><path fill="url(#sky-harbour)" d="M0 0H960V360H0z"/>
<path fill="var(--ink)" opacity="0.045" d="M0 295H392V258H468V283H523V235H561V198H592V242H683V180H708V222H749V162H782V120L786 94L790 120V162H803V243H843V139H916V184H960V360H0Z"/><path fill="var(--tint-2)" opacity="0.1" d="M0 333L635 273L798 290L960 235V360H0Z"/><circle cx="687" cy="159" r="68" fill="var(--tint)" opacity="0.13"/><path stroke="var(--tint)" opacity="0.18" fill="none" strokeWidth="1.5" d="M519 302H715M717 317H864M560 326H668"/>
</svg>,
  moon: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 360" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
<defs><radialGradient id="sky-moon" cx="80%" cy="24%" r="56%"><stop stopColor="var(--tint)" stopOpacity=".16"/><stop offset=".52" stopColor="var(--tint-2)" stopOpacity=".06"/><stop offset="1" stopColor="var(--tint-2)" stopOpacity="0"/></radialGradient></defs>
<path fill="var(--sheet)" d="M0 0H960V360H0z"/><path fill="url(#sky-moon)" d="M0 0H960V360H0z"/>
<path fill="var(--tint)" opacity="0.29" d="M812 68a50 50 0 1 1-62 65a48 48 0 0 0 62-65"/><path fill="var(--ink)" opacity="0.05" d="M0 236Q210 174 453 245T960 176V360H0Z"/><path fill="var(--tint-2)" opacity="0.1" d="M0 294Q220 242 498 289T960 238V360H0Z"/><path stroke="var(--tint)" opacity="0.18" fill="none" strokeWidth="1.5" d="M553 131l88-49M852 162l42-23"/><circle cx="895" cy="63" r="2" fill="var(--tint)" opacity="0.15"/><circle cx="714" cy="65" r="3" fill="var(--tint)" opacity="0.15"/><circle cx="683" cy="170" r="2" fill="var(--tint)" opacity="0.15"/><circle cx="614" cy="42" r="2" fill="var(--tint)" opacity="0.15"/>
</svg>,
  orbit: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 360" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
<defs><radialGradient id="sky-orbit" cx="96%" cy="88%" r="56%"><stop stopColor="var(--tint)" stopOpacity=".16"/><stop offset=".52" stopColor="var(--tint-2)" stopOpacity=".06"/><stop offset="1" stopColor="var(--tint-2)" stopOpacity="0"/></radialGradient></defs>
<path fill="var(--sheet)" d="M0 0H960V360H0z"/><path fill="url(#sky-orbit)" d="M0 0H960V360H0z"/>
<path stroke="var(--tint)" opacity="0.16" fill="none" strokeWidth="1.5" d="M561 360A358 358 0 0 1 960 5M621 360A298 298 0 0 1 960 65M680 360A239 239 0 0 1 960 124"/><circle cx="748" cy="114" r="7" fill="var(--tint-2)" opacity="0.42"/><circle cx="923" cy="322" r="143" fill="var(--ink)" opacity="0.04"/><circle cx="923" cy="322" r="98" fill="var(--tint-2)" opacity="0.075"/>
</svg>,
  silk: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 360" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
<defs><radialGradient id="sky-silk" cx="97%" cy="8%" r="56%"><stop stopColor="var(--tint)" stopOpacity=".16"/><stop offset=".52" stopColor="var(--tint-2)" stopOpacity=".06"/><stop offset="1" stopColor="var(--tint-2)" stopOpacity="0"/></radialGradient></defs>
<path fill="var(--sheet)" d="M0 0H960V360H0z"/><path fill="url(#sky-silk)" d="M0 0H960V360H0z"/>
<path fill="var(--tint)" opacity="0.07" d="M319 0C629 46 416 201 960 306V0Z"/><path fill="var(--tint-2)" opacity="0.08" d="M452 0C686 94 617 221 960 264V0Z"/><path fill="var(--ink)" opacity="0.045" d="M611 0C781 68 736 169 960 195V0Z"/><path stroke="var(--tint)" opacity="0.15" fill="none" strokeWidth="1.5" d="M438 0C647 55 588 225 960 271M490 0C710 103 673 218 960 244"/>
</svg>,
  tide: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 360" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
<defs><radialGradient id="sky-tide" cx="93%" cy="80%" r="56%"><stop stopColor="var(--tint)" stopOpacity=".16"/><stop offset=".52" stopColor="var(--tint-2)" stopOpacity=".06"/><stop offset="1" stopColor="var(--tint-2)" stopOpacity="0"/></radialGradient></defs>
<path fill="var(--sheet)" d="M0 0H960V360H0z"/><path fill="url(#sky-tide)" d="M0 0H960V360H0z"/>
<path fill="var(--tint)" opacity="0.09" d="M0 333C255 94 611 408 960 62V360H0Z"/><path fill="var(--tint-2)" opacity="0.08" d="M0 346C270 122 611 435 960 122V360H0Z"/><path stroke="var(--ink)" opacity="0.055" fill="none" strokeWidth="1.5" d="M0 320C255 80 611 395 960 47M0 301C255 61 611 376 960 28"/>
</svg>,
}

const byPlace: Record<string, keyof typeof skies> = {
  orders: 'harbour', inbox: 'tide', money: 'folds', calendar: 'moon', day: 'dawn',
  customers: 'garden', people: 'garden', settings: 'orbit',
}

export function Sky({ place }: { place: string }) {
  return <div className="ws-sky" aria-hidden="true">{skies[byPlace[place] ?? 'silk']}</div>
}
