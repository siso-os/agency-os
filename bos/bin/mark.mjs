#!/usr/bin/env node
// One mark of a block as an SVG file, for a page, a letter or a slide that has no React. It moves on hover in a browser that shows it inline.
//   node bos/bin/mark.mjs                                   the names there are
//   node bos/bin/mark.mjs till --colour '#6b3fd4' > till.svg
//   node bos/bin/mark.mjs till --colour '#b9a2ff' --ground '#17151d' --size 96
import { parseArgs } from 'node:util'
import { DRAWN } from '../src/marks/drawn.ts'
import { markSvg } from '../src/marks/svg.ts'

const { values, positionals: [name] } = parseArgs({ allowPositionals: true, options: { colour: { type: 'string', default: '#2a5fd0' }, ground: { type: 'string', default: '#ffffff' }, size: { type: 'string', default: '48' } } })
if (!name) console.log(Object.keys(DRAWN).join(' '))
else if (!Object.hasOwn(DRAWN, name)) { console.error(`There is no mark called ${name}. There are: ${Object.keys(DRAWN).join(' ')}`); process.exitCode = 1 } else console.log(markSvg(name, { colour: values.colour, ground: values.ground }, Number(values.size)))
