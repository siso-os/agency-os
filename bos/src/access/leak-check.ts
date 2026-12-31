// origin: siso build. Has this password been in a known leak? Asked once the person stops typing; it is never kept or logged.
import { useAnswer } from '../hooks/time.ts'
import type { PasswordCheckState } from './shell.tsx'

export function useLeakCheck(password: string | null, check: ((password: string) => Promise<boolean>) | undefined): PasswordCheckState {
  const said = useAnswer(password, check, 350)
  return said.state === 'done' ? (said.answer ? 'leaked' : 'ok') : said.state === 'asking' ? 'checking' : said.state === 'failed' ? 'offline' : 'idle'
}
