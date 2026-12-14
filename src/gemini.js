// ============================================================
// ARQUERO PRO — Cliente del entrenador IA (Gemini).
//
// Soporta DOS canales (ver README, "Arquitectura de IA"):
//   1. PROXY (proxyUrl): el frontend llama a una función serverless
//      que guarda la clave en sus secretos. La clave NUNCA llega
//      al navegador. Ver serverless/ en la raíz del proyecto.
//   2. DIRECTO (claveDirecta): el navegador llama a Google con la
//      clave cifrada en localStorage (src/secrets.js) mediante el
//      encabezado x-goog-api-key. La clave viaja solo entre tu
//      navegador y Google; jamás pasa por el repositorio ni por
//      GitHub Pages (que solo sirve archivos estáticos).
//
// Si no hay ningún canal, no se inventa ninguna respuesta.
// ============================================================

import { contextoDocumental, claveCita, paginasRecuperadas } from './knowledge.js'
import { hoy } from './store.js'
import {
  acwr,
  alertasRecuperacion,
  cargasPorSemana,
  resumenSesiones,
  rpePromedio,
} from './stats.js'

// Modelo por defecto: el más capaz y económico de la familia vigente.
// Google retira modelos con el tiempo; si eso ocurre, la app se recupera
// sola (ver `esModeloRetirado` y el respaldo en `consultarGemini`).
export const MODELO_POR_DEFECTO = 'gemini-3.8-flash'

export const MODELOS_SUGERIDOS = [
  MODELO_POR_DEFECTO,
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
]

const URL_DIRECTA = 'https://generativelanguage.googleapis.com/v1beta'

// Las propuestas son JSON extensos (hasta 28 sesiones con ejercicios): con el
// límite antiguo de 1024 la respuesta se cortaba y el JSON llegaba incompleto.
// Salida: suficiente para un mesociclo completo pero sin agotar el presupuesto
// del modelo (entrada + salida deben caber en la ventana de contexto).
const MAX_TOKENS_RESPUESTA = 6144
const MAX_TOKENS_RESPUESTA_CORTA = 4096
const MAX_CARACTERES_DOCUMENTOS = 9000

/** ¿El error de Google dice que el modelo ya no existe / no está disponible? */
const esModeloRetirado = (mensaje) =>
  /no longer available|not found|is not supported|does not exist|unsupported model/i.test(
    String(mensaje || ''),
  )

/**
 * Elige un modelo disponible de la lista real de Google, prefiriendo los
 * flash recientes. Devuelve null si no hay ninguno válido.
 */
export function elegirModeloDisponible(disponibles, preferido) {
  const APTO = /generateContent/
  const lista = (disponibles || []).filter(m => {
    const nombre = String(m?.nombre ?? m?.name ?? '').replace(/^models\//, '')
    if (!nombre.includes('gemini')) return false
    if (/embedding|vision|aqa|image\b|imagen|tts|live|nano-banana/i.test(nombre)) return false
    // Si Google informa los métodos soportados, exige generateContent.
    const metodos = m?.metodos ?? m?.supportedGenerationMethods
    if (Array.isArray(metodos) && !metodos.some(x => APTO.test(x))) return false
    return true
  })
  const nombres = lista.map(m => String(m?.nombre ?? m?.name ?? '').replace(/^models\//, ''))
  if (!nombres.length) return null
  if (preferido && nombres.includes(preferido)) return preferido
  const flash = nombres.filter(n => /flash/.test(n) && !/lite|thinking|exp/i.test(n))
  const orden = flash.length ? flash : nombres
  // Ej. "gemini-3.8-flash" antes que "gemini-3.6-flash"; empate → el más corto.
  return orden
    .slice()
    .sort((a, b) => {
      const num = s => parseFloat((s.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1] || 0)
      const corto = s => (s.match(/-/g) || []).length
      return num(b) - num(a) || corto(a) - corto(b)
    })[0]
}

const urlProxyValida = (u) => Boolean(u && /^https?:\/\//i.test(u))

const fechaValida = f => /^\d{4}-\d{2}-\d{2}$/.test(f || '')

/** Error de saturación del servicio (503 / "high demand"): se reintenta solo. */
function errorDeSaturacion() {
  const error = new Error(
    'Gemini está saturado ahora mismo (mucha demanda). Se reintentó varias veces sin éxito: ' +
      'prueba en unos minutos o usa el borrador local (sin IA).',
  )
  error.codigo = 'SATURADO'
  return error
}

/** Error de tiempo agotado: se reintenta una vez con más margen. */
function errorDeTiempo() {
  const error = new Error(
    'Gemini tardó demasiado en responder (a veces ocurre cuando está saturado). ' +
      'Se intentó dos veces: prueba de nuevo en un momento o usa el borrador local (sin IA).',
  )
  error.codigo = 'TIEMPO'
  return error
}

/** Espera con pausa antes de reintentar. */
const esperar = ms => new Promise(resolve => setTimeout(resolve, ms))

/** Traduce los mensajes técnicos más frecuentes de Google al español claro. */
export function traducirError(detalle) {
  const texto = String(detalle || '')
  if (/high demand|overloaded|unavailable|try again later/i.test(texto)) {
    return 'El servicio está saturado por mucha demanda (suele ser pasajero).'
  }
  if (/quota|rate limit|exceeded/i.test(texto)) {
    return 'Se agotó la cuota gratuita de Gemini.'
  }
  if (/api key not valid|api_key_invalid|invalid api key/i.test(texto)) {
    return 'La clave de Gemini no es válida.'
  }
  if (/not found|no longer available|is not supported|does not exist/i.test(texto)) {
    return 'Ese modelo ya no está disponible.'
  }
  if (/timeout|deadline/i.test(texto)) {
    return 'Google tardó demasiado en responder.'
  }
  return texto.length > 160 ? `${texto.slice(0, 160)}…` : texto
}

/** Error de cuota agotada, redactado para el usuario (no es un fallo de la clave). */
function errorDeCuota(detalle) {
  const espera = (String(detalle || '').match(/retry in ([^.,)]+)/i) || [])[1]
  const error = new Error(
    'Se agotó la cuota gratuita de Gemini' +
      (espera ? ` (se libera en ${espera.trim()})` : '') +
      '. Mientras tanto puedes usar el botón «Generar borrador local (sin IA)», elegir otro modelo en «Conexión» ' +
      'o usar una clave con facturación. No se ha inventado ninguna propuesta.',
  )
  error.codigo = 'CUOTA'
  return error
}

/** Suma días a una fecha ISO sin desfases de zona horaria. */
function sumarDias(fechaISO, dias) {
  const d = new Date(`${fechaISO}T12:00:00`)
  d.setDate(d.getDate() + dias)
  const mes = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mes}-${dia}`
}

/**
 * Reparte N sesiones semanales en días separados (0 = lunes).
 * 3 → lunes/miércoles/viernes · 4 → lunes/martes/jueves/viernes.
 */
export function repartirDias(n) {
  const planes = {
    1: [0],
    2: [0, 3],
    3: [0, 2, 4],
    4: [0, 1, 3, 5],
    5: [0, 1, 2, 4, 5],
    6: [0, 1, 2, 3, 4, 5],
  }
  return planes[n] || planes[3]
}

// ------------------------------------------------------------
// Canal 1: modo directo (clave cifrada en el navegador)
// ------------------------------------------------------------

const encabezadosDirectos = (clave) => ({
  'Content-Type': 'application/json',
  'x-goog-api-key': clave,
})

/** Trae la metadata completa de modelos (valida la clave contra Google). */
export async function listarModelosCompletos(clave) {
  if (!clave) throw new Error('No hay ninguna clave desbloqueada en este navegador.')
  const r = await fetch(`${URL_DIRECTA}/models?pageSize=200`, {
    method: 'GET',
    headers: encabezadosDirectos(clave),
  })
  if (!r.ok) {
    const cuerpoTexto = await r.text().catch(() => '')
    if (r.status === 429 || /quota|rate limit|exceeded/i.test(cuerpoTexto)) {
      throw errorDeCuota(cuerpoTexto)
    }
    throw new Error(
      `Gemini rechazó la clave (${r.status}). Revisa que la clave sea válida y esté activa en AI Studio.`,
    )
  }
  const d = await r.json()
  const modelos = (d.models || []).filter(m => m?.name)
  if (!modelos.length) {
    throw new Error('La clave funciona pero no devuelve modelos de generación.')
  }
  return modelos
}

/** Lista de nombres de modelos (lista plana que consume la interfaz). */
export async function listarModelosDirectos(clave) {
  const modelos = await listarModelosCompletos(clave)
  return modelos
    .map(m => (m.name || '').replace(/^models\//, ''))
    .filter(n => n.includes('gemini') && !n.includes('embedding'))
}

async function pedirAlModeloDirecto({
  clave,
  modelo,
  system,
  messages,
  timeoutMs,
  json = false,
  maxTokens = MAX_TOKENS_RESPUESTA,
}) {
  const control = new AbortController()
  const temporizador = setTimeout(() => control.abort(), timeoutMs)
  try {
    const respuesta = await fetch(
      `${URL_DIRECTA}/models/${modelo}:generateContent`,
      {
        method: 'POST',
        headers: encabezadosDirectos(clave),
        body: JSON.stringify({
          contents: (messages || []).map(m => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: String(m.content ?? m.texto ?? '') }],
          })),
          ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
          generationConfig: {
            temperature: json ? 0.5 : 0.8,
            maxOutputTokens: maxTokens,
            ...(json ? { responseMimeType: 'application/json' } : {}),
          },
        }),
        signal: control.signal,
      },
    )
    const texto = await respuesta.text()
    let datos = null
    try {
      datos = JSON.parse(texto)
    } catch {
      datos = null
    }
    if (!respuesta.ok) {
      const detalle = datos?.error?.message || texto.slice(0, 200) || `HTTP ${respuesta.status}`
      if (respuesta.status === 400 || respuesta.status === 403) {
        throw new Error(
          `Gemini rechazó la solicitud (${respuesta.status}). Suele ser una clave inválida o un modelo no disponible. ${detalle}`,
        )
      }
      // Cuota agotada: se distingue para poder reintentar con otro modelo.
      if (respuesta.status === 429 || /quota|rate limit|exceeded/i.test(detalle)) {
        throw errorDeCuota(detalle)
      }
      // Saturación del servicio (503, "high demand", "overloaded"): se reintenta.
      if (
        respuesta.status === 503 ||
        /high demand|overloaded|unavailable|try again later/i.test(detalle)
      ) {
        const error = new Error(detalle)
        error.codigo = 'SATURADO'
        throw error
      }
      {
        const error = new Error(
          `Gemini no pudo atender la solicitud (${respuesta.status}). ${traducirError(detalle)}`,
        )
        if (respuesta.status === 404 || esModeloRetirado(detalle)) {
          error.codigo = 'MODELO_RETIRADO'
        }
        throw error
      }
    }
    const candidato = datos?.candidates?.[0]
    const partes = candidato?.content?.parts || []
    const reply = partes.map(p => p.text || '').join('').trim()
    const motivoFin = candidato?.finishReason
    if (!reply) {
      throw new Error('Gemini respondió vacío (posible filtro de seguridad o límite de uso).')
    }
    // Respuesta cortada por el límite de tokens: se marca para reintentar.
    if (motivoFin === 'MAX_TOKENS') {
      const error = new Error('La respuesta de Gemini se cortó por longitud.')
      error.codigo = 'TRUNCADA'
      throw error
    }
    return reply
  } catch (error) {
    if (error.name === 'AbortError') {
      throw errorDeTiempo()
    }
    if (error instanceof TypeError) {
      throw new Error(
        'No se pudo contactar con Google desde el navegador (red o bloqueo). Prueba el modo proxy en Conexión.',
      )
    }
    throw error
  } finally {
    clearTimeout(temporizador)
  }
}

// ------------------------------------------------------------
// Canal 2: proxy serverless
// ------------------------------------------------------------

async function pedirAlProxy({ proxyUrl, modelo, system, messages, timeoutMs }) {
  const control = new AbortController()
  const temporizador = setTimeout(() => control.abort(), timeoutMs)
  try {
    const respuesta = await fetch(proxyUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: modelo, system, messages }),
      signal: control.signal,
    })
    const texto = await respuesta.text()
    let datos = null
    try {
      datos = JSON.parse(texto)
    } catch {
      datos = null
    }
    if (!respuesta.ok) {
      const detalle = datos?.error || texto.slice(0, 200) || `HTTP ${respuesta.status}`
      throw new Error(`El servicio de IA respondió con error: ${detalle}`)
    }
    const reply =
      datos?.reply ??
      datos?.text ??
      datos?.candidates?.[0]?.content?.parts?.[0]?.text
    if (typeof reply !== 'string' || !reply.trim()) {
      throw new Error('Respuesta vacía o con formato inesperado del servicio de IA.')
    }
    return reply
  } catch (error) {
    if (error.name === 'AbortError') {
      throw errorDeTiempo()
    }
    if (error instanceof TypeError) {
      throw new Error(
        'No se pudo contactar el servicio de IA. Revisa la URL y tu conexión.',
      )
    }
    throw error
  } finally {
    clearTimeout(temporizador)
  }
}

/**
 * Resuelve los errores recuperables del canal directo: cuota agotada en un
 * modelo (se prueba otro) y modelo retirado por Google (se busca uno vigente).
 */
async function manejarErrorDirecto(error, { claveDirecta, modelo, system, messages, json, maxTokens, timeoutMs }) {
  // Cuota agotada en este modelo: se prueba otro modelo (cada uno tiene
  // su propio límite diario en el plan gratuito).
  if (error.codigo === 'CUOTA' && !error.alListar) {
    const completos = await listarModelosCompletos(claveDirecta)
    const alternos = completos
      .map(m => (m.name || '').replace(/^models\//, ''))
      .filter(n => n.includes('gemini') && n !== modelo && !/embedding|image|tts|live/i.test(n))
      .slice(0, 3)
    for (const alterno of alternos) {
      try {
        return await pedirAlModeloDirecto({
          clave: claveDirecta,
          modelo: alterno,
          system,
          messages,
          timeoutMs,
          json,
          maxTokens,
        })
      } catch (segundo) {
        if (segundo.codigo !== 'CUOTA') throw segundo
      }
    }
    throw error
  }
  // Google retiró el modelo configurado: se busca uno vigente y se reintenta.
  if (error.codigo !== 'MODELO_RETIRADO' && !esModeloRetirado(error.message)) throw error
  const disponibles = await listarModelosCompletos(claveDirecta)
  const alterno = elegirModeloDisponible(disponibles, MODELO_POR_DEFECTO)
  if (!alterno || alterno === modelo) throw error
  if (typeof console !== 'undefined') {
    console.warn(`[ARQUERO PRO] «${modelo}» ya no está disponible. Se usó «${alterno}».`)
  }
  return pedirAlModeloDirecto({
    clave: claveDirecta,
    modelo: alterno,
    system,
    messages,
    timeoutMs,
    json,
    maxTokens,
  })
}

/**
 * Pregunta al modelo por el canal disponible (si hay proxy y clave, usa
 * el proxy y, si falla, intenta con la clave directa).
 * Sin ningún canal → error honesto; nunca se simula una respuesta de IA.
 */
export async function consultarGemini({
  proxyUrl,
  claveDirecta,
  modelo,
  system,
  messages,
  timeoutMs = 120000,
  json = false,
  maxTokens = MAX_TOKENS_RESPUESTA,
  pausaMs = 1500,
} = {}) {
  if (urlProxyValida(proxyUrl)) {
    try {
      return await pedirAlProxy({ proxyUrl, modelo, system, messages, timeoutMs })
    } catch (error) {
      if (!claveDirecta) throw error
      // respaldo con la clave directa
    }
  }
  if (claveDirecta) {
    // Reintentos: la saturación (503/high demand) se intenta hasta 3 veces con
    // pausas crecientes; el tiempo agotado, una vez más con el doble de margen.
    let intentosSaturacion = 0
    let intentosTiempo = 0
    let tiempoActual = timeoutMs
    // eslint-disable-next-line no-constant-condition
    while (true) {
      try {
        return await pedirAlModeloDirecto({
          clave: claveDirecta,
          modelo,
          system,
          messages,
          timeoutMs: tiempoActual,
          json,
          maxTokens,
        })
      } catch (error) {
        if (error.codigo === 'SATURADO' && intentosSaturacion < 2) {
          intentosSaturacion += 1
          await esperar(pausaMs * intentosSaturacion)
          continue
        }
        if (error.codigo === 'TIEMPO' && intentosTiempo < 1 && tiempoActual < 240000) {
          intentosTiempo += 1
          tiempoActual = Math.min(240000, Math.round(tiempoActual * 1.8))
          continue
        }
        if (error.codigo === 'SATURADO') throw errorDeSaturacion()
        if (error.codigo === 'TIEMPO') throw errorDeTiempo()
        return manejarErrorDirecto(error, { claveDirecta, modelo, system, messages, json, maxTokens, timeoutMs: tiempoActual })
      }
    }
  }
  if (urlProxyValida(proxyUrl)) {
    throw new Error('Sin conexión a IA: no hay clave directa disponible como respaldo.')
  }
  throw new Error(
    'Sin conexión a IA: guarda tu clave de Gemini en «Conexión» o configura la URL del proxy.',
  )
}

/**
 * Lee la cuota gratuita real de la clave: peticiones por minuto y por día.
 * Devuelve null si Google no informa esos datos (no se inventa nada).
 */
export async function consultarCuota(clave, modelo = MODELO_POR_DEFECTO) {
  if (!clave) return null
  try {
    const r = await fetch(`${URL_DIRECTA}/models/${modelo}?fields=name`, {
      method: 'POST',
      headers: encabezadosDirectos(clave),
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: 'hola' }] }],
        generationConfig: { maxOutputTokens: 1 },
      }),
    })
    const rpm = r.headers.get('x-ratelimit-limit-requests-per-minute')
    const rpd = r.headers.get('x-ratelimit-limit-requests-per-day')
    const quedaMin = r.headers.get('x-ratelimit-remaining-requests-per-minute')
    const quedaDia = r.headers.get('x-ratelimit-remaining-requests-per-day')
    if (!rpm && !rpd) return null
    return {
      porMinuto: rpm ? Number(rpm) : null,
      porDia: rpd ? Number(rpd) : null,
      restantesMinuto: quedaMin != null ? Number(quedaMin) : null,
      restantesDia: quedaDia != null ? Number(quedaDia) : null,
      modelo,
    }
  } catch {
    return null
  }
}

/** Consulta opcional de modelos disponibles en el proxy. */
export async function listarModelos(proxyUrl) {
  if (!proxyUrl) return null
  try {
    const r = await fetch(proxyUrl, { method: 'GET' })
    if (!r.ok) return null
    const d = await r.json()
    return Array.isArray(d.models) && d.models.length ? d.models : null
  } catch {
    return null
  }
}

// ------------------------------------------------------------
// Contexto deportivo real (perfil, cargas, calendario)
// ------------------------------------------------------------
export function construirContexto(datos) {
  const p = datos.perfil || {}
  const partes = []

  partes.push('PERFIL DEL DEPORTISTA')
  partes.push(
    [
      p.nombre && `Nombre: ${p.nombre}`,
      p.posicion && `Posición: ${p.posicion}`,
      p.edad && `Edad: ${p.edad} años`,
      p.estatura && `Estatura: ${p.estatura} cm`,
      p.peso && `Peso: ${p.peso} kg`,
      p.experienciaFutbol && `Experiencia en fútbol: ${p.experienciaFutbol}`,
      p.experienciaGimnasio && `Experiencia en gimnasio: ${p.experienciaGimnasio}`,
      p.objetivos && `Objetivos: ${p.objetivos}`,
      p.lesiones && `Lesiones/molestias: ${p.lesiones}`,
      p.equipamiento && `Equipamiento disponible: ${p.equipamiento}`,
      p.disponibilidad && `Disponibilidad semanal: ${p.disponibilidad}`,
    ]
      .filter(Boolean)
      .join('\n') || '(perfil sin completar)',
  )

  const futbolRecientes = [...datos.futbol]
    .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))
    .slice(0, 8)
  partes.push('\nENTRENAMIENTOS DE FÚTBOL REGISTRADOS (recientes)')
  partes.push(
    futbolRecientes.length
      ? futbolRecientes
          .map(
            s =>
              `• ${s.fecha} · ${s.tipo || 'sesión'} · ${s.duracion || '?'} min · intensidad ${s.intensidad || '?'} · RPE ${s.rpe ?? '—'}${s.observaciones ? ` · ${s.observaciones}` : ''}`,
          )
          .join('\n')
      : '(sin registros de fútbol)',
  )

  partes.push('\nSESIONES DE GIMNASIO REGISTRADAS (recientes)')
  const gimRecientes = [...datos.gimnasio]
    .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))
    .slice(0, 6)
  partes.push(
    gimRecientes.length
      ? gimRecientes
          .map(s => {
            const ejercicios = (s.ejercicios || [])
              .map(e => {
                const dosis = (e.series || [])
                  .map(se =>
                    se.repeticiones
                      ? `${se.peso || '—'}kg×${se.repeticiones}`
                      : `${se.segundos}s`,
                  )
                  .join(', ')
                return `${e.nombre} [${dosis}]`
              })
              .join('; ')
            return `• ${s.fecha} · ${s.nombre} · ${ejercicios}`
          })
          .join('\n')
      : '(sin registros de gimnasio)',
  )

  const proximos = datos.calendario
    .filter(e => e.estado === 'Programada' && e.fecha >= hoy())
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .slice(0, 8)
  partes.push('\nCALENDARIO PRÓXIMO (programado)')
  partes.push(
    proximos.length
      ? proximos
          .map(e => `• ${e.fecha} · ${e.tipo} · ${e.titulo} · ${e.duracion || '?'} min`)
          .join('\n')
      : '(sin actividades programadas)',
  )

  partes.push('\nPLAN MENSUAL ACTUAL')
  if (datos.plan?.inicio) {
    partes.push(
      `Inicio: ${datos.plan.inicio} · Etapa: ${datos.plan.etapa || '—'} · Objetivo: ${datos.plan.objetivoGeneral || '—'}`,
    )
    for (const s of datos.plan.semanas || []) {
      partes.push(
        `  Semana ${s.n}: ${s.objetivo || '—'}${s.enfoque ? ` (${s.enfoque})` : ''}`,
      )
    }
  } else {
    partes.push('(sin mesociclo definido)')
  }

  // ------------------------------------------------------------
  // Análisis deportivo real (carga, recuperación, disponibilidad)
  // ------------------------------------------------------------
  partes.push('\nANÁLISIS DE CARGA Y RECUPERACIÓN')
  try {
    const semanas = cargasPorSemana(datos, 4)
    if (semanas.length) {
      partes.push(
        ...semanas.map(
          w =>
            `• Semana del ${w.lunes}: ${w.carga} puntos de carga` +
            ` (fútbol ${w.futbol} · gimnasio ${w.gimnasio} · otras ${w.otros}) · ${w.sesiones} sesión(es)`,
        ),
      )
    }
    const carga = acwr(datos)
    partes.push(
      carga
        ? `ACWR estimado: ${carga.ratio} (aguda ${carga.aguda} / crónica ${carga.cronica}). Un ratio alto indica riesgo de fatiga acumulada.`
        : 'ACWR no calculable: faltan al menos 4 semanas con registros.',
    )
    const rpe = rpePromedio(datos)
    if (rpe != null) partes.push(`RPE promedio registrado: ${rpe}.`)
    const alertas = alertasRecuperacion(datos)
    if (alertas.length) {
      partes.push('Alertas de recuperación:')
      partes.push(...alertas.map(a => `• ${a.texto || a}`))
    }
    const ficha = resumenSesiones(datos)
    partes.push(
      `Historial: ${ficha.sesionesFutbol} sesión(es) de fútbol y ${ficha.sesionesGimnasio} de gimnasio registradas.`,
    )
  } catch {
    partes.push('(no se pudo calcular el análisis de carga)')
  }

  // Disponibilidad y antecedentes declarados por el deportista.
  partes.push('\nDISPONIBILIDAD Y ANTECEDENTES DECLARADOS')
  partes.push(
    [
      p.disponibilidad && `Disponibilidad semanal: ${p.disponibilidad}`,
      p.equipamiento && `Equipamiento: ${p.equipamiento}`,
      p.antecedentes && `Antecedentes: ${p.antecedentes}`,
      p.toleranciaHombro && `Tolerancia actual de hombro: ${p.toleranciaHombro}`,
      p.restriccionesMedicas && `Restricciones médicas conocidas: ${p.restriccionesMedicas}`,
      p.lesiones && `Lesiones/molestias declaradas: ${p.lesiones}`,
    ]
      .filter(Boolean)
      .join('\n') || '(nada declarado: no asumas tolerancias ni limitaciones)',
  )

  const pendientes = (datos.propuestas || []).filter(p => p.estado === 'pendiente')
  partes.push('\nPROPUESTAS PENDIENTES DE APROBACIÓN')
  partes.push(
    pendientes.length
      ? pendientes.map(p => `• ${p.nombre} (${p.tipo}, ${p.creada.slice(0, 10)})`).join('\n')
      : '(ninguna)',
  )

  return partes.join('\n')
}

/** Prompt base del entrenador ARQUERO PRO Coach. */
export function promptSistema(datos, documentosActivos = 0) {
  return [
    'Eres ARQUERO PRO Coach, especialista en preparación física de GUARDAMETAS de fútbol (arqueros).',
    'NO eres entrenador de tiro con arco ni de deportes de puntería.',
    '',
    'REGLAS OBLIGATORIAS:',
    '1. Considera siempre la carga total de fútbol y gimnasio registrada.',
    '2. No inventes pesos, cargas máximas, capacidades ni evaluaciones: deja los pesos en null o indica que el usuario debe definirlos.',
    '3. No prescribas pruebas máximas (1RM) sin evaluación previa y supervisión.',
    '4. No recomiendes entrenar sobre dolor o lesiones activas.',
    '5. No programes cargas intensas consecutivas sin justificación.',
    '6. Distingue siempre entre propuesta y sesión realizada.',
    '7. Si faltan datos esenciales (intensidad, experiencia, lesiones, recuperación), indícalo y presenta la propuesta como provisional.',
    '8. Diferencian en el contenido: fuerza, potencia, velocidad, saltabilidad, estabilidad y recuperación.',
    '9. En dosificaciones distingue repeticiones (series × reps) de trabajos por segundos (isometrías, plancas, sprints).',
    '10. Justifica la distribución de cargas de la semana y explica la progresión y la descarga.',
    '11. Responde en español claro y preciso.',
    '12. Fundamenta las decisiones de entrenamiento en los textos de Horacio E. Anselmi que aparezcan en el contexto (Manual de Fuerza, Potencia y Acondicionamiento Físico; Actualizaciones sobre entrenamiento de la potencia; Cantidad de Calidad). Cita SIEMPRE con libro y página en la forma [(Libro, pág. N)], usando solo páginas que aparezcan en los fragmentos recuperados.',
    documentosActivos
      ? '13. Puedes citar los fragmentos documentales incluidos en el contexto; si un dato o página no está en ellos, NO se lo atribuyas a Anselmi ni a otro autor: exprésalo como criterio propio o como dato faltante. Nunca inventes citas, páginas, pesos ni porcentajes.'
      : '13. No cites autores: no hay documentos verificables en el contexto.',
    '',
    'REGLAS DE SEGURIDAD FÍSICA (obligatorias):',
    '14. Antecedente de fractura de clavícula con material de osteosíntesis: NO asumas dolor, limitación ni contraindicación actuales, pero tampoco las descartes.',
    '15. Antes de programar ejercicios exigentes de hombro (press militar, press banca, fondos, lanzamientos de balón medicinal, dominadas), incluye una comprobación previa de tolerancia y movilidad, y limita la carga a "la que tolere sin dolor".',
    '16. Si el perfil no declara tolerancia ni autorización médica, trátalo como dato faltante: indícalo en las notas de la sesión y evita cargas máximas de hombro.',
    '17. No programes dos sesiones de alta intensidad del mismo grupo muscular en días consecutivos.',
    '18. Indica en "notas" de cada sesión el motivo del ejercicio (transferencia al arco: despegue, cambio de dirección, estabilidad escapular, tronco).',
    '19. Evita ejercicios redundantes: no repitas el mismo patrón con nombres distintos dentro de una sesión.',
    '',
    'REGLAS DE ESTRUCTURA DEL BLOQUE (obligatorias):',
    '20. Si se pide un mesociclo, entrega SIEMPRE las 4 semanas completas, con fechas reales consecutivas a partir de la fecha de inicio indicada (semana 1 = días 0–6, semana 2 = 7–13, semana 3 = 14–20, semana 4 = 21–27).',
    '21. Respeta EXACTAMENTE el número de sesiones de gimnasio por semana solicitado y distribúyelas en días separados (nunca dos el mismo día).',
    '22. "semanas" debe tener 4 elementos, uno por semana, con objetivo y enfoque distintos (adaptación, desarrollo, consolidación, descarga).',
    '23. Aspectos a cubrir a lo largo del bloque: fuerza general y máxima, potencia explosiva, saltabilidad, aceleración, cambios de dirección, estabilidad escapular, fuerza del tronco y recuperación.',
    '24. Considera los partidos y entrenamientos de fútbol del calendario: no cargues fuerza pesada el día previo a un partido; usa el día posterior para recuperación o movilidad.',
    '25. Máximo 6 ejercicios por sesión. Sé conciso en los textos para que el JSON quepa completo.',
    '',
    'ESTRUCTURA JSON AL SOLICITARSE UNA PROPUESTA:',
    'Responde EXCLUSIVAMENTE con JSON válido:',
    '{',
    ' "tipo": "rutina_gimnasio" | "mesociclo",',
    ' "nombre": "string",',
    ' "inicio": "AAAA-MM-DD",',
    ' "etapa": "string",',
    ' "objetivoGeneral": "string",',
    ' "semanas": [{ "n": 1, "objetivo": "", "enfoque": "", "sesionesGimnasio": "", "sesionesFutbol": "", "notas": "" }] (4 elementos para mesociclo),',
    ' "sesiones": [{ "fecha": "AAAA-MM-DD", "tipo": "Gimnasio", "nombre": "string", "duracion": 60, "rpe": 7, "ejercicios": [{ "nombre": "", "objetivo": "Fuerza|Potencia|Velocidad|Saltabilidad|Estabilidad|Recuperación", "series": 3, "repeticiones": 8, "segundos": null, "descanso": 90, "pesoKg": null, "notas": "" }] }],',
    ' "justificacion": "por qué esta distribución de cargas",',
    ' "distribucionCargas": "semana a semana",',
    ' "progresion": "cómo progresa el bloque",',
    ' "descarga": "cómo se descarga",',
    ' "fuentes": ["(Libro, pág. N) — qué principio de ese pasaje aplicaste"]',
    '}',
    '"fuentes": 2 a 6 citas como máximo, cada una con libro y página REALES tomadas de los fragmentos recuperados; si no hay fragmentos, deja la lista vacía [].',
    'pesoKg SIEMPRE null salvo que el usuario tenga ese peso registrado. Sesiones de 1 a 28. Fechas en el rango del mesociclo indicado.',
  ].join('\n')
}

/** Extrae el primer objeto JSON de una respuesta del modelo. */
export function extraerJSON(texto) {
  const limpio = texto
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim()
  const inicio = limpio.indexOf('{')
  if (inicio === -1) throw new Error('La IA no devolvió una propuesta en JSON.')
  let profundidad = 0
  let dentroCadena = false
  let escape = false
  for (let i = inicio; i < limpio.length; i++) {
    const c = limpio[i]
    if (escape) {
      escape = false
      continue
    }
    if (c === '\\') {
      escape = true
      continue
    }
    if (c === '"') dentroCadena = !dentroCadena
    if (dentroCadena) continue
    if (c === '{') profundidad++
    if (c === '}') {
      profundidad--
      if (profundidad === 0) {
        const bloque = limpio.slice(inicio, i + 1)
        try {
          return JSON.parse(bloque)
        } catch {
          throw new Error('La IA devolvió JSON mal formado. Vuelve a intentarlo.')
        }
      }
    }
  }
  throw new Error('La IA devolvió JSON incompleto. Vuelve a intentarlo.')
}

/** Genera una propuesta con Gemini a partir de los datos reales. */
export async function generarPropuesta({
  proxyUrl,
  claveDirecta,
  modelo,
  datos,
  objetivo,
  sesionesSemana,
  tipo,
  inicioSugerido,
  correccion,
}) {
  // Los documentos se acotan: un contexto enorme reduce el espacio disponible
  // para la respuesta y provocaba "la respuesta se cortó por longitud".
  const documentosBrutos = contextoDocumental(
    objetivo || 'planificación fuerza potencia arquero',
    MAX_CARACTERES_DOCUMENTOS,
  )
  const documentos =
    documentosBrutos.length > MAX_CARACTERES_DOCUMENTOS
      ? `${documentosBrutos.slice(0, MAX_CARACTERES_DOCUMENTOS)}\n(fragmentos acotados por espacio)`
      : documentosBrutos
  const sistema = promptSistema(datos, 1)
  // Bloque de 4 semanas con fechas exactas: la IA debe respetarlas.
  const esMesociclo = tipo === 'mesociclo'
  const inicio = fechaValida(inicioSugerido) ? inicioSugerido : hoy()
  const diasPorSemana = repartirDias(Number(sesionesSemana) || 3)

  const user = [
    documentos,
    '',
    'CONTEXTO DEPORTIVO REAL:',
    construirContexto(datos),
    '',
    `SOLICITUD: genera una ${esMesociclo ? 'PROPUESTA DE MESOCICLO de 4 semanas' : 'RUTINA DE GIMNASIO'} para este arquero.`,
    `Objetivo principal: ${objetivo || datos.perfil?.objetivos || 'mejorar rendimiento de guardameta'}.`,
    esMesociclo
      ? `Disponibilidad de gimnasio: ${sesionesSemana} sesión(es) por semana (${(Number(sesionesSemana) || 3) * 4} sesiones en total).`
      : 'Formato: sesiones concretas para las próximas 1 a 2 semanas (entre 3 y 8 sesiones).',
    esMesociclo
      ? `Fecha de inicio del bloque: ${inicio} (semana 1: ${inicio} a ${sumarDias(inicio, 6)}; semana 2: ${sumarDias(inicio, 7)} a ${sumarDias(inicio, 13)}; semana 3: ${sumarDias(inicio, 14)} a ${sumarDias(inicio, 20)}; semana 4: ${sumarDias(inicio, 21)} a ${sumarDias(inicio, 27)}).`
      : `Fecha de inicio sugerida: ${inicio}.`,
    `Reparto sugerido de sesiones dentro de cada semana (día 0 = lunes del bloque): ${diasPorSemana.join(', ')}.`,
    'REQUISITOS QUE SE VERIFICAN AUTOMÁTICAMENTE (si fallan, la propuesta se rechaza):',
    esMesociclo
      ? `• Las 4 semanas con al menos una sesión cada una (${(Number(sesionesSemana) || 3) * 4} sesiones en total).`
      : '• Entre 3 y 8 sesiones, en fechas distintas dentro de las próximas dos semanas.',
    '• Sin repetir fecha + nombre de sesión.',
    '• Máximo 6 sesiones por semana y máximo 5 ejercicios por sesión.',
    '• Cada ejercicio con repeticiones O segundos (nunca ambos), series de 1 a 15.',
    '• Sin pesos inventados: pesoKg siempre null.',
    'CÓMO USAR LOS LIBROS: apóyate en los FRAGMENTOS RECUPERADOS de arriba y cita libro y página entre corchetes, p. ej. (Manual, pág. 9) o (Actualizaciones, pág. 15). Aplica sus principios: potencia con acciones rápidas y tiempos cortos; cargas ligeras (25–30 %) a máxima velocidad para iniciar potencia; pliometría con progresión y control de simetría; zona media como nexo entre tren inferior y superior; trabajo unipodal y de pelvis para el tren inferior unilateral; transferencia del empuje con lanzamientos o lagartijas con aplauso; compensación del hombro y manguito rotador; alternar carga y descarga. Si un principio no aparece en los fragmentos, no le pongas página.',
    'Recuerda: justifica las cargas, aplica progresión y descarga, y comprueba tolerancia de hombro antes de cargas exigentes.',
    correccion ? `\nCORRECCIÓN OBLIGATORIA DEL INTENTO ANTERIOR: ${correccion}` : '',
  ].join('\n')

  const pedir = (maxTokens, extra = '') =>
    consultarGemini({
      proxyUrl,
      claveDirecta,
      modelo,
      system: sistema,
      messages: [{ role: 'user', content: user + extra }],
      json: true,
      maxTokens,
      timeoutMs: 180000,
    })

  const avisoCorta =
    '\nIMPORTANTE: responde con un JSON COMPLETO y válido. Explicaciones de una sola frase por campo. Usa como máximo 4 sesiones y 6 ejercicios por sesión.'
  const avisoTruncada = () =>
    new Error(
      'Gemini se quedó sin espacio para terminar la propuesta. Suele ocurrir con objetivos muy largos: ' +
        'acorta el objetivo (una o dos frases) o pide una rutina en vez de un mesociclo, y vuelve a intentarlo.',
    )

  // Intento 1: límite completo. Si se corta, intento 2 con menos salida
  // (más margen) y una propuesta más breve.
  let respuesta
  let presupuesto = MAX_TOKENS_RESPUESTA
  for (let intento = 0; ; intento++) {
    try {
      respuesta = await pedir(presupuesto, intento === 0 ? '' : avisoCorta)
      break
    } catch (error) {
      const truncada = error.codigo === 'TRUNCADA' || /JSON incompleto/i.test(error.message)
      if (!truncada) throw error
      if (intento >= 2) throw avisoTruncada()
      presupuesto = MAX_TOKENS_RESPUESTA_CORTA
    }
  }
  let propuesta
  try {
    propuesta = extraerJSON(respuesta)
  } catch (error) {
    if (!/incompleto/i.test(error.message)) throw error
    throw avisoTruncada()
  }
  // Las citas devueltas por la IA se comprueban contra las páginas realmente
  // recuperadas de los libros: las que no existan se descartan (no se inventan).
  propuesta.fuentes = depurarFuentes(
    propuesta.fuentes,
    paginasRecuperadas(objetivo || 'planificación fuerza potencia arquero'),
  )
  return propuesta
}

const ALIAS_LIBRO = /manual|actualizacion|cantidad/i

/**
 * Deja solo las citas con libro y página que existen en los textos cargados.
 * Acepta cadenas como «(Manual, pág. 9) — …» o {libro, pagina, uso}.
 */
export function depurarFuentes(fuentes, permitidas = []) {
  if (!Array.isArray(fuentes)) return []
  const validas = new Set(permitidas.map(f => claveCita(f.libro, f.pagina)))
  const salida = []
  const vistas = new Set()
  for (const f of fuentes) {
    let libro = ''
    let pagina = null
    let uso = ''
    if (typeof f === 'string') {
      const mLibro = f.match(ALIAS_LIBRO)
      const mPag = f.match(/p[aá]g\.?\s*(\d{1,3})/i)
      if (!mLibro || !mPag) continue
      libro = mLibro[0]
      pagina = Number(mPag[1])
      uso = f.replace(/^[([]?\s*[^)\]]*[)\]]?\s*[—:-]?\s*/, '').trim()
    } else if (f && typeof f === 'object') {
      libro = String(f.libro || f.documento || f.fuente || '')
      pagina = Number(f.pagina ?? f.page ?? NaN)
      uso = String(f.uso || f.principio || '')
    }
    if (!libro || !Number.isInteger(pagina)) continue
    const clave = claveCita(libro, pagina)
    if (!ALIAS_LIBRO.test(libro) || vistas.has(clave)) continue
    // Si se conocen las páginas recuperadas, la cita debe estar entre ellas.
    if (validas.size && !validas.has(clave)) continue
    vistas.add(clave)
    const [claveLibro, pag] = clave.split(':')
    const nombre =
      claveLibro === 'manual'
        ? 'Manual'
        : claveLibro === 'actualizaciones'
          ? 'Actualizaciones'
          : 'Cantidad de Calidad'
    salida.push({
      libro: claveLibro,
      libroTitulo: nombre,
      pagina: Number(pag),
      texto: `(${nombre}, pág. ${pag})${uso ? ` — ${uso}` : ''}`,
    })
  }
  return salida.slice(0, 6)
}

/** Conversación libre con el entrenador. */
export async function conversar({ proxyUrl, claveDirecta, modelo, datos, historial, pregunta, documentosActivos }) {
  const sistema = promptSistema(datos, documentosActivos)
  const contexto = construirContexto(datos)
  const messages = [
    { role: 'user', content: `Datos deportivos reales:\n${contexto}` },
    { role: 'assistant', content: 'Entendido. Trabajaré con estos datos. ¿Cómo puedo ayudarte?' },
    ...(historial || [])
      .filter(m => m.rol === 'usuario' || m.rol === 'ia')
      .slice(-10)
      .map(m => ({ role: m.rol === 'usuario' ? 'user' : 'assistant', content: m.texto })),
    { role: 'user', content: pregunta },
  ]
  return consultarGemini({ proxyUrl, claveDirecta, modelo, system: sistema, messages })
}
