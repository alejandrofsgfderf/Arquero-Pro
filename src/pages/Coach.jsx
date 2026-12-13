import { useEffect, useRef, useState } from 'react'
import {
  useDatos,
  Panel,
  Campo,
  Boton,
  Aviso,
  Insignia,
  navegar,
  confirmar,
} from '../ui.jsx'
import { actualizar, hoy } from '../store.js'
import {
  listarModelos,
  generarPropuesta,
  conversar,
  MODELOS_SUGERIDOS,
} from '../gemini.js'
import { validarPropuesta, guardarPropuesta, borradorLocal } from '../planning.js'
import { cargarTextos } from '../knowledge.js'

export default function Coach() {
  const datos = useDatos()
  const [pestana, setPestana] = useState('chat')
  const [proxyUrl, setProxyUrl] = useState(datos.ajustes?.proxyUrl || '')
  const [modelo, setModelo] = useState(datos.ajustes?.modelo || MODELOS_SUGERIDOS[0])
  const [modelosRemotos, setModelosRemotos] = useState(null)
  const [estado, setEstado] = useState({ tipo: '', texto: '' })
  const [procesando, setProcesando] = useState(false)

  // Chat
  const [historial, setHistorial] = useState(datos.chat || [])
  const [pregunta, setPregunta] = useState('')
  const chatRef = useRef(null)

  // Propuestas
  const [objetivo, setObjetivo] = useState('')
  const [sesionesSemana, setSesionesSemana] = useState('3')
  const [tipoPropuesta, setTipoPropuesta] = useState('rutina_gimnasio')
  const [previa, setPrevia] = useState(null)
  const [avisosPropuesta, setAvisosPropuesta] = useState([])

  const conectado = Boolean(proxyUrl && /^https?:\/\//i.test(proxyUrl))

  useEffect(() => {
    const c = chatRef.current
    if (c && typeof c.scrollTo === 'function') {
      c.scrollTo({ top: c.scrollHeight })
    } else if (c) {
      c.scrollTop = c.scrollHeight
    }
  }, [historial, procesando])

  useEffect(() => {
    actualizar(d => ({ ...d, chat: historial.slice(-60) }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historial.length])

  async function probarConexion() {
    setEstado({ tipo: 'info', texto: 'Probando conexión…' })
    actualizar(d => ({ ...d, ajustes: { ...d.ajustes, proxyUrl, modelo } }))
    const modelos = await listarModelos(proxyUrl)
    if (modelos) {
      setModelosRemotos(modelos)
      setEstado({
        tipo: 'exito',
        texto: `Conectado. Modelos disponibles: ${modelos.slice(0, 6).join(', ')}${modelos.length > 6 ? '…' : ''}`,
      })
    } else {
      setEstado({
        tipo: 'peligro',
        texto:
          'No se pudo leer la lista de modelos. Revisa la URL del servicio y que el proxy esté desplegado (ver serverless/README).',
      })
    }
  }

  async function enviarChat(e) {
    e.preventDefault()
    const texto = pregunta.trim()
    if (!texto || procesando) return
    if (!conectado) {
      setEstado({
        tipo: 'aviso',
        texto: 'Configura primero la URL del servicio de IA en «Conexión».',
      })
      setPestana('conexion')
      return
    }
    setEstado({ tipo: '', texto: '' })
    const nuevoHistorial = [...historial, { rol: 'usuario', texto, ts: Date.now() }]
    setHistorial(nuevoHistorial)
    setPregunta('')
    setProcesando(true)
    try {
      const respuesta = await conversar({
        proxyUrl,
        modelo,
        datos,
        historial: nuevoHistorial.filter(m => m.rol !== 'sistema'),
        pregunta: texto,
        documentosActivos: cargarTextos().length,
      })
      setHistorial(h => [...h, { rol: 'ia', texto: respuesta, ts: Date.now() }])
    } catch (error) {
      setHistorial(h => [
        ...h,
        { rol: 'ia', texto: `⚠ ${error.message}`, ts: Date.now(), error: true },
      ])
    } finally {
      setProcesando(false)
    }
  }

  async function generar() {
    if (procesando) return
    setPrevia(null)
    setAvisosPropuesta([])
    if (!conectado) {
      setEstado({
        tipo: 'aviso',
        texto: 'Sin servicio de IA configurado. Puedes generar un borrador local con reglas transparentes (sin IA).',
      })
      return
    }
    setProcesando(true)
    setEstado({ tipo: 'info', texto: 'Generando propuesta con Gemini…' })
    try {
      const propuesta = await generarPropuesta({
        proxyUrl,
        modelo,
        datos,
        objetivo,
        sesionesSemana,
        tipo: tipoPropuesta,
      })
      const validacion = validarPropuesta(propuesta, datos)
      if (!validacion.ok) {
        setEstado({ tipo: 'peligro', texto: `La propuesta no pasó la validación: ${validacion.error}` })
        return
      }
      setPrevia({ ...propuesta, fuente: 'ia' })
      setAvisosPropuesta(validacion.avisos)
      setEstado({
        tipo: 'exito',
        texto: 'Propuesta generada. Revísala: queda como PENDIENTE hasta que la apruebes.',
      })
    } catch (error) {
      setEstado({ tipo: 'peligro', texto: error.message })
    } finally {
      setProcesando(false)
    }
  }

  function generarLocal() {
    setPrevia(null)
    setAvisosPropuesta([])
    if (
      datos.plan?.inicio &&
      !confirmar('El borrador local reemplaza la vista previa actual. ¿Continuar?')
    ) {
      return
    }
    const b = borradorLocal(datos, {
      inicio: hoy(),
      sesionesGimnasio: sesionesSemana,
      objetivo,
    })
    const validacion = validarPropuesta(b, datos)
    if (!validacion.ok) {
      setEstado({ tipo: 'peligro', texto: validacion.error })
      return
    }
    setPrevia(b)
    setAvisosPropuesta(validacion.avisos)
    setEstado({
      tipo: 'info',
      texto: 'Borrador local generado con reglas de periodización (SIN inteligencia artificial).',
    })
  }

  function guardarComoPropuesta() {
    try {
      guardarPropuesta(previa, datos, { fuente: previa.fuente === 'local' ? 'local' : 'ia' })
      setPrevia(null)
      setEstado({
        tipo: 'exito',
        texto: 'Propuesta guardada como PENDIENTE de aprobación.',
      })
      if (confirmar('¿Ir a la sección de Propuestas para revisarla?')) navegar('propuestas')
    } catch (error) {
      setEstado({ tipo: 'peligro', texto: error.message })
    }
  }

  const pendientes = (datos.propuestas || []).filter(p => p.estado === 'pendiente').length

  return (
    <>
      <Panel
        titulo="ARQUERO PRO Coach"
        descripcion="Entrenador de inteligencia artificial para guardametas: analiza tus datos reales, propone rutinas y mesociclos, y justifica cada decisión."
        acciones={
          <div className="tabs" style={{ margin: 0, border: 'none', paddingBottom: 0 }}>
            {[
              ['chat', 'Conversar'],
              ['propuesta', 'Generar propuesta'],
              ['conexion', 'Conexión'],
            ].map(([id, txt]) => (
              <button
                key={id}
                type="button"
                className={pestana === id ? 'active' : ''}
                onClick={() => setPestana(id)}
              >
                {txt}
              </button>
            ))}
          </div>
        }
      >
        {estado.texto && (
          <div className="mb-18">
            <Aviso
              tipo={
                estado.tipo === 'exito'
                  ? 'exito'
                  : estado.tipo === 'peligro'
                    ? 'peligro'
                    : estado.tipo === 'aviso'
                      ? 'aviso'
                      : 'info'
              }
            >
              {estado.texto}
            </Aviso>
          </div>
        )}

        {!conectado && pestana !== 'conexion' && (
          <div className="mb-18">
            <Aviso tipo="aviso">
              El entrenador IA necesita un <strong>servicio proxy</strong> que guarde la clave de
              Gemini (la clave nunca va en el código del navegador). Despliega{' '}
              <code>serverless/</code> y pega la URL en <strong>Conexión</strong>. Mientras tanto
              puedes usar el <strong>borrador local</strong> con reglas de periodización.
            </Aviso>
          </div>
        )}

        {pestana === 'conexion' && (
          <div className="formulario" style={{ maxWidth: 680 }}>
            <Campo
              etiqueta="URL del servicio proxy de Gemini"
              valor={proxyUrl}
              onChange={setProxyUrl}
              placeholder="https://tu-proxy.funcion.workers.dev"
              ayuda="Ej.: Cloudflare Worker o función Vercel incluida en serverless/. La clave API vive SOLO en ese servicio."
            />
            <Campo
              etiqueta="Modelo"
              valor={modelo}
              onChange={setModelo}
              opciones={
                modelosRemotos
                  ? [...new Set([...modelosRemotos, modelo])]
                  : [...new Set([...MODELOS_SUGERIDOS, modelo])]
              }
              ayuda={
                modelosRemotos
                  ? 'Lista leída del proxy (disponible en tu cuenta).'
                  : 'Verifica los modelos disponibles con «Probar conexión» una vez desplegado el proxy.'
              }
            />
            <div className="btn-grupo">
              <Boton
                onClick={async () => {
                  actualizar(d => ({ ...d, ajustes: { ...d.ajustes, proxyUrl, modelo } }))
                  setEstado({ tipo: 'exito', texto: 'Configuración guardada en este navegador.' })
                }}
                variante="primary"
              >
                Guardar configuración
              </Boton>
              <Boton onClick={probarConexion} disabled={!conectado || procesando}>
                Probar conexión
              </Boton>
            </div>
            <Aviso tipo="info">
              <strong>Cómo publicar el proxy (gratis):</strong>
              <ol style={{ margin: '6px 0 0', paddingLeft: 20 }}>
                <li>Crea una cuenta gratuita en Cloudflare o Vercel.</li>
                <li>
                  Sube el archivo de <code>serverless/</code> y guarda tu clave de Gemini como
                  secreto (<code>GEMINI_API_KEY</code>).
                </li>
                <li>Copia la URL pública y pégala arriba.</li>
              </ol>
              No se activa ningún servicio de pago: los niveles gratuitos son suficientes para uso
              personal.
            </Aviso>
          </div>
        )}

        {pestana === 'chat' && (
          <div>
            <div className="chat" ref={chatRef} aria-live="polite">
              {historial.length === 0 && (
                <div className="mensaje ia">
                  <span className="mensaje-meta">ARQUERO PRO Coach</span>
                  Hola, Freddy. Trabajo con tu perfil, tu calendario, tus sesiones de fútbol y
                  gimnasio reales. Pregúntame sobre cargas, recuperación, progresión o el mesociclo
                  de cuatro semanas. Nunca invento pesos: solo uso los que tú registras.
                </div>
              )}
              {historial.map((m, i) => (
                <div key={`${m.ts}-${i}`} className={`mensaje ${m.rol === 'usuario' ? 'usuario' : 'ia'}`}>
                  <span className="mensaje-meta">
                    {m.rol === 'usuario' ? 'Tú' : 'Coach'}
                  </span>
                  {m.texto}
                </div>
              ))}
              {procesando && (
                <div className="pensando" role="status">
                  <i /> <i /> <i /> pensando…
                </div>
              )}
            </div>
            <form onSubmit={enviarChat} className="btn-grupo mt-18" style={{ alignItems: 'stretch' }}>
              <input
                value={pregunta}
                onChange={e => setPregunta(e.target.value)}
                placeholder="Ej.: ¿Cómo distribuyo la carga esta semana si el sábado hay partido?"
                aria-label="Pregunta al entrenador"
                style={{ flex: 1, minWidth: 220 }}
              />
              <Boton tipo="submit" variante="primary" disabled={procesando}>
                Enviar
              </Boton>
              {historial.length > 0 && (
                <Boton
                  variante="fantasma"
                  onClick={() => {
                    if (confirmar('¿Borrar la conversación con el entrenador?')) setHistorial([])
                  }}
                >
                  Borrar
                </Boton>
              )}
            </form>
          </div>
        )}

        {pestana === 'propuesta' && (
          <div className="formulario" style={{ maxWidth: 780 }}>
            <div className="formulario formulario-2" style={{ marginBottom: 0 }}>
              <Campo
                etiqueta="Tipo de propuesta"
                valor={tipoPropuesta}
                onChange={setTipoPropuesta}
                opciones={[
                  { valor: 'rutina_gimnasio', texto: 'Rutina de gimnasio' },
                  { valor: 'mesociclo', texto: 'Mesociclo de 4 semanas' },
                ]}
              />
              <Campo
                etiqueta="Sesiones de gimnasio por semana"
                valor={sesionesSemana}
                onChange={setSesionesSemana}
                opciones={['1', '2', '3', '4']}
              />
            </div>
            <Campo
              etiqueta="Objetivo principal"
              filas={2}
              valor={objetivo}
              onChange={setObjetivo}
              placeholder={`Ej.: ${datos.perfil?.objetivos || 'mejorar potencia de salto y estabilidad'}`}
            />
            <div className="btn-grupo">
              <Boton onClick={generar} disabled={procesando || !conectado} variante="primary">
                {procesando ? 'Generando…' : '✦ Generar con Gemini'}
              </Boton>
              <Boton onClick={generarLocal} disabled={procesando}>
                Generar borrador local (sin IA)
              </Boton>
            </div>

            {avisosPropuesta.length > 0 && (
              <div className="lista">
                {avisosPropuesta.map((a, i) => (
                  <Aviso key={i} tipo="aviso">
                    {a}
                  </Aviso>
                ))}
              </div>
            )}

            {previa && (
              <div className="tarjeta mt-18" style={{ background: 'var(--panel-3)' }}>
                <div className="fila-superior">
                  <div>
                    <h3>{previa.nombre}</h3>
                    <p className="texto-3 sin-margen">
                      Fuente: {previa.fuente === 'ia' ? 'Gemini (IA)' : 'Reglas locales (sin IA)'} ·{' '}
                      {previa.sesiones?.length || 0} sesión(es)
                      {previa.inicio ? ` · inicio ${previa.inicio}` : ''}
                    </p>
                  </div>
                  <Insignia tono="naranja">Pendiente</Insignia>
                </div>
                {previa.justificacion && (
                  <p className="texto-2 tam-85">
                    <strong>Justificación:</strong> {previa.justificacion}
                  </p>
                )}
                {previa.distribucionCargas && (
                  <p className="texto-2 tam-85">
                    <strong>Distribución de cargas:</strong> {previa.distribucionCargas}
                  </p>
                )}
                {previa.descarga && (
                  <p className="texto-2 tam-85">
                    <strong>Descarga:</strong> {previa.descarga}
                  </p>
                )}
                <div className="lista mt-18" style={{ maxHeight: 300, overflowY: 'auto' }}>
                  {(previa.sesiones || []).slice(0, 8).map((s, i) => (
                    <div key={i} className="fila" style={{ display: 'block' }}>
                      <div className="fila-titulo">
                        {s.fecha} · {s.nombre || s.foco || 'Sesión'}{' '}
                        {s.duracion ? `· ${s.duracion} min` : ''} {s.rpe ? `· RPE ${s.rpe}` : ''}
                      </div>
                      {(s.ejercicios || []).map((ej, j) => (
                        <div key={j} className="ejercicio-linea">
                          <span>{ej.nombre}</span>
                          <span className="dosis">
                            {ej.series ? `${ej.series} × ` : ''}
                            {ej.repeticiones
                              ? `${ej.repeticiones} reps`
                              : ej.segundos
                                ? `${ej.segundos} seg`
                                : ''}
                            {ej.pesoKg != null && ej.pesoKg > 0
                              ? ` · ${ej.pesoKg} kg`
                              : ' · peso a definir'}
                          </span>
                        </div>
                      ))}
                    </div>
                  ))}
                  {(previa.sesiones || []).length > 8 && (
                    <p className="texto-3">
                      … y {(previa.sesiones.length - 8)} sesión(es) más (se guardan completas).
                    </p>
                  )}
                </div>
                <div className="btn-grupo mt-18">
                  <Boton variante="primary" onClick={guardarComoPropuesta}>
                    Guardar como propuesta pendiente
                  </Boton>
                  <Boton variante="fantasma" onClick={() => setPrevia(null)}>
                    Descartar
                  </Boton>
                </div>
              </div>
            )}
          </div>
        )}
      </Panel>

      <Panel titulo="Reglas que respeta el entrenador" className="mt-18">
        <div className="grid grid-2">
          <ul className="texto-2" style={{ paddingLeft: 20, margin: 0 }}>
            <li>No inventa pesos ni capacidades físicas.</li>
            <li>No prescribe pruebas máximas sin evaluación.</li>
            <li>No recomienda entrenar sobre lesiones activas.</li>
            <li>Considera la carga total de fútbol y gimnasio.</li>
            <li>Distingue propuesta de sesión realizada.</li>
          </ul>
          <ul className="texto-2" style={{ paddingLeft: 20, margin: 0 }}>
            <li>Diferencia fuerza, potencia, velocidad y recuperación.</li>
            <li>Distingue repeticiones de trabajos por segundos.</li>
            <li>Justifica la distribución de cargas.</li>
            <li>Aplica progresión y descarga verificables.</li>
            <li>Toda propuesta pasa por tu aprobación.</li>
          </ul>
        </div>
        <div className="btn-grupo mt-18">
          <Boton onClick={() => navegar('propuestas')}>
            Revisar propuestas {pendientes > 0 ? `(${pendientes} pendientes)` : ''}
          </Boton>
        </div>
      </Panel>
    </>
  )
}
