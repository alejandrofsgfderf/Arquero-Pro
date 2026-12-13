import { useEffect, useState } from 'react'
import { RUTAS, useRuta, navegar, useDatos } from './ui.jsx'
import Inicio from './pages/Inicio.jsx'
import Perfil from './pages/Perfil.jsx'
import Calendario from './pages/Calendario.jsx'
import Futbol from './pages/Futbol.jsx'
import Gimnasio from './pages/Gimnasio.jsx'
import Plan from './pages/Plan.jsx'
import Estadisticas from './pages/Estadisticas.jsx'
import Cargas from './pages/Cargas.jsx'
import Biblioteca from './pages/Biblioteca.jsx'
import Coach from './pages/Coach.jsx'
import Propuestas from './pages/Propuestas.jsx'
import Respaldo from './pages/Respaldo.jsx'
import './styles.css'

const PAGINAS = {
  inicio: Inicio,
  perfil: Perfil,
  calendario: Calendario,
  futbol: Futbol,
  gimnasio: Gimnasio,
  plan: Plan,
  estadisticas: Estadisticas,
  cargas: Cargas,
  biblioteca: Biblioteca,
  coach: Coach,
  propuestas: Propuestas,
  respaldo: Respaldo,
}

export default function App() {
  const ruta = useRuta()
  const datos = useDatos()
  const [menuAbierto, setMenuAbierto] = useState(false)

  useEffect(() => {
    setMenuAbierto(false)
    window.scrollTo({ top: 0 })
  }, [ruta])

  useEffect(() => {
    const onKey = e => {
      if (e.key === 'Escape') setMenuAbierto(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const Pagina = PAGINAS[ruta] || Inicio
  const pendientes = (datos.propuestas || []).filter(p => p.estado === 'pendiente').length
  const fecha = new Date().toLocaleDateString('es-CO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  const titulo = RUTAS.find(r => r.id === ruta)?.nombre || 'Inicio'

  return (
    <div className="app">
      <div
        className={`overlay ${menuAbierto ? 'visible' : ''}`}
        onClick={() => setMenuAbierto(false)}
        aria-hidden="true"
      />
      <aside className={`sidebar ${menuAbierto ? 'abierta' : ''}`}>
        <div className="brand">
          <div className="brand-icon" aria-hidden="true">
            AP
          </div>
          <div>
            <h2>ARQUERO PRO</h2>
            <span>ALTO RENDIMIENTO</span>
          </div>
        </div>
        <nav className="nav" aria-label="Navegación principal">
          {RUTAS.map(item => (
            <button
              key={item.id}
              type="button"
              className={ruta === item.id ? 'active' : ''}
              aria-current={ruta === item.id ? 'page' : undefined}
              onClick={() => {
                navegar(item.id)
                setMenuAbierto(false)
              }}
            >
              <span className="nav-icon" aria-hidden="true">
                {item.icono}
              </span>
              {item.nombre}
              {item.id === 'propuestas' && pendientes > 0 && (
                <span className="nav-badge">{pendientes}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          PREPARACIÓN FÍSICA
          <br />
          ESPECIALIZADA EN ARQUEROS
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              type="button"
              className="menu-btn"
              onClick={() => setMenuAbierto(v => !v)}
              aria-label="Abrir menú"
              aria-expanded={menuAbierto}
            >
              ☰
            </button>
            <div>
              <p className="fecha">{fecha}</p>
              <h1>{titulo}</h1>
            </div>
          </div>
          <div className="usuario">
            <div className="avatar" aria-hidden="true">
              {(datos.perfil?.nombre || 'F').trim().charAt(0).toUpperCase()}
            </div>
            <div className="usuario-texto">
              <strong>{datos.perfil?.nombre || 'Freddy Alejandro'}</strong>
              <span>{datos.perfil?.posicion || 'Arquero'}</span>
            </div>
          </div>
        </header>

        <Pagina />
      </main>
    </div>
  )
}
