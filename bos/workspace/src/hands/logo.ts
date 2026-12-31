// origin: siso build. A logo as an agent hands it in; what is wrong with it is said to the agent.
import { logoFrom as read } from '@siso-blocks/bos'
import { Wrong } from './names.ts'

export const logoFrom = (said: string): ReturnType<typeof read> => { try { return read(said) } catch (error) { throw new Wrong((error as Error).message) } }
