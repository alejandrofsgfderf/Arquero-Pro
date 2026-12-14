import { useState } from 'react'
import {
  useDatos,
  Panel,
  Campo,
  Boton,
  Insignia,
  Modal,
  Vacio,
  Aviso,
} from '../ui.jsx'
import {
  cambiarEstadoPropuesta,
  integrarPropuesta,
  semanaDeFecha,
  validarPropuesta,
} from '../planning.js'
import { actualizarItem } from '../store.js'

const FILTROS = [
  ['todas', 'Todas'],
  ['pendiente', 'Pendientes'],
  ['aprobada', 'Aprobadas'],
  ['rechazada', 'Rechazadas'],
]

export default function Propuestas() {
  const datos = useDatos()
  const [filtro, setFiltro] = useState('pendiente')
  const [abierto, setAbierto] = useState(null)
  const [aviso, setAviso] = useState(null)

  const lista = (datos.propuestas || [])
    .filter(p => filtro === 'todas' || p.estado === filtro)
    .sort((a, b) => (b.creada || '').localeCompare(a.creada || ''))

  const pendientes = (datos.propuestas || []).filter(p => p.estado === 'pendiente').length

  function rechazar(p) {
    const motivo = window.prompt('Motivo del rechazo (opcional):', '')
    if (motivo === null) return
    cambiarEstadoPropuesta(p.id, 'rechazada', motivo)
    setAviso({ tipo: 'info', texto: `Propuesta «${p.nombre}» rechazada.` })
    setAbierto(null)
  }

  function aprobar(p, destinos) {
    try {
      cambiarEstadoPropuesta(p.id, 'aprobada')
      if (destinos.length) {
        for (const d of destinos) integrarPropuesta(p.id, d)
      }
      setAviso({
        tipo: 'exito',
        texto:
          destinos.length > 0
            ? `Propuesta aprobada e integrada a: ${destinos.join(' y ')}.`
            : 'Propuesta aprobada. Puedes integrarla cuando quieras.',
      })
      setAbierto(null)
    } catch (error) {
      setAviso({ tipo: 'peligro', texto: error.message })
    }
  }

  function editarEjercicio(p, sesionIdx, ejIdx, cambios) {
    const nuevasSesiones = p.datos.sesiones.map((s, i) =>
      i === sesionIdx
        ? {
            ...s,
            ejercicios: s.ejercicios.map((e, j) => (j === ejIdx ? { ...e, ...cambios } : e)),
          }
        : s,
    )
    actualizarItem('propuestas', p.id, { datos: { ...p.datos, sesiones: nuevasSesiones } })
  }

  function editarSesion(p, sesionIdx, cambios) {
    const nuevasSesiones = p.datos.sesiones.map((s, i) =>
      i === sesionIdx ? { ...s, ...cambios } : s,
    )
    actualizarItem('propuestas', p.id, { datos: { ...p.datos, sesiones: nuevasSesiones } })
  }

  function revalidar(p) {
    const r = validarPropuesta(
      { ...p, sesiones: p.datos.sesiones, nombre: p.nombre, tipo: p.tipo },
      datos,
    )
    setAviso(
      r.ok
        ? { tipo: 'exito', texto: 'La propuesta editada sigue siendo válida.' }
        : { tipo: 'peligro', texto: r.error },
    )
  }

  return (
    <>
      <Panel
        titulo="Propuestas pendientes de aprobación"
        descripcion="Ninguna propuesta entra al plan ni al calendario sin tu decisión explícita."
        acciones={
          <div className="tabs" style={{ margin: 0, border: 'none', paddingBottom: 0 }}>
            {FILTROS.map(([id, txt]) => (
              <button
                key={id}
                type="button"
                className={filtro === id ? 'active' : ''}
                onClick={() => setFiltro(id)}
              >
                {txt}
                {id === 'pendiente' && pendientes > 0 ? ` (${pendientes})` : ''}
              </button>
            ))}
          </div>
        }
      >
        {aviso && (
          <div className="mb-18">
            <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>
          </div>
        )}

        {lista.length === 0 ? (
          <Vacio
            titulo={filtro === 'pendiente' ? 'Sin propuestas pendientes' : 'Sin propuestas en este estado'}
            texto="Genera una propuesta con el entrenador IA (o un borrador local) y aparecerá aquí para tu aprobación."
          />
        ) : (
          <div className="lista">
            {lista.map(p => (
              <div key={p.id} className="fila">
                <div style={{ flex: 1, minWidth: 250 }}>
                  <div className="fila-titulo">
                    {p.nombre} <Insignia>{p.estado}</Insignia>{' '}
                    <Insignia tono={p.fuente === 'ia' ? 'morado' : 'gris'}>
                      {p.fuente === 'ia' ? 'Gemini' : p.fuente === 'local' ? 'local' : 'importada'}
                    </Insignia>
                  </div>
                  <div className="fila-detalle">
                    {p.tipo === 'mesociclo' ? 'Mesociclo 4 semanas' : 'Rutina de gimnasio'} ·{' '}
                    {p.datos?.sesiones?.length || 0} sesión(es) · creada{' '}
                    {new Date(p.creada).toLocaleDateString('es-CO')}
                  </div>
                  {p.justificacion && (
                    <p className="texto-3 sin-margen" style={{ marginTop: 4 }}>
                      {p.justificacion.slice(0, 140)}
                      {p.justificacion.length > 140 ? '…' : ''}
                    </p>
                  )}
                </div>
                <div className="btn-grupo">
                  <Boton mini onClick={() => setAbierto(p)}>
                    Revisar
                  </Boton>
                  {p.estado === 'pendiente' && (
                    <>
                      <Boton mini variante="exito" onClick={() => aprobar(p, [])}>
                        Aprobar
                      </Boton>
                      <Boton mini variante="peligro" onClick={() => rechazar(p)}>
                        Rechazar
                      </Boton>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {abierto && (
        <Modal titulo={`Propuesta: ${abierto.nombre}`} onCerrar={() => setAbierto(null)}>
          <DetallePropuesta
            propuesta={abierto}
            onCerrar={() => setAbierto(null)}
            onAprobar={aprobar}
            onRechazar={rechazar}
            onEditarEjercicio={editarEjercicio}
            onEditarSesion={editarSesion}
            onRevalidar={revalidar}
          />
        </Modal>
      )}
    </>
  )
}

function DetallePropuesta({
  propuesta: p,
  onCerrar,
  onAprobar,
  onRechazar,
  onEditarEjercicio,
  onEditarSesion,
  onRevalidar,
}) {
  // Nota: leer de nuevo desde el store para ver ediciones en vivo
  const datos = useDatos()
  const pActual = datos.propuestas.find(x => x.id === p.id) || p
  const [destinos, setDestinos] = useState({ plan: pActual.tipo === 'mesociclo', calendario: true })

  return (
    <div>
      <div className="fila-superior">
        <div>
          <Insignia>{pActual.estado}</Insignia>{' '}
          <Insignia tono={pActual.fuente === 'ia' ? 'morado' : 'gris'}>
            {pActual.fuente === 'ia' ? 'Generada con Gemini' : pActual.fuente === 'local' ? 'Borrador local (sin IA)' : 'Importada'}
          </Insignia>
        </div>
        <span className="texto-3">{new Date(pActual.creada).toLocaleString('es-CO')}</span>
      </div>

      {pActual.justificacion && (
        <div className="aviso info mb-18">
          <span aria-hidden="true">ℹ</span>
          <div>
            <strong>Justificación de cargas:</strong> {pActual.justificacion}
            {pActual.distribucionCargas && (
              <>
                <br />
                <strong>Distribución:</strong> {pActual.distribucionCargas}
              </>
            )}
            {pActual.progresion && (
              <>
                <br />
                <strong>Progresión:</strong> {pActual.progresion}
              </>
            )}
            {pActual.descarga && (
              <>
                <br />
                <strong>Descarga:</strong> {pActual.descarga}
              </>
            )}
          </div>
        </div>
      )}

      {Array.isArray(pActual.fuentes) && pActual.fuentes.length > 0 && (
        <div className="tarjeta mb-18" style={{ background: 'var(--panel-3)' }}>
          <strong>Fuentes consultadas (libro y página):</strong>
          <ul className="texto-2" style={{ paddingLeft: 20, marginTop: 8 }}>
            {pActual.fuentes.map((f, i) => (
              <li key={i} style={{ marginBottom: 4 }}>
                {typeof f === 'string' ? f : f.texto || `(${f.libroTitulo || f.libro}, pág. ${f.pagina})`}
              </li>
            ))}
          </ul>
          <p className="texto-3 sin-margen">
            Citas tomadas de los libros de Horacio E. Anselmi cargados en conocimientos/. Si una cita
            no existe en el texto, la app la descarta automáticamente.
          </p>
        </div>
      )}

      <ResumenSemanal propuesta={pActual} />

      {pActual.avisos?.length > 0 && (
        <div className="lista mb-18">
          {pActual.avisos.map((a, i) => (
            <Aviso key={i} tipo="aviso">
              {a}
            </Aviso>
          ))}
        </div>
      )}

      <div className="lista" style={{ maxHeight: 340, overflowY: 'auto' }}>
        {(pActual.datos?.sesiones || []).map((s, i) => (
          <div key={i} className="tarjeta" style={{ background: 'var(--panel-3)' }}>
            <div className="formulario formulario-3" style={{ marginBottom: 8 }}>
              <Campo
                etiqueta="Fecha"
                tipo="date"
                valor={s.fecha}
                onChange={v => onEditarSesion(pActual, i, { fecha: v })}
              />
              <Campo
                etiqueta="Nombre"
                valor={s.nombre || ''}
                onChange={v => onEditarSesion(pActual, i, { nombre: v })}
              />
              <Campo
                etiqueta="Duración (min)"
                tipo="number"
                min={0}
                valor={s.duracion ?? ''}
                onChange={v => onEditarSesion(pActual, i, { duracion: Number(v) || 0 })}
              />
            </div>
            {(s.ejercicios || []).map((ej, j) => (
              <div key={j} className="ejercicio-linea" style={{ flexWrap: 'wrap' }}>
                <div style={{ minWidth: 150 }}>
                  <strong>{ej.nombre}</strong>
                  <div className="texto-3">{ej.objetivo || ''}</div>
                </div>
                <div className="dosis">
                  {ej.series ? `${ej.series} × ` : ''}
                  {ej.repeticiones ? `${ej.repeticiones} reps` : ''}
                  {ej.segundos ? `${ej.segundos} seg` : ''}
                </div>
                <div className="btn-grupo">
                  <input
                    aria-label={`Peso de ${ej.nombre}`}
                    type="number"
                    min={0}
                    step="0.5"
                    value={ej.pesoKg ?? ''}
                    placeholder="peso (kg)"
                    style={{
                      width: 110,
                      padding: '6px 8px',
                      fontSize: '0.82rem',
                      borderColor:
                        ej.pesoKg == null ? 'rgba(255, 181, 71, 0.55)' : undefined,
                    }}
                    onChange={e =>
                      onEditarEjercicio(pActual, i, j, {
                        pesoKg: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                  />
                  {ej.pesoKg == null && (
                    <span className="texto-3 tam-85" title="Sin peso definido: lo eliges tú">
                      pendiente
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        ))}
        {(pActual.datos?.sesiones || []).length === 0 && (
          <p className="texto-2">Esta propuesta no tiene sesiones.</p>
        )}
      </div>

      <div className="mt-18">
        <div className="campo">
          <span className="etiqueta">Al aprobar, integrar en:</span>
          <div className="btn-grupo">
            {pActual.tipo === 'mesociclo' && (
              <label className="tam-85" style={{ display: 'flex', gap: 7, alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={destinos.plan}
                  onChange={e => setDestinos(d => ({ ...d, plan: e.target.checked }))}
                  style={{ width: 'auto' }}
                />
                Plan mensual (4 semanas)
              </label>
            )}
            <label className="tam-85" style={{ display: 'flex', gap: 7, alignItems: 'center' }}>
              <input
                type="checkbox"
                checked={destinos.calendario}
                onChange={e => setDestinos(d => ({ ...d, calendario: e.target.checked }))}
                style={{ width: 'auto' }}
              />
              Calendario (como actividades programadas)
            </label>
          </div>
        </div>
      </div>

      <div className="btn-grupo mt-18">
        <Boton onClick={onRevalidar}>Validar edición</Boton>
        {pActual.estado === 'pendiente' ? (
          <>
            <Boton
              variante="primary"
              onClick={() =>
                onAprobar(
                  pActual,
                  [
                    destinos.plan && pActual.tipo === 'mesociclo' ? 'plan' : null,
                    destinos.calendario ? 'calendario' : null,
                  ].filter(Boolean),
                )
              }
            >
              Aprobar propuesta
            </Boton>
            <Boton variante="peligro" onClick={() => onRechazar(pActual)}>
              Rechazar
            </Boton>
          </>
        ) : (
          <span className="texto-3">
            Estado actual: {pActual.estado}
            {pActual.motivo ? ` · motivo: ${pActual.motivo}` : ''}
          </span>
        )}
        <Boton variante="fantasma" onClick={onCerrar}>
          Cerrar
        </Boton>
      </div>
    </div>
  )
}

/** Progresión semanal del bloque: qué incluye cada semana y cuántas sesiones. */
function ResumenSemanal({ propuesta }) {
  const sesiones = propuesta?.datos?.sesiones || []
  const inicio = propuesta?.datos?.inicio || sesiones[0]?.fecha
  if (!sesiones.length || !inicio) return null

  const porSemana = [1, 2, 3, 4].map(n => ({
    n,
    sesiones: sesiones.filter(s => semanaDeFecha(inicio, s.fecha) === n),
    descripcion: (propuesta.datos?.semanas || []).find(w => Number(w.n) === n),
  }))
  const sinPeso = sesiones.reduce(
    (total, s) => total + (s.ejercicios || []).filter(ej => ej.pesoKg == null).length,
    0,
  )
  const totalEjercicios = sesiones.reduce((t, s) => t + (s.ejercicios || []).length, 0)

  return (
    <div className="mb-18">
      <div className="tarjeta" style={{ background: 'var(--panel-3)' }}>
        <h3 className="mb-18" style={{ fontSize: '0.95rem' }}>
          Progresión semanal
        </h3>
        <div className="grid grid-4">
          {porSemana.map(s => (
            <div key={s.n}>
              <div className="texto-3 tam-85">Semana {s.n}</div>
              <div style={{ fontWeight: 700, fontSize: '1.35rem', lineHeight: 1.2 }}>
                {s.sesiones.length}
              </div>
              <div className="texto-3 tam-85">sesión(es)</div>
              {s.descripcion?.objetivo && (
                <div className="tam-85" style={{ marginTop: 4 }}>
                  {s.descripcion.objetivo}
                </div>
              )}
              {s.descripcion?.enfoque && (
                <div className="texto-3 tam-85">{s.descripcion.enfoque}</div>
              )}
            </div>
          ))}
        </div>
        {totalEjercicios > 0 && (
          <p className="texto-3 tam-85 sin-margen" style={{ marginTop: 12 }}>
            {totalEjercicios} ejercicio(s) planificados ·{' '}
            <strong>{sinPeso}</strong> sin peso definido (los eliges tú antes de ejecutar).
          </p>
        )}
      </div>
    </div>
  )
}
