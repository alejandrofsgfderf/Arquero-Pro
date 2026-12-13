import { useMemo, useState } from 'react'
import {
  useDatos,
  Panel,
  Campo,
  Boton,
  Modal,
  Insignia,
  Vacio,
  confirmar,
  fechaCorta,
} from '../ui.jsx'
import {
  agregar,
  actualizarItem,
  eliminarItem,
  hoy,
  TIPOS_ACTIVIDAD,
  ESTADOS_ACTIVIDAD,
} from '../store.js'

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const CLASE_TIPO = {
  'Fútbol': 'futbol',
  Arquero: 'arquero',
  Gimnasio: 'gimnasio',
  Partido: 'partido',
  'Recuperación': 'recuperacion',
  Descanso: 'descanso',
}

function iso(d) {
  const mes = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mes}-${dia}`
}

function primerDiaMes(anio, mes) {
  const d = new Date(anio, mes, 1)
  const dia = d.getDay()
  const delta = dia === 0 ? -6 : 1 - dia
  d.setDate(d.getDate() + delta)
  return d
}

export default function Calendario() {
  const datos = useDatos()
  const hoyISO = hoy()
  const [referencia, setReferencia] = useState(() => {
    const [a, m] = hoyISO.split('-').map(Number)
    return { anio: a, mes: m - 1 }
  })
  const [modal, setModal] = useState(null) // {fecha, evento?}
  const [filtroTipo, setFiltroTipo] = useState('Todos')
  const [filtroEstado, setFiltroEstado] = useState('Todos')

  const eventos = useMemo(() => {
    return datos.calendario
      .filter(e => (filtroTipo === 'Todos' || e.tipo === filtroTipo))
      .filter(e => (filtroEstado === 'Todos' || e.estado === filtroEstado))
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
  }, [datos.calendario, filtroTipo, filtroEstado])

  const celdas = useMemo(() => {
    const inicio = primerDiaMes(referencia.anio, referencia.mes)
    const lista = []
    const d = new Date(inicio)
    for (let i = 0; i < 42; i++) {
      lista.push(new Date(d))
      d.setDate(d.getDate() + 1)
    }
    return lista
  }, [referencia])

  const porFecha = useMemo(() => {
    const mapa = new Map()
    for (const e of eventos) {
      if (!mapa.has(e.fecha)) mapa.set(e.fecha, [])
      mapa.get(e.fecha).push(e)
    }
    return mapa
  }, [eventos])

  const nombreMes = new Date(referencia.anio, referencia.mes, 1).toLocaleDateString('es-CO', {
    month: 'long',
    year: 'numeric',
  })

  function mover(delta) {
    setReferencia(({ anio, mes }) => {
      const d = new Date(anio, mes + delta, 1)
      return { anio: d.getFullYear(), mes: d.getMonth() }
    })
  }

  function eliminar(evento) {
    if (confirmar(`¿Eliminar la actividad "${evento.titulo}" del ${evento.fecha}?`)) {
      eliminarItem('calendario', evento.id)
    }
  }

  return (
    <>
      <Panel
        titulo="Calendario interactivo"
        descripcion="Fútbol, sesiones de arquero, gimnasio, partidos, recuperación y descanso. Toca un día para registrar."
        acciones={
          <Boton variante="primary" onClick={() => setModal({ fecha: hoyISO })}>
            + Nueva actividad
          </Boton>
        }
      >
        <div className="calendario-cab">
          <div className="btn-grupo">
            <Boton mini onClick={() => mover(-1)} aria-label="Mes anterior">
              ‹ Anterior
            </Boton>
            <strong style={{ textTransform: 'capitalize' }}>{nombreMes}</strong>
            <Boton mini onClick={() => mover(1)} aria-label="Mes siguiente">
              Siguiente ›
            </Boton>
            <Boton
              mini
              onClick={() => {
                const [a, m] = hoyISO.split('-').map(Number)
                setReferencia({ anio: a, mes: m - 1 })
              }}
            >
              Hoy
            </Boton>
          </div>
          <div className="btn-grupo">
            <select
              value={filtroTipo}
              onChange={e => setFiltroTipo(e.target.value)}
              aria-label="Filtrar por tipo"
              style={{ width: 'auto', padding: '7px 10px', fontSize: '0.83rem' }}
            >
              <option>Todos</option>
              {TIPOS_ACTIVIDAD.map(t => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <select
              value={filtroEstado}
              onChange={e => setFiltroEstado(e.target.value)}
              aria-label="Filtrar por estado"
              style={{ width: 'auto', padding: '7px 10px', fontSize: '0.83rem' }}
            >
              <option>Todos</option>
              {ESTADOS_ACTIVIDAD.map(t => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="calendario-semana" aria-hidden="true">
          {DIAS.map(d => (
            <div key={d}>{d}</div>
          ))}
        </div>
        <div className="calendario-grid" role="grid" aria-label="Calendario mensual">
          {celdas.map(d => {
            const fecha = iso(d)
            const fuera = d.getMonth() !== referencia.mes
            const delDia = porFecha.get(fecha) || []
            return (
              <div
                key={fecha}
                role="gridcell"
                tabIndex={0}
                aria-label={`Día ${fecha}, ${delDia.length} actividad(es)`}
                className={`dia ${fecha === hoyISO ? 'hoy' : ''} ${fuera ? 'fuera' : ''}`}
                onClick={() => setModal({ fecha })}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setModal({ fecha })
                  }
                }}
              >
                <span className="num">{d.getDate()}</span>
                {delDia.slice(0, 3).map(e => (
                  <span
                    key={e.id}
                    className={`evento-chip ${CLASE_TIPO[e.tipo] || 'futbol'} ${e.estado === 'Cancelada' ? 'cancelada' : ''}`}
                    title={`${e.titulo} (${e.estado})`}
                  >
                    {e.titulo || e.tipo}
                  </span>
                ))}
                {delDia.length > 3 && (
                  <span className="texto-3" style={{ fontSize: '0.62rem' }}>
                    +{delDia.length - 3}
                  </span>
                )}
              </div>
            )
          })}
        </div>

        <div className="grafico-leyenda mt-18">
          {Object.entries(CLASE_TIPO).map(([tipo, clase]) => (
            <span key={tipo} className={`evento-chip ${clase}`}>
              {tipo}
            </span>
          ))}
        </div>
      </Panel>

      <Panel
        titulo="Actividades registradas"
        descripcion={`${eventos.length} actividad(es) con los filtros actuales`}
      >
        {eventos.length === 0 ? (
          <Vacio titulo="Sin actividades" texto="Registra tu primera sesión desde el calendario.">
            <Boton variante="primary" onClick={() => setModal({ fecha: hoyISO })}>
              Registrar actividad
            </Boton>
          </Vacio>
        ) : (
          <div className="tabla-cont">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Actividad</th>
                  <th>Tipo</th>
                  <th>Duración</th>
                  <th>Intensidad / RPE</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {eventos.map(e => (
                  <tr key={e.id}>
                    <td>{fechaCorta(e.fecha)}</td>
                    <td>
                      <strong>{e.titulo}</strong>
                      {e.notas && <div className="texto-3">{e.notas}</div>}
                    </td>
                    <td>{e.tipo}</td>
                    <td>{e.duracion ? `${e.duracion} min` : '—'}</td>
                    <td>
                      {e.intensidad || '—'}
                      {e.rpe ? ` · RPE ${e.rpe}` : ''}
                    </td>
                    <td>
                      <Insignia>{e.estado}</Insignia>
                    </td>
                    <td>
                      <div className="btn-grupo">
                        <Boton mini onClick={() => setModal({ fecha: e.fecha, evento: e })}>
                          Editar
                        </Boton>
                        <Boton mini variante="peligro" onClick={() => eliminar(e)}>
                          Borrar
                        </Boton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {modal && (
        <Modal
          titulo={modal.evento ? 'Editar actividad' : `Nueva actividad · ${modal.fecha}`}
          onCerrar={() => setModal(null)}
        >
          <FormularioEvento
            fechaInicial={modal.fecha}
            evento={modal.evento}
            onGuardar={() => setModal(null)}
          />
        </Modal>
      )}
    </>
  )
}

function FormularioEvento({ fechaInicial, evento, onGuardar }) {
  const [form, setForm] = useState(
    evento || {
      fecha: fechaInicial,
      tipo: 'Fútbol',
      titulo: '',
      duracion: '',
      intensidad: 'Media',
      rpe: '',
      estado: 'Programada',
      notas: '',
    },
  )
  const [error, setError] = useState('')

  const set = (campo, valor) => setForm(f => ({ ...f, [campo]: valor }))

  function enviar(e) {
    e.preventDefault()
    setError('')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.fecha)) {
      setError('Selecciona una fecha válida.')
      return
    }
    if (!form.titulo.trim()) {
      setError('Escribe un nombre para la actividad.')
      return
    }
    const duracion = form.duracion === '' ? 0 : Number(form.duracion)
    if (!Number.isFinite(duracion) || duracion < 0 || duracion > 600) {
      setError('Duración entre 0 y 600 minutos.')
      return
    }
    const rpe = form.rpe === '' ? null : Number(form.rpe)
    if (rpe !== null && (!Number.isInteger(rpe) || rpe < 1 || rpe > 10)) {
      setError('El RPE debe ser un número entero de 1 a 10.')
      return
    }
    const registro = {
      fecha: form.fecha,
      tipo: form.tipo,
      titulo: form.titulo.trim(),
      duracion,
      intensidad: form.intensidad,
      rpe,
      estado: form.estado,
      notas: form.notas.trim(),
    }
    if (evento) actualizarItem('calendario', evento.id, registro)
    else agregar('calendario', registro)
    onGuardar()
  }

  return (
    <form onSubmit={enviar} className="formulario formulario-2">
      <Campo etiqueta="Fecha" tipo="date" valor={form.fecha} onChange={v => set('fecha', v)} requerido />
      <Campo
        etiqueta="Tipo"
        valor={form.tipo}
        onChange={v => set('tipo', v)}
        opciones={TIPOS_ACTIVIDAD}
      />
      <Campo
        etiqueta="Nombre de la actividad"
        ancho
        valor={form.titulo}
        onChange={v => set('titulo', v)}
        placeholder="Ej.: Entrenamiento de arquero — reacción y cierres"
        requerido
      />
      <Campo
        etiqueta="Duración (min)"
        tipo="number"
        min={0}
        max={600}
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
        ayuda="Opcional (1–10). Sin RPE no se computa carga."
      />
      <Campo
        etiqueta="Estado"
        valor={form.estado}
        onChange={v => set('estado', v)}
        opciones={ESTADOS_ACTIVIDAD}
      />
      <Campo
        etiqueta="Notas"
        ancho
        filas={2}
        valor={form.notas}
        onChange={v => set('notas', v)}
        placeholder="Observaciones, molestias, repeticiones…"
      />
      {error && (
        <div className="error-form ancho-completo" role="alert">
          {error}
        </div>
      )}
      <div className="ancho-completo btn-grupo">
        <Boton tipo="submit" variante="primary">
          {evento ? 'Guardar cambios' : 'Registrar actividad'}
        </Boton>
        <Boton variante="fantasma" onClick={onGuardar}>
          Cancelar
        </Boton>
      </div>
    </form>
  )
}
