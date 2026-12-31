#!/usr/bin/env node
// Puts other people's open charts and parts on the shelf: each library's files once, however many of its charts share them, its
// licence beside them, and shelf/catalogue.json saying what each one is.
//   STAGE=/tmp/stage/out node shelf/intake/shelve.mjs       STAGE holds parts/<library>__<part>/ and charts.jsonl
// families.json says which charts, jobs.json which other parts, left-out.json which not and why. The colours a library brought are
// left behind: shelf/shelf.css gives every one of its names a colour of the kit.
import { legible, roles } from './roles.mjs'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'

const HERE = import.meta.dirname, SHELF = resolve(HERE, '..'), STAGE = resolve(process.env.STAGE ?? 'stage'), PARTS = join(STAGE, 'parts')
const read = (file) => readFileSync(file, 'utf8'), json = (name) => JSON.parse(read(join(HERE, `${name}.json`))), walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((one) => one.isDirectory() ? walk(join(dir, one.name)) : [join(dir, one.name)])
const FAMILIES = json('families'), LEFT_OUT = json('left-out'), JOBS = json('jobs'), LIBRARIES = json('libraries')
// Arc UI is here whole, each part under what it is for.
const ARC = new Map(Object.entries(json('arc')).filter(([kind]) => kind !== '_').flatMap(([kind, names]) => names.split(' ').map((name) => [`arc:${name}`, kind])))

/** A stylesheet that only names colours: shelf.css names them all, so it is not kept. */
const onlyNames = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@(theme inline|keyframes skeleton|utility [\w-]+) \{(?:[^{}]|\{[^{}]*\})*\}|(:root|\.dark|\.grid) \{[^}]*\}|@plugin [^;]+;/g, '').trim() === ''
/** The one file where a library keeps its colours; colours/<library>.css writes the kit's look in its names. */
const LOOK = { arc: 'arc/foundation.css', chartslibraryui: 'charts/core/charts.css', creance: 'lib/creance/tokens.css' }
const look = (lib) => read(join(HERE, 'colours', `${lib}.css`))
/** A page that follows the computer wears no data-mode, so each of Arc's dark rules is said a second time for that. */
const night = (css) => css.replace(/([^{};]*)\{([^{}]*)\}/g, (rule, who, how) => { const names = who.replace(/\/\*[\s\S]*?\*\//g, '').trim(); return /(?:^|[\s,(]):root\[data-mode="dark"\]|:global\(\[data-mode="dark"\]\)/.test(names) ? `${rule}\n@media (prefers-color-scheme: dark) { ${names.replace(/:global\(\[data-mode="dark"\]\)/g, ':global(:root:not([data-mode="light"]))').replaceAll(':root[data-mode="dark"]', ':root:not([data-mode="light"])')} {${how}} }` : rule })

/** Arc writes --accent and means the strong colour; the page's --accent is the soft one. So Arc's names all get arc- in front. */
const arcNames = new Set(['series-1', 'series-2', 'series-3', 'series-4'])
const arc = (text) => text.replace(/--([a-z][\w-]*)/g, (all, name) => (arcNames.has(name) ? `--arc-${name}` : all))
/** These libraries write the words on a solid state colour the way the others write the words on its tint. */
const ON_SOLID = ['dashral', 'themesdev']
/** Arc's icons come from a package of five thousand; these are the same ones in the set the kit draws. */
const ICONS = { ArrowUp02: 'ArrowUp', ArrowRight02: 'ArrowRight', ArrowRight01: 'ChevronRight', ArrowDown01: 'ChevronDown', ArrowUp01: 'ChevronUp', ArrowShrink02: 'Minimize2', ArrowExpand02: 'Maximize2', Loading03: 'LoaderCircle', Tick02: 'Check', AlertCircle: 'CircleAlert', File01: 'File', FileZip: 'FileArchive', Cancel01: 'X', Search01: 'Search', PencilEdit02: 'Pencil',
  Add01: 'Plus', Alert02: 'TriangleAlert', ArrowDown02: 'ArrowDown', ArrowLeft01: 'ChevronLeft', ArrowLeft02: 'ArrowLeft', ArrowUpRight01: 'ArrowUpRight', Attachment01: 'Paperclip', BubbleChat: 'MessageCircle', Building02: 'Building2', Calendar03: 'Calendar', Call: 'Phone', CancelCircle: 'CircleX', Chart: 'ChartColumn', Clock01: 'Clock', Copy01: 'Copy', Delete02: 'Trash2', Download01: 'Download', DragDropVertical: 'GripVertical', Dropper: 'Pipette', Eraser01: 'Eraser', File02: 'FileText', Folder01: 'Folder', Heading01: 'Heading1', Heading02: 'Heading2', Heading03: 'Heading3',
  InformationCircle: 'Info', LayoutTable01: 'Table', LeftToRightListBullet: 'List', LeftToRightListNumber: 'ListOrdered', Link02: 'Link', LockKey: 'Lock', Logout01: 'LogOut', Mail01: 'Mail', Megaphone01: 'Megaphone', MinusSign: 'Minus', Moon02: 'Moon', MoonEclipse: 'Eclipse', Moonset: 'MoonStar', Notification02: 'Bell', Paragraph: 'Pilcrow', Redo02: 'Redo2', Settings01: 'Settings', SourceCode: 'Code', SourceCodeSquare: 'SquareCode', Stop: 'Square', Sun03: 'Sun', SunCloud02: 'CloudSun', TextBold: 'Bold', TextItalic: 'Italic', TextStrikethrough: 'Strikethrough', TickDouble02: 'CheckCheck', Undo02: 'Undo2', Unlink02: 'Unlink', UserGroup: 'Users' }
const ICON = `import type { LucideIcon } from "lucide-react";\n\n/** Decorative icon. Put the accessible name on the enclosing control. */\nexport function Icon({ icon: Mark, size = 16, className }: { icon: LucideIcon; size?: 14 | 16 | 18 | 20; className?: string }) {\n  return <Mark size={size} strokeWidth={1.6} className={className} aria-hidden="true" />;\n}\n`
/** shadcn's newer parts take `cn` from a package of that name; the kit has it in a file. */
/** A canvas wants numbers. This turns any colour the page knows, a role too, into them, once for each look. */
const GLOBE_INKS = `const inks = new Map<string, [number, number, number]>();
function rgb(colour: string): [number, number, number] {
  const root = document.documentElement, key = [colour, root.dataset.look, root.dataset.mode, root.className].join("|"), had = inks.get(key);
  if (had) return had;
  const ink = document.body.appendChild(document.createElement("span")), dot = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  ink.style.color = colour; dot.fillStyle = getComputedStyle(ink).color; dot.fillRect(0, 0, 1, 1); ink.remove();
  const [r = 0, g = 0, b = 0] = dot.getImageData(0, 0, 1, 1).data;
  inks.set(key, [r, g, b]);
  return [r, g, b];
}
`
const AVATARS = `/** The picture of someone who gave none: their initials, on a colour that stays theirs. */
export function v2Avatar(seed: string | number, size: 96 | 192 = 96): string {
  const words = String(seed).split(/[\\s-]+/).filter(Boolean), letters = words.slice(0, 2).map((word) => word[0]!.toUpperCase()).join("");
  let hue = 0;
  for (const letter of String(seed).toLowerCase().replace(/\\s+/g, "-")) hue = (hue * 31 + letter.charCodeAt(0)) % 360;
  return \`data:image/svg+xml,\${encodeURIComponent(\`<svg xmlns="http://www.w3.org/2000/svg" width="\${size}" height="\${size}" viewBox="0 0 48 48"><rect width="48" height="48" fill="hsl(\${hue} 42% 42%)"/><text x="24" y="25" fill="#fff" font-family="system-ui,sans-serif" font-size="18" font-weight="600" text-anchor="middle" dominant-baseline="middle">\${letters}</text></svg>\`)}\`;
}
export const v2Avatars = ["Emma Collins", "Marcus Johnson", "Jasmine Brooks", "Olivia Bennett", "Sofia Ramirez", "Ryan Sullivan"].map((name) => v2Avatar(name));
`
const UTILS = 'import { type ClassValue, clsx } from "clsx";\nimport { twMerge } from "tailwind-merge";\n\nexport const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));\n'
function dress(lib, rel, text) {
  text = text.replace(/^\/\/ uihub:.*\n/, '')
  if (rel === 'lib/utils.ts' && /from ["']cn["']/.test(text)) text = UTILS + text.replace(/^.*from ["']cn["'];?\n?/gm, '')
  text = text.replace(/from ["']cn["']/g, () => { const to = relative(dirname(rel), 'lib/utils'); return `from "${to.startsWith('.') ? to : `./${to}`}"` })
    .replace(/import \{([^}]*)\} from "@hugeicons\/core-free-icons"/g, (_, names) => `import {${names.replace(/(\w+)Icon(?: as (\w+))?/g, (all, name, as) => `${ICONS[name] ?? name} as ${as ?? `${name}Icon`}`)}} from "lucide-react"`)
  if (lib === 'arc' && rel === 'arc/lib/icons.tsx') return ICON
  if (lib === 'arc' && rel === LOOK.arc) {
    const own = text.slice(0, text.indexOf('\n}', text.indexOf(':root {')) + 2).replace(/^  color-scheme:.*\n/m, '')
    for (const [, name] of own.matchAll(/--([a-z][\w-]*):/g)) if (!name.startsWith('arc-')) arcNames.add(name)
    // Its badges and kinds of text are written after its themes, which stay behind.
    return arc(own + text.slice(text.indexOf('\n:where(:root) {'))) + look(lib)
  }
  // Someone's photo off its own site, by name: a person without a picture has initials instead.
  if (lib === 'arc' && rel === 'arc/lib/v2-avatars.ts') return AVATARS
  if (lib === 'arc' && rel.endsWith('.css')) text = night(text.replaceAll('[data-theme="dark"]', '[data-mode="dark"]'))
  // Pictures on its maker's own site: the row draws a face from the name when there is none.
  if (lib === 'ssych' && rel === 'ui/inbox.tsx') text = text.replace(/, image: "\/lab-icons\/[^"]+"/g, '')
  // The sound's bars are painted on a canvas, which cannot read a role by its name.
  if (lib === 'watermelon') text = text.replaceAll('"#e5e7eb"', '"var(--border-strong)"').replaceAll('"#3b82f6"', '"var(--primary)"').replace('      wavesurfer = WaveSurfer.create({', '      const reader = waveformRef.current.appendChild(document.createElement("span")), seen = (colour: string) => { reader.style.color = colour; return getComputedStyle(reader).color; }, bars = seen(waveColor), played = seen(progressColor);\n      reader.remove();\n      wavesurfer = WaveSurfer.create({').replace(/(container: waveformRef\.current,\s+)waveColor,\s+progressColor,/, '$1waveColor: bars,\n        progressColor: played,')
  if (lib === 'hyperblur') text = text.replace(/var\(--font-grotesk, [^)]*\)/g, 'var(--sys-font-display)')
  // On a phone: a legend goes on to a second line, a drilled chart keeps to its card, and three gauges stand one under another.
  if (rel === 'ui/chart.tsx') text = text.replace('"flex items-center justify-center gap-4"', '"flex flex-wrap items-center justify-center gap-x-4 gap-y-1"')
  if (rel === 'charts/drilldown-chart.tsx') text = text.replace('"grid w-full gap-3"', '"grid w-full grid-cols-1 gap-3"')
  if (rel === 'c-gauge-chart-2/c-gauge-chart-2.tsx') text = text.replace('max-w-lg grid-cols-3', 'max-w-lg grid-cols-1 sm:grid-cols-3')
  if (lib === 'dashral') text = text.replace('"flex-1 text-center tabular-nums"', '"flex min-w-0 flex-1 justify-center tabular-nums"')
  // Its words are painted on a canvas, which knows no font until it is told the page's.
  if (lib === 'evilcharts') text = text.replaceAll('echarts.init(mount, null, {', 'echarts.init(mount, { textStyle: { fontFamily: getComputedStyle(mount).fontFamily } }, {')
  // It folds by the screen's width, and we also draw it in a narrow column on a wide screen.
  if (lib === 'arc' && rel.endsWith('filter-toolbar.module.css')) text = text.replace('.toolbar { position: relative; display: flex;', '.toolbar { position: relative; display: flex; flex-wrap: wrap;').replace('.frame { min-width: 0; flex: 1; }', '.frame { min-width: 0; flex: 1 1 180px; }')
  // Its reader is fetched from someone else's server; ours comes with the app.
  if (rel === 'pdf-viewer/pdf-viewer.tsx') text = text.replace(/pdfjs\.GlobalWorkerOptions\.workerSrc = .*/, 'pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();')
  // Written for older packages than these.
  if (lib === 'shadcn-ui') text = text.replace(/onValueChange=\{(set\w+)\}/g, 'onValueChange={(value) => value && $1(value)}').replace(/new Date\(value\)\.toLocale/g, 'new Date(value as string).toLocale')
    .replace(/(<ChartLegend)\s+content=\{<ChartLegendContent([^/]*)\/>\}\s+className="([^"]*)"\s*\/>/g, '$1 content={<ChartLegendContent$2className="$3" />} />').replace(/(<ChartLegend) className="([^"]*)" content=\{<ChartLegendContent \/>\} \/>/g, '$1 content={<ChartLegendContent className="$2" />} />')
  // Its canvases read a colour as text. Ours is light-dark(…), which only the browser can work out: ask it.
  if (lib === 'evilcharts' && rel.endsWith('ui/echarts-chart.tsx')) text = text.replace('  const series: Record<string, string[]> = {};\n', '  const series: Record<string, string[]> = {}, reader = container.appendChild(document.createElement("span"));\n').replace('slots.push(raw ? normalizeColor(raw)', 'reader.style.color = raw;\n      slots.push(raw ? normalizeColor(getComputedStyle(reader).color)').replace('  const probe = document.createElement("span");', '  reader.remove();\n  const probe = document.createElement("span");')
  if (rel === 'ui/matrix-ticker-board.tsx') text = text.replace(/cs\.getPropertyValue\("(--[\w-]+)"\)\.trim\(\) \|\| "#[0-9a-f]+"/g, 'seen("$1")').replace('      const cs = getComputedStyle(wrap!)\n', '      const reader = wrap!.appendChild(document.createElement("span")), seen = (name: string) => { reader.style.color = `var(${name})`; return getComputedStyle(reader).color }\n').replace('      aura = inkIsLight(fg)\n', '      reader.remove()\n      aura = inkIsLight(fg)\n')
  if (lib === 'spimi' && rel.endsWith('route-globe.tsx') && rel.startsWith('spimi/')) text = text.replace(/function rgb\(hex: string\)[\s\S]*?\n\}\n/, GLOBE_INKS).replace('dotColor = "#efede6"', 'dotColor = "var(--foreground)"').replace('routeColor = "#e6ff5c"', 'routeColor = "var(--chart-1)"').replace('globeColor = "#16191f"', 'globeColor = "var(--card)"').replace('const dotRgb = L.dotColor;', 'const dotRgb = `rgb(${rgb(L.dotColor).join(",")})`;')
  // One pair of themes, light and dark, on the ground of the page.
  if (rel === 'ui/code-block.tsx' && lib === 'prompt-kit') text = text.replace('{ lang: language, theme }', '{ lang: language, ...(theme ? { theme } : { themes: { light: "github-light", dark: "github-dark" }, defaultColor: "light-dark()" as const }) }').replace('theme = "github-light",', 'theme,').replace('[&>pre]:py-4"', '[&>pre]:py-4 [&>pre]:bg-transparent!"')
  // Its sample brands' marks are fetched from its own site: give it yours.
  if (lib === 'arc' && rel.endsWith('logo-marquee.tsx') && !rel.startsWith('examples/')) text = text.replace(/(const exampleBrands: LogoMarqueeBrand\[\] = \[)[\s\S]*?\n\];/, '$1];')
  if (lib === 'creance' && /^creance\/[\w-]+\/\w+\.tsx$/.test(rel)) text = text.replace(/^(?=import )/m, "import '../../lib/creance/tokens.css';\nimport '../../lib/creance/base.css';\n")
  // Next.js's picture tag, for the rest of us.
  if (/from ["']next\/image["']/.test(text)) text = text.replace(/^import Image from ["']next\/image["'];?\n/m, '').replace(/^((?:import [\s\S]*?from .*|import ["'].*)\n)(?!import |  |\})/m, (all) => `${all}\nconst Image = ({ fill, unoptimized: _, style, ...rest }: React.ImgHTMLAttributes<HTMLImageElement> & { fill?: boolean; unoptimized?: boolean }) => <img {...rest} style={fill ? { position: "absolute", inset: 0, ...style } : style} />\n`)
  if (lib === 'arc') { const css = /^import \w+ from ["']\.\/[\w-]+\.module\.css["'];?$/m.exec(text)?.[0]; return arc(css ? text.replace(css, `import "${relative(dirname(rel), LOOK.arc)}";\n${css}`) : text) }
  if (rel === LOOK[lib]) return text + look(lib)
  if (lib === 'chartslibraryui' && /^charts\/[\w-]+\.tsx$/.test(rel)) return text.replace(/^(?=import )/m, 'import "./core/charts.css";\n')
  return ON_SOLID.includes(lib) ? text.replace(/(success|warning|info|destructive|highlight)-foreground/g, 'primary-foreground') : text
}

/** What a chart is for, by the words in its name; the first that fits. */
const KINDS = [['map', /map(?!ping|per)|globe|geo|route/], ['money moving', /candle|stock|ohlc|price|bollinger|returns/], ['flow', /sankey|funnel|flow|chord|waterfall|creance-chart/], ['inside', /treemap|tree|sunburst|circle-pack|org-chart|mosaic|nest/], ['time', /gantt|timeline|uptime|incident|seat/],
  ['dial', /gauge|dial|meter|speedo|bullet|battery|liquid/], ['days', /heat|calendar|contribution|activity|hexbin|binxy/], ['progress', /progress|xp-bar|steps|coverage|rings|radial/], ['share', /donut|pie|ring|rose|waffle|likert|category-bar|share|polar/], ['shape', /radar|spider/],
  ['spread', /histogram|box-|violin|density|ridge|beeswarm|contour|ecdf|error|bins|chart-range|voronoi/], ['dots', /scatter|bubble|quadrant/], ['small', /spark|mini|stat|kpi|delta/], ['change', /slope|bump|dumbbell|lollipop|rank/], ['hover card', /tooltip|legend|crosshair/], ['bars', /bar|column/], ['lines', /./]]
const pascal = (name) => name.split(/[^a-z0-9]+/i).filter(Boolean).map((word) => word[0].toUpperCase() + word.slice(1)).join('')
/** The name of what a file hands out to draw: its example, else the one named like the part. */
function drawn(text, name) {
  const names = [...text.matchAll(/export (?:async )?(?:function|const) ([A-Z]\w+)/g)].map(([, one]) => one).concat([...text.matchAll(/export \{([^}]+)\}/g)].flatMap(([, list]) => list.split(',').map((one) => one.trim().split(/\s+as\s+/).at(-1)).filter((one) => /^[A-Z]/.test(one)))), want = pascal(name)
  return names.find((one) => /(Demo|Example|Preview)$/.test(one)) ?? (/export default|as default/.test(text) ? 'default' : names.find((one) => one === want) ?? names.find((one) => want.startsWith(one) || one.startsWith(want)) ?? names[0])
}

/** A library's own name for a thing, said as a person would: "Chart bar active" is "Bar chart, active". What follows a dash explains, so it goes with the words. */
const PLAIN = { 'cnippet:c-chart-card-2': 'Card with a range to pick', 'cnippet:c-chart-card-3': 'Churn card', 'cnippet:c-combo-chart-3': 'Combo chart: trials and conversion', 'cnippet:v-chart-11': 'Stacked area, two series', 'cnippet:v-chart-12': 'Bars, lying and ranked', 'cnippet:v-chart-13': 'Donut with the total inside', 'cnippet:v-chart-14': 'Lines, three percentiles', 'cnippet:v-chart-15': 'Bars with a growth line', 'hyperblur:chart-line-graph': 'Line graph', 'arc:theme-switch-rise': 'Theme switcher, rising', 'arc:theme-switch-split': 'Theme switcher, splitting', 'arc:kbd': 'Keyboard keys' }
const cap = (text) => text.replace(/^[a-z]/, (one) => one.toUpperCase())
function said(row) {
  let title = (PLAIN[row.id] ?? row.title).replace(/\becharts /i, '').replace(/ \((?:Base UI|Radix)\)$/, '').replace(/^(?:Charts|Stat cards): /, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace('Hb A1c', 'HbA1c'), words = (row.desc ?? '').replace(/\s+/g, ' ').trim()
  const [head, tail] = title.split(/ — (.*)/)
  if (tail) { title = head; words = tail }
  title = title.replace(/^Chart (area|bar|line|pie|radar|radial|tooltip) (.+)$/i, '$1 chart $2').replace(/^(area|bar|line|pie|radar|radial|tooltip) chart (?!with |and )([\w -]+)$/i, (_, kind, rest) => `${kind} chart${/^(default|simple)$/i.test(rest) ? '' : `, ${rest}`}`)
  title = title.split(' ').map((word, i) => (i && /^[A-Z][a-z-]+$/.test(word) ? word.toLowerCase() : word)).join(' ')
  return { title: cap(title), says: cap(words.replace(/ — /g, ': ').replace(/—/g, ', ')) }
}
// Where a library is at home, for the rows that only know our own page about it.
const HOMES = { evilcharts: 'https://evilcharts.com', magicui: 'https://magicui.design', minidev: 'https://ui.minidev.pro', reui: 'https://reui.io', ssych: 'https://ui.ssych.com', watermelon: 'https://ui.watermelon.sh' }
// The usual word for a ring of light round a dot is also a client's name (bin/tenant-guard.mjs), so it goes by another here.
const plain = (text, word = 'aura') => text.replace(/h[a]lo/gi, (all) => (all === all.toUpperCase() ? word.toUpperCase() : all[0] === 'H' ? cap(word) : word))
const shelf = new Map(), catalogue = [], fits = (family, name) => family && new RegExp(family.take).test(name) && !(family.skip && new RegExp(family.skip).test(name))
const staged = ['charts', 'arc'].flatMap((list) => read(join(STAGE, `${list}.jsonl`)).trim().split('\n').map((line) => JSON.parse(line)))
for (const row of new Map(staged.map((row) => [row.id, row])).values()) {
  const [lib, name] = row.id.split(':'), use = ARC.get(row.id), job = use === 'charts' ? undefined : JOBS[row.id] ?? (use && [use, said(row).title])
  if (LEFT_OUT[row.id] || row.err || !(use || job || fits(FAMILIES[lib], name))) continue
  const from = join(PARTS, row.dir), own = new Map(), example = join(HERE, 'examples', lib, `${name}.tsx`)
  for (const file of walk(from).sort((a, z) => Number(z.endsWith('foundation.css')) - Number(a.endsWith('foundation.css')) || a.localeCompare(z))) {
    const rel = relative(from, file)
    // Some libraries hand out the same file twice, typed and not.
    if (rel.endsWith('.js') && existsSync(file.replace(/\.js$/, '.tsx')) || rel.endsWith('.js') && existsSync(file.replace(/\.js$/, '.ts'))) continue
    if (rel === 'TAKEN.md' || /\.(woff2?|png|jpe?g)$/.test(rel) || (rel.startsWith('styles/') && (rel.endsWith('-colours.css') || onlyNames(read(file))))) continue
    own.set(rel === 'examples/example.tsx' ? `examples/${name}.tsx` : rel, rel.startsWith('licences/') ? read(file).replace(/^Stated at .*\n?/gm, '') : plain(legible(roles(lib, rel, dress(lib, rel, read(file))))))
  }
  if (existsSync(example)) {
    own.set(`examples/${name}.tsx`, plain(read(example)))
    for (const [, helper] of read(example).matchAll(/from "\.\/([\w-]+)"/g)) own.set(`examples/${helper}.ts`, read(join(HERE, 'examples', lib, `${helper}.ts`)))
  }
  if (!own.has('lib/utils.ts') && [...own.values()].some((text) => /from "(\.\.?\/)+lib\/utils"/.test(text))) own.set('lib/utils.ts', UTILS)
  // Two charts of one library may carry two versions of the same file. Each version then gets a folder of its own, whole.
  let folder = lib
  for (let i = 2; ![...own].every(([rel, text]) => (shelf.get(`${folder}/${rel}`) ?? text) === text); i++) folder = `${lib}-${i}`
  const files = [...own].map(([rel, text]) => { shelf.set(`${folder}/${rel}`, text); return `${folder}/${rel}` })
  const code = files.filter((one) => /\.[jt]sx$/.test(one)), size = (one) => shelf.get(one).length
  const entry = code.find((one) => one.endsWith(`/examples/${name}.tsx`)) ?? code.find((one) => basename(one).replace(/\.[jt]sx$/, '') === name) ?? code.filter((one) => !/\/(ui|lib|hooks)\//.test(one)).sort((a, z) => size(z) - size(a))[0] ?? code.sort((a, z) => size(z) - size(a))[0]
  const draws = entry && drawn(shelf.get(entry), name)
  if (!draws) { console.error(`${row.id} hands out nothing to draw`); continue }
  const npm = [...new Set(files.filter((one) => /\.[jt]sx?$/.test(one)).flatMap((one) => [...shelf.get(one).replace(/^import type [\s\S]*?from .*$/gm, '').matchAll(/(?:from|import)\s*\(?\s*["']((?:@[\w-]+\/)?[a-z][\w.-]*)(?:\/[^"']*)?["']/g)].map(([, pack]) => pack)))].filter((pack) => !['react', 'react-dom', 'next'].includes(pack)).sort()
  const words = `${name} ${row.title}`.toLowerCase()
  catalogue.push({ id: row.id, title: job?.[1] ?? said(row).title, from: FAMILIES[lib]?.name ?? LIBRARIES[lib] ?? lib, group: job ? 'parts' : 'charts', kind: job?.[0] ?? KINDS.find(([, at]) => at.test(words))[0], says: plain(said(row).says, 'glow'), url: HOMES[lib] ?? row.url, entry, draws, files: files.sort(), npm })
}
// The first five are the owner's own order.
const used = new Set(catalogue.flatMap((row) => row.files)), order = ['arc', 'evilcharts', 'bklit', 'shadcn-ui', 'ssych', ...Object.keys(FAMILIES), ...Object.keys(LIBRARIES)], place = (row) => order.indexOf(row.id.split(':')[0])
rmSync(join(SHELF, 'vendor'), { recursive: true, force: true })
for (const at of used) { const to = join(SHELF, 'vendor', at); mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, shelf.get(at)) }
catalogue.sort((a, z) => a.group.localeCompare(z.group) || place(a) - place(z) || a.id.localeCompare(z.id, 'en', { numeric: true }))
writeFileSync(join(SHELF, 'catalogue.json'), `[\n${catalogue.map((row) => JSON.stringify(row)).join(',\n')}\n]\n`)
const count = (key) => Object.entries(Object.groupBy(catalogue, key)).map(([one, list]) => `${one} ${list.length}`).join(', ')
console.log(`${catalogue.length} on the shelf, ${used.size} files, ${Math.round([...used].reduce((sum, at) => sum + shelf.get(at).length, 0) / 1024)} KB\n${count((row) => row.from)}\n${count((row) => `${row.group}/${row.kind}`)}`)
