// origin: siso build. What stands behind People › Logins, fetched when somebody goes there.
import { AddLogin, LoginPage, Logins } from './page.tsx'

/** `adds`: only the button in the head of the page. */
export default function At({ at, adds }: { at?: string; adds?: boolean }) { return adds ? <AddLogin /> : at ? <LoginPage id={at} /> : <Logins /> }
