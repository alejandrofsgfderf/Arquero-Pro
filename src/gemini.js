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

import { contextoDocumental } from './knowledge.js'
import { hoy } from './store.js'

export const MODELOS_SUGERIDOS = [
  'gemini-2.0-flash',
  'gemini-2.5-flash',
  'gemini-1.5-flash',
]

const URL_DIRECTA = 'https://generativelanguage.googleapis.com/v1beta'

const urlProxyValida = (u) => Boolean(u && /^https?:\/\//i.test(u))

// ------------------------------------------------------------
// Canal 1: modo directo (clave cifrada en el navegador)
// ------------------------------------------------------------

const encabezadosDirectos = (clave) => ({
  'Content-Type': 'application/json',
  'x-goog-api-key': clave,
})

/** Lista modelos con la clave directa (valida la clave contra Google). */
export async function listarModelosDirectos(clave) {
  if (!clave) throw new Error('No hay ninguna clave desbloqueada en este navegador.')
  const r = await fetch(`${URL_DIRECTA}/models?pageSize=100`, {
    method: 'GET',
    headers: encabezadosDirectos(clave),
  })
  if (!r.ok) {
    throw new Error(
      `Gemini rechazó la clave (${r.status}). Revisa que la clave sea válida y esté activa en AI Studio.`,
    )
  }
  const d = await r.json()
  const nombres = (d.models || [])
    .map(m => (m.name || '').replace(/^models\//, ''))
    .filter(n => n.includes('gemini') && !n.includes('embedding'))
  if (!nombres.length) {
    throw new Error('La clave funciona pero no devuelve modelos de generación.')
  }
  return nombres
}

async function pedirAlModeloDirecto({ clave, modelo, system, messages, timeoutMs }) {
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
          generationConfig: { temperature: 0.8, maxOutputTokens: 1024 },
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
      throw new Error(`El servicio de IA respondió con error: ${detalle}`)
    }
    const partes = datos?.candidates?.[0]?.content?.parts || []
    const reply = partes.map(p => p.text || '').join('').trim()
    if (!reply) {
      throw new Error('Gemini respondió vacío (posible filtro de seguridad o límite de uso).')
    }
    return reply
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('La consulta al entrenador IA tardó demasiado. Inténtalo de nuevo.')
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
      throw new Error('La consulta al entrenador IA tardó demasiado. Inténtalo de nuevo.')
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
  timeoutMs = 60000,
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
    return pedirAlModeloDirecto({ clave: claveDirecta, modelo, system, messages, timeoutMs })
  }
  if (urlProxyValida(proxyUrl)) {
    throw new Error('Sin conexión a IA: no hay clave directa disponible como respaldo.')
  }
  throw new Error(
    'Sin conexión a IA: guarda tu clave de Gemini en «Conexión» o configura la URL del proxy.',
  )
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
    '12. No atribuyas afirmaciones a Horacio Anselmi ni a ningún autor sin evidencia documental en el contexto.',
    documentosActivos
      ? '13. Puedes citar fragmentos documentales incluidos en el contexto; identifica el documento.'
      : '13. No cites autores: no hay documentos verificables en el contexto.',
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
    ' "descarga": "cómo se descarga"',
    '}',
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
export async function generarPropuesta({ proxyUrl, claveDirecta, modelo, datos, objetivo, sesionesSemana, tipo }) {
  const documentos = contextoDocumental(objetivo || 'planificación fuerza potencia arquero')
  const sistema = promptSistema(datos, 1)
  const user = [
    documentos,
    '',
    'CONTEXTO DEPORTIVO REAL:',
    construirContexto(datos),
    '',
    `SOLICITUD: genera una ${tipo === 'mesociclo' ? 'propuesta de mesociclo de 4 semanas' : 'propuesta de rutina de gimnasio'} para este arquero.`,
    `Objetivo principal: ${objetivo || datos.perfil?.objetivos || 'mejorar rendimiento de guardameta'}.`,
    `Disponibilidad de gimnasio: ${sesionesSemana} sesión(es) por semana.`,
    `Fecha de inicio sugerida: ${hoy()}.`,
    'Recuerda: sin pesos inventados, justifica las cargas, aplica progresión y descarga.',
  ].join('\n')

  const respuesta = await consultarGemini({
    proxyUrl,
    claveDirecta,
    modelo,
    system: sistema,
    messages: [{ role: 'user', content: user }],
  })
  return extraerJSON(respuesta)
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
