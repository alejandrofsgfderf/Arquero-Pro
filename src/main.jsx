import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { cargarDatos } from './store.js'

// Carga y migra los datos (versión 1 → 2) antes de montar la interfaz.
cargarDatos()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
