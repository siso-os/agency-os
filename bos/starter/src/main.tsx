// origin: siso build. The starter on its own: one business, opened. `?b=` opens another of the made-up ones while you look around.
import { createRoot } from 'react-dom/client'
import { dressPage } from '@siso-blocks/bos'
import { StarterApp } from './app.tsx'
import { openBusiness } from './business.ts'
import { MADE_UP } from './made-up/index.ts'
import './main.css'

const wanted = new URLSearchParams(location.search).get('b'), shelved = MADE_UP.find((one) => one.id === wanted) ?? MADE_UP[0]!
dressPage(shelved.id, shelved.look)
document.title = shelved.name
createRoot(document.getElementById('root')!).render(<StarterApp business={openBusiness(shelved)} />)
