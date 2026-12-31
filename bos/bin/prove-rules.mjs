#!/usr/bin/env node
// Proves Agency OS money, split/part payment, refund, rounding, stock/hold, month-close, and send-once rules
// using vendored Bedrock DST (bos/bin/verify/dst/) and Vaccines (bos/bin/verify/vaccines/).
// Runs both inside packages/siso-blocks (`node bos/bin/prove-rules.mjs`) and inside every client app created
// by bos/bin/new-os.mjs (`node blocks/bos/bin/prove-rules.mjs`).
//
// Flags:
//   --long        Nightly mode (10x cases & DST seeds)
//   --seed <N>    Override fixed seed base (default: 20261227)
//   --only <csv>  Run only matching rule/dst ids
//   --json        Emit machine-readable JSON report
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const BIN_DIR = dirname(fileURLToPath(import.meta.url))
const BOS_DIR = resolve(BIN_DIR, '..')
const KIT_DIR = resolve(BOS_DIR, '..')
const UI_DIR = join(KIT_DIR, 'ui')
const WORKSPACE_SRC = existsSync(join(BOS_DIR, 'workspace/src'))
  ? join(BOS_DIR, 'workspace/src')
  : resolve(KIT_DIR, '../src')

const { name: BOS_NAME, exports: BOS_EXPORTS } = JSON.parse(readFileSync(join(BOS_DIR, 'package.json'), 'utf8'))
/** Every door the kit's controls name in their own package.json: a new one is known here by itself. */
const UI_DOORS = new Map(Object.entries(JSON.parse(readFileSync(join(UI_DIR, 'package.json'), 'utf8')).exports)
  .filter(([, at]) => /\.tsx?$/.test(at)).map(([as, at]) => [`@siso-blocks/ui${as.slice(1)}`, pathToFileURL(join(UI_DIR, at)).href]))
const REACT_SHIM = 'data:text/javascript,export const createContext=(v)=>({Provider:null,_currentValue:v});export const useContext=(c)=>c._currentValue;export const use=(c)=>c._currentValue;export const createElement=()=>null;export const cloneElement=()=>null;export const isValidElement=()=>false;export const Children={map:()=>[],toArray:()=>[]};export const useMemo=(f)=>f();export const useState=(v)=>[typeof v==="function"?v():v,()=>{}];export const useReducer=(_,v)=>[v,()=>{}];export const useEffect=()=>{};export const useLayoutEffect=()=>{};export const useRef=(v)=>({current:v});export const useCallback=(f)=>f;export const useId=()=>"id";export const useDeferredValue=(v)=>v;export const useTransition=()=>[false,(f)=>f()];export const startTransition=(f)=>f();export const useSyncExternalStore=(_,g)=>g();export const forwardRef=(f)=>f;export const memo=(f)=>f;export const lazy=(f)=>f;export const Suspense=()=>null;export const Fragment=Symbol.for("react.fragment");export default {createContext,useContext,use,createElement,cloneElement,isValidElement,Children,useMemo,useState,useReducer,useEffect,useLayoutEffect,useRef,useCallback,useId,useDeferredValue,useTransition,startTransition,useSyncExternalStore,forwardRef,memo,lazy,Suspense,Fragment};'

registerHooks({
  resolve(specifier, context, nextResolve) {
    // A generated app runs this proof before dependencies are installed. Resolve its own kit first.
    if (specifier === BOS_NAME || specifier.startsWith(`${BOS_NAME}/`)) {
      const key = '.' + specifier.slice(BOS_NAME.length)
      if (!Object.hasOwn(BOS_EXPORTS, key)) throw new Error(`Undeclared BOS export: ${specifier}`)
      if (!specifier.endsWith('.css')) return { url: pathToFileURL(join(BOS_DIR, BOS_EXPORTS[key])).href, shortCircuit: true }
    }
    if (UI_DOORS.has(specifier)) return { url: UI_DOORS.get(specifier), shortCircuit: true }
    if (specifier === '@siso-blocks/loop') return { url: pathToFileURL(join(KIT_DIR, 'loop/index.ts')).href, shortCircuit: true }
    if (specifier.startsWith('@siso-blocks/loop/')) return { url: pathToFileURL(join(KIT_DIR, 'loop', `${specifier.slice('@siso-blocks/loop/'.length)}.ts`)).href, shortCircuit: true }
    if (specifier === '@siso-blocks/connect') return { url: pathToFileURL(join(KIT_DIR, 'connect/src/index.ts')).href, shortCircuit: true }
    if (specifier.startsWith('@siso-blocks/connect/')) return { url: pathToFileURL(join(KIT_DIR, 'connect/src', `${specifier.slice('@siso-blocks/connect/'.length)}.ts`)).href, shortCircuit: true }
    if (specifier.startsWith('@workspace/')) {
      return { url: pathToFileURL(join(WORKSPACE_SRC, specifier.slice('@workspace/'.length))).href, shortCircuit: true }
    }
    if (specifier.endsWith('.css')) return { url: 'data:text/javascript,export default {};', shortCircuit: true }
    try {
      return nextResolve(specifier, context)
    } catch (error) {
      if (specifier === 'react' || specifier.startsWith('react/')) return { url: REACT_SHIM, shortCircuit: true }
      if (specifier === 'clsx') return { url: 'data:text/javascript,export const clsx=(...a)=>a.filter(Boolean).join(" ");export default clsx;', shortCircuit: true }
      if (specifier === 'tailwind-merge') return { url: 'data:text/javascript,export const twMerge=(...a)=>a.filter(Boolean).join(" ");export default twMerge;', shortCircuit: true }
      if (specifier === 'class-variance-authority') return { url: 'data:text/javascript,export const cva=()=>()=>"";export default cva;', shortCircuit: true }
      if (!specifier.startsWith('.') && !specifier.startsWith('/') && !specifier.startsWith('node:')) {
        return { url: 'data:text/javascript,export default new Proxy(()=>{},{get:()=>()=>null});', shortCircuit: true }
      }
      throw error
    }
  },
  load(url, context, nextLoad) {
    if (url.endsWith('.tsx') && url.startsWith('file://')) {
      const src = readFileSync(fileURLToPath(url), 'utf8')
      const names = new Set()
      for (const m of src.matchAll(/\bexport\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1])
      for (const m of src.matchAll(/\bexport\s*\{([^}]+)\}/g)) {
        for (const item of m[1].split(',')) {
          const clean = item.replace(/\btype\s+/, '').trim()
          if (!clean) continue
          const asMatch = /\bas\s+([A-Za-z_$][\w$]*)$/.exec(clean)
          const name = asMatch ? asMatch[1] : /^([A-Za-z_$][\w$]*)$/.exec(clean)?.[1]
          if (name) names.add(name)
        }
      }
      const body = [...names].map((n) => `export const ${n} = () => null;`).join('\n') + '\nexport default () => null;\n'
      return { format: 'module', source: body, shortCircuit: true }
    }
    return nextLoad(url, context)
  },
})

export async function runProveRules(argv = process.argv.slice(2)) {
  let long = false
  let seed = 20261227
  let json = false
  let only = []
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--long') long = true
    else if (arg === '--json') json = true
    else if (arg === '--seed' && argv[i + 1]) { seed = Number(argv[++i]); if (!Number.isSafeInteger(seed) || seed < 0) throw new RangeError(`--seed must be a non-negative integer, got ${argv[i]}`) }
    else if (arg === '--only' && argv[i + 1]) only.push(...argv[++i].split(',').map((s) => s.trim()).filter(Boolean))
    else throw new RangeError(`unknown argument: ${arg}`)
  }
  const { runSuite } = await import(pathToFileURL(join(BIN_DIR, 'prove-rules-suite.ts')).href)
  const report = await runSuite({ long, seed, only, workspaceSrc: WORKSPACE_SRC })
  if (json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  } else {
    const mode = long ? 'long' : 'default'
    process.stdout.write(`prove-rules (${mode}, seed=${seed}, workspace=${WORKSPACE_SRC})\n`)
    for (const row of report.results) {
      const mark = row.ok ? 'PASS' : 'FAIL'
      process.stdout.write(`  ${mark}  ${row.id.padEnd(28)} ${String(row.cases).padStart(7)} cases  ${String(row.ms).padStart(5)}ms  ${row.rule}\n`)
      if (!row.ok && row.detail) process.stdout.write(`        -> ${row.detail}\n`)
    }
    process.stdout.write(`${report.ok ? 'PASS' : 'FAIL'} prove-rules: ${report.passed}/${report.total} checks, ${report.totalCases} cases in ${report.totalMs}ms (seed=${seed})\n`)
  }
  return report
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  runProveRules(process.argv.slice(2)).then((report) => {
    if (!report.ok) process.exitCode = 1
  }).catch((error) => {
    process.stderr.write(`FAIL prove-rules: ${error instanceof Error ? error.stack ?? error.message : String(error)}\n`)
    process.exitCode = 1
  })
}
