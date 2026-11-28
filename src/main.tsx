import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { appliquerTheme, lireTheme } from './lib/theme'

// Recolore aussi la barre d'état, ce que le script de index.html ne fait pas.
appliquerTheme(lireTheme())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
