import '@fontsource-variable/grandstander'
import '@fontsource-variable/nunito'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { App } from './App'
import { native } from './env'
import { startStore } from './store'
import './style.css'

startStore()
if (!native && !import.meta.env.VITE_OFFLINE) registerSW({ immediate: true })
createRoot(document.getElementById('root')!).render(<App />)
