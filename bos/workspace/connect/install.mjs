// origin: siso build. Installs self-declared connect blocks (whatsapp, client-desk, task-os) into a new Agency OS folder.
// They lie ready in every new business and stay off until somebody turns them on (Settings, Blocks). One that is given its address here is on from the
// start. --no-whatsapp, --no-client-desk and --no-task-os leave them out. A Haravan shop is for few: it is laid with --haravan only.
import { cpSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))

/** What reaches the outside for every business that wants it: a phone's WhatsApp, the client's page, the board of tasks. */
export const CONNECT_BLOCKS = ['whatsapp', 'client-desk', 'task-os']

/** Those that were given an address: they are on from the start. */
export const connected = (asked = {}) => [asked.whatsappLink && !asked.noWhatsapp && 'whatsapp', asked.clientDesk && !asked.noClientDesk && 'client-desk', asked.taskOs && !asked.noTaskOs && 'task-os'].filter(Boolean)

/** Validate connect flags before creating a new Agency OS folder. */
export function checkConnect(asked = {}) {
  if (!asked.noTaskOs && asked.taskOs && !asked.taskOsHouse) {
    throw new Error('--task-os needs --task-os-house <id> so this business never shows another house’s tasks')
  }
}

function writeConfig(folder, name, interfaceDecl, values) {
  const clean = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined && v !== ''))
  if (!Object.keys(clean).length) return
  const dir = join(folder, 'own', name)
  mkdirSync(dir, { recursive: true })
  writeFileSync(
    join(dir, 'config.ts'),
    `// Non-secret defaults set when this business was created. Tokens and keys stay in env or Settings -> Outside services.\n${interfaceDecl}\nexport const CONFIG = ${JSON.stringify(clean, null, 2)}\n`,
  )
}

/**
 * Lay the built-in connect blocks into `<folder>/connect/<name>/` while keeping business config in `<folder>/own/<name>/config.ts`.
 * Returns the list of installed block ids.
 */
export function withConnect(folder, asked = {}) {
  checkConnect(asked)
  const installed = []
  if (!asked.noWhatsapp) {
    const dest = join(folder, 'connect', 'whatsapp')
    mkdirSync(dest, { recursive: true })
    cpSync(join(HERE, 'whatsapp'), dest, { recursive: true })
    if (asked.whatsappLink) {
      writeConfig(folder, 'whatsapp', 'export interface WhatsappDefaults { url?: string; chats?: string[] }', { url: asked.whatsappLink })
    }
    installed.push('whatsapp')
  }
  if (!asked.noClientDesk) {
    const dest = join(folder, 'connect', 'client-desk')
    mkdirSync(dest, { recursive: true })
    cpSync(join(HERE, 'client-desk'), dest, { recursive: true })
    if (asked.clientDesk) {
      writeConfig(folder, 'client-desk', 'export interface ClientDeskDefaults { url?: string }', { url: asked.clientDesk })
    }
    installed.push('client-desk')
  }
  if (!asked.noTaskOs) {
    const dest = join(folder, 'connect', 'task-os')
    mkdirSync(dest, { recursive: true })
    cpSync(join(HERE, 'task-os'), dest, { recursive: true })
    if (asked.taskOs || asked.taskOsHouse) {
      writeConfig(folder, 'task-os', 'export interface TaskOsDefaults { url?: string; house?: string; pageUrl?: string }', { url: asked.taskOs, house: asked.taskOsHouse })
    }
    installed.push('task-os')
  }
  if (asked.haravan) {
    cpSync(join(HERE, 'haravan'), join(folder, 'connect', 'haravan'), { recursive: true })
    installed.push('haravan')
  }
  return installed
}
