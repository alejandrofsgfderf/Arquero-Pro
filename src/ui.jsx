// ============================================================
// ARQUERO PRO — Componentes compartidos de interfaz
// ============================================================

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { getDatos, suscribir } from './store.js'

// ------------------------------------------------------------
// Hook de datos reactivos
// ------------------------------------------------------------
export function useDatos() {
  return useSyncExternalStore(suscribir, getDatos, getDatos)
}

// ------------------------------------------------------------
// Ruteo por hash (compatible con GitHub Pages sin configuración)
// ------------------------------------------------------------
export const RUTAS = [
  { id: 'inicio', nombre: 'Inicio', icono: '⌂' },
  { id: 'perfil', nombre: 'Mi perfil', icono: '◉' },
  { id: 'calendario', nombre: 'Calendario', icono: '▦' },
  { id: 'futbol', nombre: 'Fútbol', icono: '⚽' },
  { id: 'gimnasio', nombre: 'Gimnasio', icono: '🏋' },
  { id: 'plan', nombre: 'Plan mensual', icono: '▤' },
  { id: 'estadisticas', nombre: 'Estadísticas', icono: '📊' },
  { id: 'cargas', nombre: 'Cargas y recuperación', icono: '⚡' },
  { id: 'biblioteca', nombre: 'Biblioteca', icono: '❦' },
  { id: 'coach', nombre: 'Entrenador IA', icono: '✦' },
  { id: 'propuestas', nombre: 'Propuestas', icono: '✎' },
  { id: 'respaldo', nombre: 'Respaldo', icono: '⤓' },
]

export function rutaActual() {
  const h = (window.location.hash || '').replace(/^#\/?/, '')
  return RUTAS.some(r => r.id === h) ? h : 'inicio'
}

export function navegar(id) {
  window.location.hash = `/${id}`
}

export function useRuta() {
  const [ruta, setRuta] = useState(rutaActual)
  useEffect(() => {
    const onChange = () => setRuta(rutaActual())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return ruta
}

// ------------------------------------------------------------
// Componentes básicos
// ------------------------------------------------------------
export function Panel({ titulo, descripcion, acciones, children, className = '' }) {
  return (
    <section className={`panel ${className}`}>
      {(titulo || acciones) && (
        <div className="panel-titulo">
          <div>
            {titulo && <h2>{titulo}</h2>}
            {descripcion && <p>{descripcion}</p>}
          </div>
          {acciones && <div className="btn-grupo">{acciones}</div>}
        </div>
      )}
      {children}
    </section>
  )
}

export function Campo({
  etiqueta,
  tipo = 'text',
  valor,
  onChange,
  placeholder,
  min,
  max,
  step,
  opciones,
  requerido,
  ayuda,
  ancho,
  filas,
  ...resto
}) {
  const id = useRef(`c-${Math.random().toString(36).slice(2)}`).current
  return (
    <div className={`campo ${ancho ? 'ancho-completo' : ''}`}>
      <label htmlFor={id}>{etiqueta}</label>
      {opciones ? (
        <select id={id} value={valor} onChange={e => onChange(e.target.value)} {...resto}>
          {opciones.map(o => {
            const v = typeof o === 'string' ? o : o.valor
            const t = typeof o === 'string' ? o : o.texto
            return (
              <option key={v} value={v}>
                {t}
              </option>
            )
          })}
        </select>
      ) : filas ? (
        <textarea
          id={id}
          rows={filas}
          value={valor}
          placeholder={placeholder}
          onChange={e => onChange(e.target.value)}
          {...resto}
        />
      ) : (
        <input
          id={id}
          type={tipo}
          value={tipo === 'file' ? undefined : valor}
          placeholder={placeholder}
          min={min}
          max={max}
          step={step}
          required={requerido}
          onChange={e => onChange(tipo === 'file' ? e : e.target.value)}
          {...resto}
        />
      )}
      {ayuda && <span className="ayuda">{ayuda}</span>}
    </div>
  )
}

export function Boton({ children, variante = '', onClick, disabled, tipo = 'button', mini, ...resto }) {
  return (
    <button
      type={tipo}
      className={`btn ${variante ? `btn-${variante}` : ''} ${mini ? 'btn-mini' : ''}`}
      onClick={onClick}
      disabled={disabled}
      {...resto}
    >
      {children}
    </button>
  )
}

const TONOS_BADGE = {
  Programada: 'azul',
  Realizada: 'verde',
  Cancelada: 'rojo',
  pendiente: 'naranja',
  aprobada: 'verde',
  rechazada: 'rojo',
  realizada: 'azul',
}

export function Insignia({ children, tono }) {
  const t = tono || TONOS_BADGE[String(children)] || 'gris'
  return <span className={`badge ${t}`}>{children}</span>
}

export function Vacio({ titulo, texto, children }) {
  return (
    <div className="vacio">
      <h3>{titulo}</h3>
      {texto && <p>{texto}</p>}
      {children}
    </div>
  )
}

export function Aviso({ tipo = 'info', children }) {
  return (
    <div className={`aviso ${tipo}`} role={tipo === 'peligro' ? 'alert' : 'status'}>
      <span aria-hidden="true">
        {tipo === 'peligro' ? '⚠' : tipo === 'exito' ? '✓' : tipo === 'aviso' ? '!' : 'ℹ'}
      </span>
      <div>{children}</div>
    </div>
  )
}

export function Modal({ titulo, onCerrar, children }) {
  useEffect(() => {
    const onKey = e => e.key === 'Escape' && onCerrar()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onCerrar])
  return (
    <div
      className="modal-fondo"
      onMouseDown={e => e.target === e.currentTarget && onCerrar()}
      role="presentation"
    >
      <div className="modal" role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="modal-cab">
          <h2>{titulo}</h2>
          <Boton variante="fantasma" onClick={onCerrar} aria-label="Cerrar">
            ✕
          </Boton>
        </div>
        {children}
      </div>
    </div>
  )
}

export function BarraProgreso({ porcentaje, etiqueta }) {
  const p = Math.max(0, Math.min(100, porcentaje ?? 0))
  return (
    <div>
      {etiqueta && (
        <div className="fila-superior" style={{ marginBottom: 5 }}>
          <span className="tam-85 texto-2">{etiqueta}</span>
          <strong className="tam-85">{porcentaje == null ? '—' : `${p}%`}</strong>
        </div>
      )}
      <div className="progreso" role="progressbar" aria-valuenow={p} aria-valuemin="0" aria-valuemax="100">
        <div style={{ width: `${p}%` }} />
      </div>
    </div>
  )
}

// ------------------------------------------------------------
// Gráficos SVG (sin dependencias externas)
// ------------------------------------------------------------
export function GraficoBarras({
  datos,
  color = '#c5ff38',
  altura = 170,
  formato = v => String(v),
  tituloGrafico,
}) {
  const max = Math.max(1, ...datos.map(d => d.valor))
  const n = datos.length || 1
  const ancho = 100 / n
  return (
    <div>
      {tituloGrafico && <p className="texto-3 sin-margen mb-18">{tituloGrafico}</p>}
      <svg
        className="grafico"
        viewBox={`0 0 100 ${altura}`}
        preserveAspectRatio="none"
        style={{ height: altura }}
        role="img"
        aria-label={tituloGrafico || 'Gráfico de barras'}
      >
        {[0.25, 0.5, 0.75].map(f => (
          <line
            key={f}
            x1="0"
            x2="100"
            y1={altura * f}
            y2={altura * f}
            stroke="#23405f"
            strokeWidth="0.3"
            strokeDasharray="1.5 1.5"
          />
        ))}
        {datos.map((d, i) => {
          const h = (d.valor / max) * (altura - 14)
          return (
            <rect
              key={`${d.etiqueta}-${i}`}
              x={i * ancho + ancho * 0.18}
              y={altura - h}
              width={ancho * 0.64}
              height={Math.max(h, d.valor > 0 ? 1.2 : 0)}
              rx="0.9"
              fill={d.color || color}
              opacity="0.92"
            >
              <title>{`${d.etiqueta}: ${formato(d.valor)}`}</title>
            </rect>
          )
        })}
      </svg>
      <div
        className="grafico-leyenda"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(64px, 1fr))', gap: 4 }}
      >
        {datos.map((d, i) => (
          <span
            key={`${d.etiqueta}-l-${i}`}
            style={{ textAlign: 'center', '--color': d.color || color, fontSize: '0.68rem' }}
          >
            {d.etiqueta}
          </span>
        ))}
      </div>
    </div>
  )
}

export function GraficoLinea({
  datos,
  etiquetas = [],
  color = '#38b6ff',
  color2 = '#c5ff38',
  altura = 170,
  serie2,
  formato = v => String(v),
  etiquetaSerie,
  etiquetaSerie2,
}) {
  if (!datos.length) return <Vacio titulo="Sin datos" texto="Aún no hay series para graficar." />
  const valores = serie2 ? [...datos, ...serie2] : datos
  const max = Math.max(1, ...valores)
  const paso = datos.length > 1 ? 100 / (datos.length - 1) : 0
  const path = serie =>
    serie.map((v, i) => `${i * paso},${altura - (v / max) * (altura - 12)}`).join(' ')

  return (
    <div>
      <svg
        className="grafico"
        viewBox={`0 0 100 ${altura}`}
        preserveAspectRatio="none"
        style={{ height: altura }}
        role="img"
        aria-label="Gráfico de línea"
      >
        {[0.25, 0.5, 0.75].map(f => (
          <line
            key={f}
            x1="0"
            x2="100"
            y1={altura * f}
            y2={altura * f}
            stroke="#23405f"
            strokeWidth="0.3"
            strokeDasharray="1.5 1.5"
          />
        ))}
        <polyline
          points={path(datos)}
          fill="none"
          stroke={color}
          strokeWidth="1.1"
          vectorEffect="non-scaling-stroke"
        />
        {serie2 && (
          <polyline
            points={path(serie2)}
            fill="none"
            stroke={color2}
            strokeWidth="1.1"
            vectorEffect="non-scaling-stroke"
          />
        )}
        {datos.map((v, i) => (
          <circle key={`p-${i}`} cx={i * paso} cy={altura - (v / max) * (altura - 12)} r="1.1" fill={color}>
            <title>{formato(v)}</title>
          </circle>
        ))}
      </svg>
      <div className="grafico-leyenda">
        <span style={{ '--color': color }}>{etiquetaSerie || 'Serie'}</span>
        {serie2 && <span style={{ '--color': color2 }}>{etiquetaSerie2 || 'Serie 2'}</span>}
      </div>
      <div
        className="grafico-leyenda"
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${Math.max(etiquetas.length, 1)}, 1fr)`,
          gap: 2,
          marginTop: 4,
        }}
      >
        {etiquetas.map((e, i) => (
          <span key={`e-${i}`} style={{ textAlign: 'center', fontSize: '0.66rem', color: 'var(--texto-3)' }}>
            {e}
          </span>
        ))}
      </div>
    </div>
  )
}

// ------------------------------------------------------------
// Utilidades de UI
// ------------------------------------------------------------
export function confirmar(mensaje) {
  return typeof window !== 'undefined' && typeof window.confirm === 'function'
    ? window.confirm(mensaje)
    : true
}

export function fechaLarga(iso) {
  try {
    return new Date(`${iso}T12:00:00`).toLocaleDateString('es-CO', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
  } catch {
    return iso
  }
}

export function fechaCorta(iso) {
  try {
    return new Date(`${iso}T12:00:00`).toLocaleDateString('es-CO', {
      day: '2-digit',
      month: 'short',
    })
  } catch {
    return iso
  }
}

export function useEstadoLocal(inicial) {
  const [valor, setValor] = useState(inicial)
  const reiniciar = useCallback(() => setValor(inicial), [inicial])
  return [valor, setValor, reiniciar]
}

/** Descarga un objeto JSON como archivo. */
export function descargarJSON(objeto, nombreArchivo) {
  const blob = new Blob([JSON.stringify(objeto, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombreArchivo
  document.body.appendChild(enlace)
  enlace.click()
  enlace.remove()
  URL.revokeObjectURL(url)
}
