// origin: siso build. Whether this browser may keep a workspace by itself. A page that has had a server never may: with a wrong address or a broken
// proxy, two phones would each write a book of their own and nobody would know. One that never had a server asks once, and what was chosen holds.
const SERVED = 'ws-served', ALONE = 'ws-alone'
const has = (key: string): boolean => { try { return localStorage.getItem(key) === '1' } catch { return false } }
const put = (key: string): void => { try { localStorage.setItem(key, '1') } catch { /* it is asked again next time */ } }
export const served = (): void => { if (!has(SERVED)) put(SERVED) }
export const standAlone = (): void => put(ALONE)
/** `yes`: opens here. `ask`: nobody has chosen yet. `no`: it had a server, so it waits for that one. */
export const mayStandAlone = (): 'yes' | 'ask' | 'no' => (!location.protocol.startsWith('http') ? 'yes' : has(SERVED) ? 'no' : has(ALONE) ? 'yes' : 'ask')
