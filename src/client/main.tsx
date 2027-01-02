import '@fontsource-variable/plus-jakarta-sans/wght.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { native } from './env'
import { keepFresh } from './fresh'
import { Guard, startReports } from './Lapor'
import { hashOf } from '../shared/tautan'
import { startStore } from './store'
import { watchUpdate } from './versi'
import './style.css'
import './kelas.css'

startReports()
// Tautan yang dibagikan, misalnya /ajak/KODE, diteruskan ke alamat # yang dikenal App.
const shared = hashOf(location.pathname)
if (shared) history.replaceState(null, '', `/${shared}`)

startStore()
if (!native && !import.meta.env.VITE_OFFLINE) keepFresh()
watchUpdate()
createRoot(document.getElementById('root')!).render(<Guard><App /></Guard>)
