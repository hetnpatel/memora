import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './theme.css'
import App from './App'
import { kvGet } from './core/db'
import { configureScheduler } from './core/scheduler'

kvGet('fsrsParams', {}).then(configureScheduler)

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
