import { useState } from 'react'
import {
  useDatos,
  Panel,
  Campo,
  Boton,
  Insignia,
  Modal,
  Vacio,
  confirmar,
  fechaCorta,
} from '../ui.jsx'
import { agregar, actualizarItem, eliminarItem, hoy, uid, OBJETIVOS_EJERCICIO } from '../store.js'
import { progresoEjercicios, sumar } from '../stats.js'

export default function Gimnasio() {
  const datos = useDatos()
  const [abriendo, setAbriendo] = useState(false)
  const [editando, setEditando] = useState(null)
  const [error, setError] = useState('')

  const sesiones = [...datos.gimnasio].sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))
  const volumen = sumar(sesiones, s =>
    sumar(s.ejercicios || [], e => sumar(e.series || [], se => (se.peso || 0) * (se.repeticiones || 0))),
  )
  const progreso = progresoEjercicios(datos)

  function eliminar(sesion) {
    if (confirmar(`¿Eliminar la sesión de gimnasio del ${sesion.fecha} (${sesion.nombre})?`)) {
      eliminarItem('gimnasio', sesion.id)
    }
  }

  return (
    <>
      <div className="grid grid-3 mb-18">
        <div className="tarjeta">
          <h3>Sesiones de gimnasio</h3>
          <div className="valor">{sesiones.length}</div>
          <div className="detalle">registradas</div>
        </div>
        <div className="tarjeta">
          <h3>Volumen levantado</h3>
          <div className="valor">
            {volumen > 0 ? volumen.toLocaleString('es-CO') : '—'}
            <small> kg</small>
          </div>
          <div className="detalle">peso × repeticiones (solo tus registros)</div>
        </div>
        <div className="tarjeta">
          <h3>Ejercicios con progreso</h3>
          <div className="valor">{progreso.length || '—'}</div>
          <div className="detalle">con peso registrado</div>
        </div>
      </div>

      <Panel
        titulo="Sesiones de gimnasio"
        descripcion="Series, repeticiones, trabajos por segundos, peso, descanso y esfuerzo percibido."
        acciones={
          <Boton variante="primary" onClick={() => setAbriendo(true)}>
            + Nueva sesión
          </Boton>
        }
      >
        {sesiones.length === 0 ? (
          <Vacio
            titulo="Sin sesiones de gimnasio"
            texto="Registra tu primera sesión completa con sus ejercicios y dosificaciones."
          >
            <Boton variante="primary" onClick={() => setAbriendo(true)}>
              Crear sesión
            </Boton>
          </Vacio>
        ) : (
          <div className="lista">
            {sesiones.map(s => (
              <article key={s.id} className="semana-plan">
                <div className="cab">
                  <strong>{fechaCorta(s.fecha)}</strong>
                  <strong>{s.nombre}</strong>
                  <Insignia tono="verde">
                    {s.ejercicios?.length || 0} ejercicios
                  </Insignia>
                  {s.origen === 'v1' && <Insignia tono="gris">importada v1</Insignia>}
                </div>
                {s.ejercicios?.map(ej => (
                  <div key={ej.id} className="ejercicio-linea">
                    <div>
                      <strong>{ej.nombre}</strong>{' '}
                      <span className="badge gris" style={{ fontSize: '0.62rem' }}>
                        {ej.objetivo}
                      </span>
                    </div>
                    <div className="dosis">
                      {(ej.series || [])
                        .map(se =>
                          se.repeticiones
                            ? `${se.peso ? `${se.peso} kg × ` : ''}${se.repeticiones} reps`
                            : `${se.segundos} seg`,
                        )
                        .join(' · ') || '—'}
                      {ej.descanso ? ` · descanso ${ej.descanso}s` : ''}
                    </div>
                  </div>
                ))}
                {s.observaciones && <p className="texto-3 sin-margen">{s.observaciones}</p>}
                <div className="btn-grupo">
                  <Boton mini onClick={() => setEditando(s)}>
                    Editar
                  </Boton>
                  <Boton mini variante="peligro" onClick={() => eliminar(s)}>
                    Eliminar
                  </Boton>
                </div>
              </article>
            ))}
          </div>
        )}
      </Panel>

      {error && (
        <div className="error-form mt-18" role="alert">
          {error}
        </div>
      )}

      {(abriendo || editando) && (
        <Modal
          titulo={editando ? 'Editar sesión de gimnasio' : 'Nueva sesión de gimnasio'}
          onCerrar={() => {
            setAbriendo(false)
            setEditando(null)
            setError('')
          }}
        >
          <FormularioSesion
            sesion={editando}
            error={error}
            setError={setError}
            onCerrar={() => {
              setAbriendo(false)
              setEditando(null)
              setError('')
            }}
          />
        </Modal>
      )}
    </>
  )
}

function FormularioSesion({ sesion, error, setError, onCerrar }) {
  const [form, setForm] = useState({
    fecha: sesion?.fecha || hoy(),
    nombre: sesion?.nombre || 'Sesión de gimnasio',
    observaciones: sesion?.observaciones || '',
  })
  const [ejercicios, setEjercicios] = useState(
    sesion?.ejercicios?.length
      ? sesion.ejercicios.map(e => ({
          ...e,
          series: (e.series || []).map(se => ({ ...se })),
        }))
      : [nuevoEjercicio()],
  )

  const set = (c, v) => setForm(f => ({ ...f, [c]: v }))

  function actualizarEjercicio(id, cambios) {
    setEjercicios(lista =>
      lista.map(e => (e.id === id ? { ...e, ...cambios } : e)),
    )
  }

  function agregarEjercicio() {
    setEjercicios(lista => [...lista, nuevoEjercicio()])
  }

  function quitarEjercicio(id) {
    setEjercicios(lista => (lista.length > 1 ? lista.filter(e => e.id !== id) : lista))
  }

  function actualizarSerie(ejId, serieId, cambios) {
    setEjercicios(lista =>
      lista.map(e =>
        e.id === ejId
          ? { ...e, series: e.series.map(s => (s.id === serieId ? { ...s, ...cambios } : s)) }
          : e,
      ),
    )
  }

  function agregarSerie(ejId) {
    setEjercicios(lista =>
      lista.map(e =>
        e.id === ejId
          ? {
              ...e,
              series: [
                ...e.series,
                {
                  id: uid(),
                  peso: e.series[e.series.length - 1]?.peso ?? 0,
                  repeticiones: e.series[e.series.length - 1]?.repeticiones ?? 0,
                  segundos: 0,
                },
              ],
            }
          : e,
      ),
    )
  }

  function quitarSerie(ejId, serieId) {
    setEjercicios(lista =>
      lista.map(e =>
        e.id === ejId ? { ...e, series: e.series.filter(s => s.id !== serieId) } : e,
      ),
    )
  }

  function guardar(e) {
    e.preventDefault()
    setError('')
    if (!form.fecha) return setError('Selecciona la fecha.')
    if (!form.nombre.trim()) return setError('Ponle un nombre a la sesión.')
    for (const ej of ejercicios) {
      if (!ej.nombre.trim()) return setError('Todos los ejercicios necesitan nombre.')
      if (!ej.series.length) return setError(`"${ej.nombre}" no tiene series.`)
      for (const se of ej.series) {
        const peso = Number(se.peso) || 0
        const reps = Number(se.repeticiones) || 0
        const seg = Number(se.segundos) || 0
        if (peso < 0 || peso > 1000) return setError(`Peso inválido en "${ej.nombre}".`)
        if (reps < 0 || reps > 200) return setError(`Repeticiones inválidas en "${ej.nombre}".`)
        if (seg < 0 || seg > 1800) return setError(`Segundos inválidos en "${ej.nombre}".`)
        if (reps === 0 && seg === 0) {
          return setError(`"${ej.nombre}": cada serie necesita repeticiones o segundos.`)
        }
      }
    }

    const registro = {
      fecha: form.fecha,
      nombre: form.nombre.trim(),
      observaciones: form.observaciones.trim(),
      ejercicios: ejercicios.map(ej => ({
        id: ej.id,
        nombre: ej.nombre.trim(),
        objetivo: ej.objetivo,
        descanso: Number(ej.descanso) || 0,
        rpe: ej.rpe === '' || ej.rpe == null ? null : Number(ej.rpe),
        notas: ej.notas || '',
        series: ej.series.map(se => ({
          id: se.id,
          peso: Number(se.peso) || 0,
          repeticiones: Number(se.repeticiones) || 0,
          segundos: Number(se.segundos) || 0,
        })),
      })),
    }

    if (sesion) actualizarItem('gimnasio', sesion.id, registro)
    else agregar('gimnasio', registro)
    onCerrar()
  }

  return (
    <form onSubmit={guardar} className="formulario">
      <div className="formulario formulario-2" style={{ marginBottom: 0 }}>
        <Campo etiqueta="Fecha" tipo="date" valor={form.fecha} onChange={v => set('fecha', v)} />
        <Campo
          etiqueta="Nombre de la sesión"
          valor={form.nombre}
          onChange={v => set('nombre', v)}
          placeholder="Ej.: Fuerza inferior + tronco"
        />
      </div>

      <div className="lista">
        {ejercicios.map(ej => (
          <div key={ej.id} className="tarjeta" style={{ background: 'var(--panel-3)' }}>
            <div className="formulario formulario-2" style={{ marginBottom: 10 }}>
              <Campo
                etiqueta="Ejercicio"
                valor={ej.nombre}
                onChange={v => actualizarEjercicio(ej.id, { nombre: v })}
                placeholder="Ej.: Sentadilla trasera"
              />
              <Campo
                etiqueta="Objetivo"
                valor={ej.objetivo}
                onChange={v => actualizarEjercicio(ej.id, { objetivo: v })}
                opciones={OBJETIVOS_EJERCICIO}
              />
              <Campo
                etiqueta="Descanso entre series (seg)"
                tipo="number"
                min={0}
                max={900}
                valor={ej.descanso}
                onChange={v => actualizarEjercicio(ej.id, { descanso: v })}
              />
              <Campo
                etiqueta="RPE del ejercicio (1–10)"
                tipo="number"
                min={1}
                max={10}
                valor={ej.rpe ?? ''}
                onChange={v => actualizarEjercicio(ej.id, { rpe: v })}
              />
            </div>

            <div className="etiqueta" style={{ marginBottom: 6 }}>
              Series (peso × repeticiones o segundos)
            </div>
            <div className="lista">
              {ej.series.map((se, idx) => (
                <div key={se.id} className="formulario formulario-3" style={{ alignItems: 'end' }}>
                  <Campo
                    etiqueta={`Serie ${idx + 1} · peso (kg)`}
                    tipo="number"
                    min={0}
                    step="0.5"
                    valor={se.peso}
                    onChange={v => actualizarSerie(ej.id, se.id, { peso: v })}
                  />
                  <Campo
                    etiqueta="Repeticiones"
                    tipo="number"
                    min={0}
                    max={200}
                    valor={se.repeticiones}
                    onChange={v => actualizarSerie(ej.id, se.id, { repeticiones: v })}
                  />
                  <Campo
                    etiqueta="o segundos"
                    tipo="number"
                    min={0}
                    max={1800}
                    valor={se.segundos}
                    onChange={v => actualizarSerie(ej.id, se.id, { segundos: v })}
                  />
                  <div className="campo">
                    <span className="etiqueta">&nbsp;</span>
                    <Boton mini variante="peligro" onClick={() => quitarSerie(ej.id, se.id)}>
                      Quitar serie
                    </Boton>
                  </div>
                </div>
              ))}
            </div>
            <div className="btn-grupo mt-18">
              <Boton mini onClick={() => agregarSerie(ej.id)}>
                + Serie
              </Boton>
              <Boton mini variante="peligro" onClick={() => quitarEjercicio(ej.id)}>
                Quitar ejercicio
              </Boton>
            </div>
          </div>
        ))}
      </div>

      <div className="btn-grupo">
        <Boton onClick={agregarEjercicio}>+ Ejercicio</Boton>
      </div>

      <Campo
        etiqueta="Observaciones de la sesión"
        filas={2}
        valor={form.observaciones}
        onChange={v => set('observaciones', v)}
        placeholder="Cómo te sentiste, molestias, técnica…"
      />

      {error && (
        <div className="error-form" role="alert">
          {error}
        </div>
      )}

      <div className="btn-grupo">
        <Boton tipo="submit" variante="primary">
          {sesion ? 'Guardar cambios' : 'Guardar sesión'}
        </Boton>
        <Boton variante="fantasma" onClick={onCerrar}>
          Cancelar
        </Boton>
      </div>
    </form>
  )
}

function nuevoEjercicio() {
  return {
    id: uid(),
    nombre: '',
    objetivo: 'Fuerza',
    descanso: 90,
    rpe: null,
    notas: '',
    series: [{ id: uid(), peso: 0, repeticiones: 8, segundos: 0 }],
  }
}
