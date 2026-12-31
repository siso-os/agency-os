// origin: siso build. The settings, told which modules there are.
import { use } from 'react'
import { EveryModule } from '../modules.tsx'
import { SettingsPage } from './settings.tsx'

export default function Page({ path }: { path: string[] }) { return <SettingsPage path={path} modules={use(EveryModule)} /> }
