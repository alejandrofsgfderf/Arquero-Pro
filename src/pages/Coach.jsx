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
  listarModelosDirectos,
  listarModelosCompletos,
  consultarCuota,
  elegirModeloDisponible,
  MODELO_POR_DEFECTO,
  generarPropuesta,
  conversar,
  MODELOS_SUGERIDOS,
} from '../gemini.js'
import {
  hayClaveGuardada,
  claveActual,
  guardarClaveDirecta,
  desbloquearClave,
  borrarClave,
} from '../secrets.js'
import { validarPropuesta, repararPropuesta, guardarPropuesta, borradorLocal } from '../planning.js'
import { cargarTextos } from '../knowledge.js'

export default function Coach() {
  const datos = useDatos()
  const [pestana, setPestana] = useState('chat')
  const [proxyUrl, setProxyUrl] = useState(datos.ajustes?.proxyUrl || '')
  const [modelo, setModelo] = useState(datos.ajustes?.modelo || MODELOS_SUGERIDOS[0])
  const [modelosRemotos, setModelosRemotos] = useState(null)
  const [cuota, setCuota] = useState(null)
  const [estado, setEstado] = useState({ tipo: '', texto: '' })
  const [procesando, setProcesando] = useState(false)

  // Clave directa (cifrada en este navegador)
  const [claveGuardada, setClaveGuardada] = useState(() => hayClaveGuardada())
  const [claveLista, setClaveLista] = useState(() => Boolean(claveActual()))
  const [claveMaestra, setClaveMaestra] = useState('')
  const [clavePegada, setClavePegada] = useState('')
  const [recordarPestana, setRecordarPestana] = useState(true)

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

  // Canal activo: proxy si hay URL válida; si no, clave directa desbloqueada.
  const hayProxy = Boolean(proxyUrl && /^https?:\/\//i.test(proxyUrl))
  const conectado = hayProxy || claveLista

  // Si Google retiró el modelo guardado, se cambia solo al vigente y queda
  // guardado para las próximas consultas.
  async function actualizarModeloSiCambio() {
    const clave = claveActual()
    if (!clave) return
    try {
      const completos = await listarModelosCompletos(clave)
      const vigente = elegirModeloDisponible(completos, MODELO_POR_DEFECTO)
      if (!vigente) return
      const disponibles = completos.map(m => (m.name || '').replace(/^models\//, ''))
      setModelosRemotos(disponibles)
      if (!disponibles.includes(modelo)) {
        setModelo(vigente)
        actualizar(d => ({ ...d, ajustes: { ...d.ajustes, modelo: vigente } }))
        setEstado({
          tipo: 'aviso',
          texto: `Modelo actualizado automáticamente a ${vigente}.`,
        })
      }
    } catch {
      // Silencioso: la consulta con el modelo actual ya funcionó.
    }
  }

  function sincronizarClave() {
    setClaveGuardada(hayClaveGuardada())
    setClaveLista(Boolean(claveActual()))
  }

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
    if (hayProxy) {
      const modelos = await listarModelos(proxyUrl)
      if (modelos) {
        setModelosRemotos(modelos)
        setEstado({
          tipo: 'exito',
          texto: `Conectado por proxy. Modelos disponibles: ${modelos.slice(0, 6).join(', ')}${modelos.length > 6 ? '…' : ''}`,
        })
        return
      }
      setEstado({
        tipo: 'peligro',
        texto:
          'No se pudo leer la lista de modelos. Revisa la URL del servicio y que el proxy esté desplegado (ver serverless/README).',
      })
      return
    }
    const clave = claveActual()
    if (!clave) {
      setEstado({
        tipo: 'aviso',
        texto: 'Sin conexión: guarda tu clave de Gemini (arriba) o configura el proxy.',
      })
      return
    }
    try {
      const modelos = await listarModelosDirectos(clave)
      setModelosRemotos(modelos)
      const datosCuota = await consultarCuota(clave, modelo)
      setCuota(datosCuota)
      setEstado({
        tipo: 'exito',
        texto:
          `Conexión directa verificada con Google. Modelos disponibles: ${modelos.length}` +
          (datosCuota?.restantesDia != null
            ? `. Peticiones gratuitas restantes hoy: ${datosCuota.restantesDia}` +
              (datosCuota.porDia ? ` de ${datosCuota.porDia}` : '') +
              '.'
            : '.'),
      })
    } catch (error) {
      setEstado({ tipo: 'peligro', texto: error.message })
    }
  }

  async function guardarDirecta() {
    const clave = clavePegada.trim()
    if (!clave) {
      setEstado({ tipo: 'aviso', texto: 'Pega primero tu clave de Gemini.' })
      return
    }
    if (claveMaestra.length < 6) {
      setEstado({
        tipo: 'aviso',
        texto: 'La contraseña maestra debe tener al menos 6 caracteres.',
      })
      return
    }
    setProcesando(true)
    setEstado({ tipo: 'info', texto: 'Cifrando la clave y verificando con Google…' })
    try {
      await guardarClaveDirecta(clave, claveMaestra, recordarPestana)
      setClavePegada('')
      setClaveMaestra('')
      sincronizarClave()
      const modelos = await listarModelosDirectos(clave)
      setModelosRemotos(modelos)
      const vigente = elegirModeloDisponible(
        modelos.map(nombre => ({ name: `models/${nombre}` })),
        MODELO_POR_DEFECTO,
      )
      if (vigente && !modelos.includes(modelo)) {
        setModelo(vigente)
        actualizar(d => ({ ...d, ajustes: { ...d.ajustes, modelo: vigente } }))
      }
      setEstado({
        tipo: 'exito',
        texto:
          'Clave guardada cifrada en este navegador y verificada con Google. ' +
          `Modelos disponibles: ${modelos.length}. Ya puedes conversar con el entrenador.`,
      })
    } catch (error) {
      if (/rechazó la clave|clave inválida/i.test(error.message)) {
        borrarClave()
        sincronizarClave()
        setEstado({
          tipo: 'peligro',
          texto: `${error.message} La clave no se guardó.`,
        })
      } else if (hayClaveGuardada()) {
        setEstado({
          tipo: 'aviso',
          texto: `Clave guardada cifrada, pero no se pudo verificar ahora: ${error.message}`,
        })
      } else {
        setEstado({ tipo: 'peligro', texto: error.message })
      }
    } finally {
      setProcesando(false)
    }
  }

  async function desbloquearDirecta() {
    if (claveMaestra.length < 6) {
      setEstado({ tipo: 'aviso', texto: 'Escribe tu contraseña maestra.' })
      return
    }
    setProcesando(true)
    try {
      await desbloquearClave(claveMaestra, recordarPestana)
      setClaveMaestra('')
      sincronizarClave()
      setEstado({ tipo: 'exito', texto: 'Clave desbloqueada. Ya puedes conversar con el entrenador.' })
    } catch (error) {
      setEstado({ tipo: 'peligro', texto: error.message })
    } finally {
      setProcesando(false)
    }
  }

  function eliminarDirecta() {
    if (!confirmar('¿Eliminar la clave cifrada de este dispositivo?')) return
    borrarClave()
    sincronizarClave()
    setEstado({ tipo: 'info', texto: 'Clave eliminada de este navegador.' })
  }

  async function enviarChat(e) {
    e.preventDefault()
    const texto = pregunta.trim()
    if (!texto || procesando) return
    if (!conectado) {
      setEstado({
        tipo: 'aviso',
        texto: 'Configura primero la clave de Gemini o el proxy en «Conexión».',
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
        claveDirecta: claveActual(),
        modelo,
        datos,
        historial: nuevoHistorial.filter(m => m.rol !== 'sistema'),
        pregunta: texto,
        documentosActivos: cargarTextos().length,
      })
      await actualizarModeloSiCambio()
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
    setEstado({ tipo: 'info', texto: 'Analizando tu perfil, cargas y calendario…' })
    const inicioBloque = datos.plan?.inicio || hoy()

    // Aviso progresivo: si Gemini tarda (está saturado), el usuario ve que
    // sigue trabajando y no que se colgó.
    const avisoLento = setTimeout(() => {
      setEstado({
        tipo: 'info',
        texto: 'Gemini está tardando más de lo normal (puede estar saturado). Sigue intentando…',
      })
    }, 20000)
    try {
      // Hasta dos intentos: si la propuesta incumple la validación, se le
      // devuelve el problema concreto a la IA para que lo corrija.
      let propuesta = null
      let validacion = null
      let correccion = ''
      let arreglos = []
      for (let intento = 0; intento < 3; intento++) {
        propuesta = await generarPropuesta({
          proxyUrl,
          claveDirecta: claveActual(),
          modelo,
          datos,
          objetivo,
          sesionesSemana,
          tipo: tipoPropuesta,
          inicioSugerido: inicioBloque,
          correccion,
        })
        // Primero se repara lo pequeño (fechas, duplicados, dosis, semana
        // vacía) y después se valida. Solo si sigue mal se pide corrección.
        const reparada = repararPropuesta(propuesta)
        propuesta = reparada.propuesta
        arreglos = [...arreglos, ...reparada.arreglos]
        validacion = validarPropuesta(propuesta, datos)
        if (validacion.ok) break

        if (intento < 2) {
          setEstado({
            tipo: 'aviso',
            texto: `Ajustando la propuesta (${validacion.error}). Reintentando con la IA…`,
          })
          correccion = `${validacion.error} Corrige exactamente eso y devuelve el JSON completo.`
        }
      }

      if (!validacion?.ok) {
        // Último recurso: la propuesta no es válida, pero SÍ se muestra para
        // que el usuario decida: nunca se guarda sola ni se aprueba sola.
        setPrevia({ ...propuesta, fuente: 'ia', invalida: true })
        setAvisosPropuesta([
          ...(validacion?.avisos || []),
          `Revisión pendiente: ${validacion?.error} Puedes corregirla a mano antes de aprobarla.`,
          ...arreglos,
        ])
        setEstado({
          tipo: 'aviso',
          texto:
            'La propuesta quedó con un detalle por corregir (arriba). Revísala, ajústala y ' +
            'guárdala cuando esté bien: no se ha guardado nada todavía.',
        })
        return
      }

      setPrevia({ ...propuesta, fuente: 'ia' })
      setAvisosPropuesta([...(arreglos.length ? arreglos : []), ...validacion.avisos])
      setEstado({
        tipo: 'exito',
        texto:
          'Propuesta generada y verificada (fechas, semanas, reparto y dosis). ' +
          'Queda PENDIENTE hasta que la apruebes.',
      })
    } catch (error) {
      setEstado({
        tipo: /cuota|saturad|tardó/i.test(error.message) ? 'aviso' : 'peligro',
        texto: error.message,
      })
    } finally {
      clearTimeout(avisoLento)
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
      inicio: datos.plan?.inicio || hoy(),
      sesionesGimnasio: sesionesSemana,
      objetivo,
      tipo: tipoPropuesta,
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
              El entrenador IA necesita un canal de Gemini: guarda tu clave (se cifra en tu
              navegador; no se guarda en el código ni en el repositorio) en <strong>Conexión</strong>{' '}
              o configura un <strong>servicio proxy</strong> opcional. Mientras tanto puedes usar el{' '}
              <strong>borrador local</strong> con reglas de periodización.
            </Aviso>
          </div>
        )}

        {pestana === 'conexion' && (
          <div className="formulario" style={{ maxWidth: 680 }}>
            <h3 className="mb-18">Canal 1 — Clave directa (empieza por aquí)</h3>

            {!claveGuardada && (
              <>
                <Campo
                  etiqueta="Tu clave de Gemini (la pegas una sola vez)"
                  tipo="password"
                  valor={clavePegada}
                  onChange={setClavePegada}
                  placeholder="Pega aquí tu clave de Google AI Studio"
                  ayuda="Se cifra con AES-256 en este navegador y se usa directamente contra Google. Nunca se guarda en el repositorio ni en el código."
                />
                <Campo
                  etiqueta="Contraseña maestra (mínimo 6 caracteres)"
                  tipo="password"
                  valor={claveMaestra}
                  onChange={setClaveMaestra}
                  placeholder="Escribe una contraseña que recuerdes"
                  ayuda="Cifra tu clave. Si la olvidas, no pasa nada: vuelve a pegar la clave y crea otra contraseña."
                />
                <label className="texto-2" style={{ display: 'block', marginBottom: 12 }}>
                  <input
                    type="checkbox"
                    checked={recordarPestana}
                    onChange={e => setRecordarPestana(e.target.checked)}
                    style={{ width: 'auto', marginRight: 8 }}
                  />
                  Mantener desbloqueada mientras esta pestaña esté abierta
                </label>
                <div className="btn-grupo">
                  <Boton onClick={guardarDirecta} disabled={procesando} variante="primary">
                    {procesando ? 'Cifrando…' : 'Guardar clave cifrada y verificar'}
                  </Boton>
                </div>
              </>
            )}

            {claveGuardada && !claveLista && (
              <>
                <Aviso tipo="info">
                  Hay una clave cifrada en este navegador. Desbloquéala para usarla.
                </Aviso>
                <Campo
                  etiqueta="Contraseña maestra"
                  tipo="password"
                  valor={claveMaestra}
                  onChange={setClaveMaestra}
                  placeholder="Tu contraseña maestra"
                />
                <div className="btn-grupo">
                  <Boton onClick={desbloquearDirecta} disabled={procesando} variante="primary">
                    Desbloquear
                  </Boton>
                  <Boton onClick={eliminarDirecta} variante="fantasma">
                    Eliminar clave
                  </Boton>
                </div>
              </>
            )}

            {claveGuardada && claveLista && (
              <Aviso tipo="exito">
                Clave cifrada activa en este navegador (no está en el código ni en el repositorio).
                La conversación viaja directamente de tu navegador a Google con el encabezado{' '}
                <code>x-goog-api-key</code>.
              </Aviso>
            )}

            {claveGuardada && claveLista && (
              <>
                <Campo
                  etiqueta="Modelo de Gemini"
                  valor={modelo}
                  onChange={valor => {
                    setModelo(valor)
                    actualizar(d => ({ ...d, ajustes: { ...d.ajustes, modelo: valor } }))
                  }}
                  opciones={[...new Set([...MODELOS_SUGERIDOS, ...(modelosRemotos || []), modelo])]}
                  ayuda={
                    modelosRemotos
                      ? 'Lista leída de tu cuenta de Google. Si un modelo deja de existir, la app cambia sola al vigente.'
                      : 'Pulsa «Probar conexión» para leer la lista real de tu cuenta.'
                  }
                />
                {cuota && (
                  <div className="aviso info" style={{ marginBottom: 12 }}>
                    <span aria-hidden="true">ℹ</span>
                    <div>
                      Cuota gratuita de <strong>{cuota.modelo}</strong>:{' '}
                      {cuota.porDia != null ? `${cuota.porDia} peticiones/día` : 'sin dato diario'}
                      {cuota.porMinuto != null ? ` · ${cuota.porMinuto}/minuto` : ''}
                      {cuota.restantesDia != null ? ` · hoy quedan ${cuota.restantesDia}` : ''}.
                      {' '}Si se agota, usa el borrador local o cambia de modelo.
                    </div>
                  </div>
                )}
                <div className="btn-grupo" style={{ marginBottom: 24 }}>
                  <Boton onClick={probarConexion} disabled={procesando}>
                    Probar conexión con Google
                  </Boton>
                  <Boton onClick={eliminarDirecta} variante="fantasma">
                    Eliminar clave de este dispositivo
                  </Boton>
                </div>
              </>
            )}

            <hr style={{ border: 0, borderTop: '1px solid var(--panel-3)', margin: '0 0 18px' }} />
            <h3 className="mb-18">Canal 2 — Proxy (opcional, más seguro)</h3>
            <Campo
              etiqueta="URL del servicio proxy de Gemini"
              valor={proxyUrl}
              onChange={setProxyUrl}
              placeholder="https://tu-proxy.funcion.workers.dev"
              ayuda="Ej.: Cloudflare Worker o función Vercel incluida en serverless/. Si hay URL válida, se usa el proxy primero; si falla, se usa la clave directa."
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
                  ? 'Lista leída de tu canal activo.'
                  : 'Verifica los modelos con «Probar conexión» una vez guardes un canal.'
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
              <strong>Cómo publicar el proxy (gratis, opcional):</strong>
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
                ayuda={
                  tipoPropuesta === 'mesociclo'
                    ? 'Se reparten en las 4 semanas del mesociclo.'
                    : 'Solo orientativo en una rutina: se ajusta a 3–8 sesiones.'
                }
              />
            </div>
            <Campo
              etiqueta="Objetivo principal"
              filas={2}
              valor={objetivo}
              onChange={setObjetivo}
              placeholder={`Ej.: ${datos.perfil?.objetivos || 'mejorar potencia de salto y estabilidad'}`}
              ayuda="Una o dos frases bastan. Los detalles diarios (días de pierna, core…) se registran en el calendario y el entrenador los tiene en cuenta."
            />
            {objetivo.length > 220 && (
              <div className="aviso aviso" style={{ marginBottom: 12 }}>
                <span aria-hidden="true">⚠</span>
                <div>
                  El objetivo es muy largo ({objetivo.length} caracteres). Gemini puede quedarse sin
                  espacio para terminar la propuesta: resúmelo en una o dos frases.
                </div>
              </div>
            )}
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
                {Array.isArray(previa.fuentes) && previa.fuentes.length > 0 && (
                  <div className="aviso info" style={{ marginTop: 10 }}>
                    <span aria-hidden="true">ℹ</span>
                    <div>
                      <strong>Fuentes (libros de Horacio E. Anselmi, libro y página):</strong>
                      <ul style={{ paddingLeft: 18, margin: '6px 0 0' }}>
                        {previa.fuentes.map((f, i) => (
                          <li key={i} className="tam-85">
                            {typeof f === 'string' ? f : f.texto || `(${f.libroTitulo || f.libro}, pág. ${f.pagina})`}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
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
