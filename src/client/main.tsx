import '@fontsource-variable/bodoni-moda/opsz.css'
import '@fontsource-variable/hanken-grotesk/wght.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { native } from './env'
import { keepFresh } from './fresh'
import { startStore } from './store'
import './style.css'

startStore()
if (!native && !import.meta.env.VITE_OFFLINE) keepFresh()
createRoot(document.getElementById('root')!).render(<App />)
