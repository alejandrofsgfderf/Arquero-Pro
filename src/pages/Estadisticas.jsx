import { useMemo } from 'react'
import {
  useDatos,
  Panel,
  Vacio,
  GraficoBarras,
  BarraProgreso,
  Insignia,
  fechaCorta,
} from '../ui.jsx'
import {
  resumenSesiones,
  evolucionCargas,
  cumplimiento,
  distribucionPorTipo,
  progresoEjercicios,
  rpePromedio,
  cargasPorSemana,
} from '../stats.js'

export default function Estadisticas() {
  const datos = useDatos()
  const resumen = useMemo(() => resumenSesiones(datos), [datos])
  const evolucion = useMemo(() => evolucionCargas(datos, 8), [datos])
  const cumple = useMemo(() => cumplimiento(datos), [datos])
  const distribucion = useMemo(() => distribucionPorTipo(datos), [datos])
  const progreso = useMemo(() => progresoEjercicios(datos), [datos])
  const rpe = useMemo(() => rpePromedio(datos), [datos])
  const semanas = useMemo(() => cargasPorSemana(datos, 4), [datos])

  const sinDatos = !resumen.hayDatos

  const sesionesPorMes = useMemo(() => {
    const mapa = new Map()
    const registrar = fecha => {
      if (!fecha) return
      const clave = fecha.slice(0, 7)
      mapa.set(clave, (mapa.get(clave) || 0) + 1)
    }
    datos.calendario.filter(e => e.estado === 'Realizada').forEach(e => registrar(e.fecha))
    datos.gimnasio.forEach(s => registrar(s.fecha))
    datos.futbol.filter(s => s.estado !== 'Cancelada').forEach(s => registrar(s.fecha))
    return [...mapa.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-8)
      .map(([clave, valor]) => ({ etiqueta: clave.slice(5), valor }))
  }, [datos])

  if (sinDatos) {
    return (
      <Panel titulo="Estadísticas y seguimiento">
        <Vacio
          titulo="Aún no hay registros suficientes"
          texto="Las estadísticas se calculan solo con tus registros reales: sesiones de fútbol, gimnasio y actividades del calendario. Registra tu primera sesión para ver gráficos."
        />
      </Panel>
    )
  }

  return (
    <>
      <div className="grid grid-4 mb-18">
        <div className="tarjeta">
          <h3>Sesiones totales</h3>
          <div className="valor">{resumen.sesionesFutbol + resumen.sesionesGimnasio}</div>
          <div className="detalle">
            {resumen.sesionesFutbol} fútbol · {resumen.sesionesGimnasio} gimnasio
          </div>
        </div>
        <div className="tarjeta">
          <h3>Volumen de gimnasio</h3>
          <div className="valor">
            {resumen.volumenKg > 0 ? resumen.volumenKg.toLocaleString('es-CO') : '—'}
            <small> kg</small>
          </div>
          <div className="detalle">peso × repeticiones acumulados</div>
        </div>
        <div className="tarjeta">
          <h3>Minutos de fútbol</h3>
          <div className="valor">{resumen.minutosFutbol || '—'}</div>
          <div className="detalle">minutos registrados</div>
        </div>
        <div className="tarjeta">
          <h3>RPE promedio</h3>
          <div className="valor">{rpe ?? '—'}</div>
          <div className="detalle">de todos los registros con RPE</div>
        </div>
      </div>

      <div className="grid grid-2">
        <Panel titulo="Evolución de cargas" descripcion="Carga semanal: duración × RPE (últimas 8 semanas)">
          {evolucion.some(e => e.carga > 0) ? (
            <GraficoBarras
              datos={evolucion.map(e => ({ etiqueta: e.etiqueta, valor: e.carga }))}
              formato={v => `${v} pts`}
            />
          ) : (
            <Vacio titulo="Sin cargas calculables" texto="Faltan registros con duración y RPE." />
          )}
        </Panel>

        <Panel titulo="Sesiones por mes" descripcion="Solo actividades marcadas como realizadas">
          {sesionesPorMes.length > 0 ? (
            <GraficoBarras
              datos={sesionesPorMes.map(s => ({ etiqueta: s.etiqueta, valor: s.valor, color: '#38b6ff' }))}
              color="#38b6ff"
              formato={v => `${v} sesiones`}
            />
          ) : (
            <Vacio titulo="Sin sesiones realizadas" />
          )}
        </Panel>
      </div>

      <div className="grid grid-2 mt-18">
        <Panel titulo="Distribución por tipo de actividad">
          {distribucion.length > 0 ? (
            <GraficoBarras
              datos={distribucion.map(d => ({ etiqueta: d.tipo, valor: Math.round(d.valor) }))}
              formato={v => `${v} puntos`}
            />
          ) : (
            <Vacio titulo="Sin actividades realizadas" />
          )}
        </Panel>

        <Panel titulo="Cumplimiento del plan">
          <BarraProgreso porcentaje={cumple.porcentaje} etiqueta="Actividades realizadas" />
          <div className="grid grid-3 mt-18">
            <div className="tarjeta">
              <h3>Realizadas</h3>
              <div className="valor" style={{ color: 'var(--verde)' }}>
                {cumple.realizados}
              </div>
            </div>
            <div className="tarjeta">
              <h3>Programadas</h3>
              <div className="valor" style={{ color: 'var(--azul)' }}>
                {cumple.programados}
              </div>
            </div>
            <div className="tarjeta">
              <h3>Canceladas</h3>
              <div className="valor" style={{ color: 'var(--rojo)' }}>
                {cumple.cancelados}
              </div>
            </div>
          </div>
          {cumple.total === 0 && (
            <p className="texto-3 mt-18">Sin actividades en el calendario todavía.</p>
          )}
        </Panel>
      </div>

      <div className="grid grid-2 mt-18">
        <Panel titulo="Progreso por ejercicio" descripcion="Último peso registrado por ti (kg)">
          {progreso.length > 0 ? (
            <GraficoBarras
              datos={progreso.slice(0, 8).map(p => ({ etiqueta: p.nombre.slice(0, 10), valor: p.peso }))}
              formato={v => `${v} kg`}
              color="#a78bfa"
            />
          ) : (
            <Vacio titulo="Sin pesos registrados" texto="Agrega pesos al registrar tus series." />
          )}
        </Panel>

        <Panel titulo="Últimos registros">
          <div className="lista">
            {[...datos.gimnasio, ...datos.futbol]
              .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))
              .slice(0, 6)
              .map(s => (
                <div className="fila" key={`${s.id}`}>
                  <div>
                    <div className="fila-titulo">
                      {s.nombre || s.tipo} <Insignia tono="gris">{fechaCorta(s.fecha)}</Insignia>
                    </div>
                    <div className="fila-detalle">
                      {Array.isArray(s.ejercicios)
                        ? `${s.ejercicios.length} ejercicios`
                        : `${s.duracion || '?'} min · ${s.intensidad || '—'}`}
                      {s.rpe ? ` · RPE ${s.rpe}` : ''}
                    </div>
                  </div>
                </div>
              ))}
            {[...datos.gimnasio, ...datos.futbol].length === 0 && (
              <Vacio titulo="Sin registros" />
            )}
          </div>
        </Panel>
      </div>

      <p className="texto-3 mt-18">
        Nota: todas las cifras provienen de tus registros. Cuando no existen datos suficientes se
        muestra «—» en lugar de valores inventados.
        {semanas.length > 0 && ` Carga promedio de las últimas 4 semanas: ${Math.round(
          semanas.reduce((t, s) => t + s.carga, 0) / semanas.length,
        )} puntos.`}
      </p>
    </>
  )
}
