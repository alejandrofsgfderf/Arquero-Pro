import { useState } from 'react'
import { useDatos, Panel, Campo, Boton, Insignia, Vacio, confirmar, fechaCorta } from '../ui.jsx'
import { agregar, eliminarItem, hoy } from '../store.js'

const TIPOS_SESION = [
  'Entrenamiento de equipo',
  'Trabajo de arquero',
  'Partido',
  'Táctico',
  'Regenerativo',
  'Otro',
]

export default function Futbol() {
  const datos = useDatos()
  const [error, setError] = useState('')

  function eliminar(sesion) {
    if (confirmar(`¿Eliminar la sesión de fútbol del ${sesion.fecha}?`)) {
      eliminarItem('futbol', sesion.id)
    }
  }

  const sesiones = [...datos.futbol].sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))
  const totalMinutos = sesiones.reduce((t, s) => t + (Number(s.duracion) || 0), 0)

  return (
    <>
      <div className="grid grid-3 mb-18">
        <div className="tarjeta">
          <h3>Sesiones de fútbol</h3>
          <div className="valor">{sesiones.length}</div>
          <div className="detalle">registradas</div>
        </div>
        <div className="tarjeta">
          <h3>Minutos totales</h3>
          <div className="valor">{totalMinutos || '—'}</div>
          <div className="detalle">minutos de entrenamiento/partido</div>
        </div>
        <div className="tarjeta">
          <h3>Esta semana</h3>
          <div className="valor">{contarEstaSemana(sesiones)}</div>
          <div className="detalle">sesiones desde el lunes</div>
        </div>
      </div>

      <Panel titulo="Registrar entrenamiento de fútbol">
        <FormularioFutbol
          onError={setError}
          onOk={() => setError('')}
        />
        {error && (
          <div className="error-form mt-18" role="alert">
            {error}
          </div>
        )}
      </Panel>

      <Panel titulo="Historial de fútbol" descripcion="Tus sesiones y partidos registrados">
        {sesiones.length === 0 ? (
          <Vacio
            titulo="Sin sesiones de fútbol"
            texto="Registra tu primera sesión: la carga de fútbol es la base de toda la planificación."
          />
        ) : (
          <div className="tabla-cont">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Tipo</th>
                  <th>Duración</th>
                  <th>Intensidad</th>
                  <th>RPE</th>
                  <th>Estado</th>
                  <th>Observaciones</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {sesiones.map(s => (
                  <tr key={s.id}>
                    <td>{fechaCorta(s.fecha)}</td>
                    <td>
                      <strong>{s.tipo}</strong>
                    </td>
                    <td>{s.duracion ? `${s.duracion} min` : '—'}</td>
                    <td>{s.intensidad || '—'}</td>
                    <td>{s.rpe ?? '—'}</td>
                    <td>
                      <Insignia>{s.estado || 'Realizada'}</Insignia>
                    </td>
                    <td className="tam-85 texto-2">{s.observaciones || '—'}</td>
                    <td>
                      <Boton mini variante="peligro" onClick={() => eliminar(s)}>
                        Borrar
                      </Boton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  )
}

function contarEstaSemana(sesiones) {
  const d = new Date()
  const dia = d.getDay()
  const lunes = new Date(d)
  lunes.setDate(d.getDate() + (dia === 0 ? -6 : 1 - dia))
  const isoLunes = aISO(lunes)
  return sesiones.filter(s => s.fecha >= isoLunes).length
}

function aISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function FormularioFutbol({ onError, onOk }) {
  const [form, setForm] = useState({
    fecha: hoy(),
    tipo: 'Entrenamiento de equipo',
    duracion: '',
    intensidad: 'Media',
    rpe: '',
    estado: 'Realizada',
    observaciones: '',
  })
  const [guardado, setGuardado] = useState('')
  const set = (c, v) => setForm(f => ({ ...f, [c]: v }))

  function enviar(e) {
    e.preventDefault()
    onError('')
    setGuardado('')
    if (!form.fecha) return onError('Selecciona la fecha.')
    const duracion = Number(form.duracion)
    if (!Number.isFinite(duracion) || duracion <= 0 || duracion > 300) {
      return onError('La duración debe estar entre 1 y 300 minutos.')
    }
    const rpe = form.rpe === '' ? null : Number(form.rpe)
    if (rpe !== null && (!Number.isInteger(rpe) || rpe < 1 || rpe > 10)) {
      return onError('El RPE debe ser un entero de 1 a 10.')
    }
    agregar('futbol', {
      fecha: form.fecha,
      tipo: form.tipo,
      duracion,
      intensidad: form.intensidad,
      rpe,
      estado: form.estado,
      observaciones: form.observaciones.trim(),
    })
    setForm(f => ({ ...f, duracion: '', rpe: '', observaciones: '' }))
    setGuardado('Sesión registrada correctamente.')
    onOk()
  }

  return (
    <form onSubmit={enviar} className="formulario formulario-3">
      <Campo etiqueta="Fecha" tipo="date" valor={form.fecha} onChange={v => set('fecha', v)} />
      <Campo etiqueta="Tipo de sesión" valor={form.tipo} onChange={v => set('tipo', v)} opciones={TIPOS_SESION} />
      <Campo
        etiqueta="Duración (min)"
        tipo="number"
        min={1}
        max={300}
        valor={form.duracion}
        onChange={v => set('duracion', v)}
        placeholder="Ej.: 90"
      />
      <Campo
        etiqueta="Intensidad"
        valor={form.intensidad}
        onChange={v => set('intensidad', v)}
        opciones={['Baja', 'Media', 'Alta', 'Muy alta']}
      />
      <Campo
        etiqueta="RPE (1–10)"
        tipo="number"
        valor={form.rpe}
        onChange={v => set('rpe', v)}
        placeholder="Esfuerzo percibido"
        ayuda="Impulsa el cálculo de carga semanal (1–10)"
      />
      <Campo
        etiqueta="Estado"
        valor={form.estado}
        onChange={v => set('estado', v)}
        opciones={['Realizada', 'Programada', 'Cancelada']}
      />
      <Campo
        etiqueta="Observaciones"
        ancho
        filas={2}
        valor={form.observaciones}
        onChange={v => set('observaciones', v)}
        placeholder="Ej.: trabajo de cierres, saltos, lesiones leves…"
      />
      <div className="ancho-completo btn-grupo">
        <Boton tipo="submit" variante="primary">
          Registrar sesión de fútbol
        </Boton>
        {guardado && (
          <span className="exito-form" role="status">
            {guardado}
          </span>
        )}
      </div>
    </form>
  )
}
