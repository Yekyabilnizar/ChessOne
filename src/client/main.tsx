import '@fontsource-variable/plus-jakarta-sans/wght.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { native } from './env'
import { keepFresh } from './fresh'
import { startStore } from './store'
import { watchUpdate } from './versi'
import './style.css'
import './kelas.css'

startStore()
if (!native && !import.meta.env.VITE_OFFLINE) keepFresh()
watchUpdate()
createRoot(document.getElementById('root')!).render(<App />)
