import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
// Todo el CSS de las páginas se carga aquí, en el orden original (ver el archivo).
import './styles/legacyPageStyles.js'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
