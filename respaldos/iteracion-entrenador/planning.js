// ============================================================
// ARQUERO PRO — Propuestas de entrenamiento.
// Validación estricta, generación local de borradores y flujo
// de aprobación. Ninguna propuesta entra al plan o calendario
// sin aprobación explícita del usuario.
// ============================================================

import { pesosRegistrados } from './stats.js'
import { uid, hoy, actualizar } from './store.js'

export const TIPOS_PROPUESTA = ['rutina_gimnasio', 'mesociclo']

const nombreValido = v => typeof v === 'string' && v.trim().length > 0
const entre = (n, min, max) => Number.isInteger(n) && n >= min && n <= max
const fechaValida = f => /^\d{4}-\d{2}-\d{2}$/.test(f || '')

/**
 * Valida una propuesta generada (IA o local).
 * Devuelve { ok: true, avisos: [] } o { ok: false, error, avisos: [] }
 *
 * Reglas de seguridad:
 *  - sin pesos inventados: un peso debe coincidir con uno ya
 *    registrado por el usuario para ese ejercicio;
 *  - cada ejercicio dosifica repeticiones O segundos (no ambos vacíos);
 *  - sin volúmenes absurdos.
 */
export function validarPropuesta(propuesta, datos) {
  const avisos = []
  if (!propuesta || typeof propuesta !== 'object') {
    return { ok: false, error: 'Propuesta no válida.', avisos }
  }
  if (!TIPOS_PROPUESTA.includes(propuesta.tipo)) {
    return { ok: false, error: 'Tipo de propuesta desconocido.', avisos }
  }
  if (!nombreValido(propuesta.nombre)) {
    return { ok: false, error: 'La propuesta necesita un nombre.', avisos }
  }
  const sesiones = propuesta.sesiones
  if (!Array.isArray(sesiones) || sesiones.length === 0 || sesiones.length > 28) {
    return { ok: false, error: 'Debe contener entre 1 y 28 sesiones.', avisos }
  }

  const conocidos = pesosRegistrados(datos)
  let pesosRechazados = 0

  for (const sesion of sesiones) {
    if (!fechaValida(sesion.fecha)) {
      return { ok: false, error: `Fecha inválida: "${sesion.fecha}".`, avisos }
    }
    if (!Array.isArray(sesion.ejercicios) || sesion.ejercicios.length === 0) {
      return { ok: false, error: `La sesión del ${sesion.fecha} no tiene ejercicios.`, avisos }
    }
    if (sesion.ejercicios.length > 20) {
      return { ok: false, error: `La sesión del ${sesion.fecha} tiene demasiados ejercicios.`, avisos }
    }
    for (const ej of sesion.ejercicios) {
      if (!nombreValido(ej.nombre)) {
        return { ok: false, error: 'Ejercicio sin nombre.', avisos }
      }
      const tieneReps = ej.repeticiones !== undefined && ej.repeticiones !== null
      const tieneSeg = ej.segundos !== undefined && ej.segundos !== null
      if (!tieneReps && !tieneSeg) {
        return {
          ok: false,
          error: `"${ej.nombre}" no indica repeticiones ni segundos.`,
          avisos,
        }
      }
      if (tieneReps && !entre(ej.repeticiones, 1, 100)) {
        return { ok: false, error: `Repeticiones inválidas en "${ej.nombre}".`, avisos }
      }
      if (tieneSeg && !entre(ej.segundos, 1, 600)) {
        return { ok: false, error: `Segundos inválidos en "${ej.nombre}".`, avisos }
      }
      if (ej.series !== undefined && ej.series !== null && !entre(ej.series, 1, 15)) {
        return { ok: false, error: `Series inválidas en "${ej.nombre}".`, avisos }
      }
      // --- Peso: debe ser conocido o quedar en null ---
      if (ej.pesoKg !== undefined && ej.pesoKg !== null && ej.pesoKg !== '') {
        const peso = Number(ej.pesoKg)
        const conocido = conocidos.get(ej.nombre.trim().toLowerCase())
        if (!Number.isFinite(peso) || peso < 0) {
          return { ok: false, error: `Peso inválido en "${ej.nombre}".`, avisos }
        }
        if (peso > 0 && (conocido === undefined || Math.abs(conocido - peso) > 0.5)) {
          pesosRechazados += 1
          ej.pesoKg = null
          avisos.push(
            `Peso de ${peso} kg en "${ej.nombre}" no coincide con tus registros; se dejó sin peso para que lo definas.`,
          )
        }
      }
    }
  }

  if (pesosRechazados > 0) {
    avisos.push('Ningún peso fue inventado: revisa y ajusta las cargas manualmente.')
  }

  return { ok: true, avisos }
}

/** Guarda una propuesta como pendiente (nunca aprobada automáticamente). */
export function guardarPropuesta(propuesta, datos, { fuente = 'ia' } = {}) {
  const resultado = validarPropuesta(propuesta, datos)
  if (!resultado.ok) throw new Error(resultado.error)

  const registro = {
    id: uid(),
    tipo: propuesta.tipo,
    nombre: propuesta.nombre.trim(),
    creada: new Date().toISOString(),
    estado: 'pendiente',
    fuente,
    datos: {
      sesiones: propuesta.sesiones,
      inicio: propuesta.inicio || '',
      etapa: propuesta.etapa || '',
      objetivoGeneral: propuesta.objetivoGeneral || '',
      semanas: propuesta.semanas || null,
    },
    justificacion: propuesta.justificacion || '',
    distribucionCargas: propuesta.distribucionCargas || '',
    progresion: propuesta.progresion || '',
    descarga: propuesta.descarga || '',
    avisos: resultado.avisos,
  }

  actualizar(d => ({ ...d, propuestas: [registro, ...(d.propuestas || [])] }))
  return registro
}

export function cambiarEstadoPropuesta(id, estado, motivo = '') {
  if (!['aprobada', 'rechazada', 'pendiente'].includes(estado)) {
    throw new Error('Estado no válido.')
  }
  actualizar(d => ({
    ...d,
    propuestas: (d.propuestas || []).map(p =>
      p.id === id
        ? {
            ...p,
            estado,
            motivo,
            decidida: estado === 'pendiente' ? '' : new Date().toISOString(),
          }
        : p,
    ),
  }))
}

/**
 * Integra una propuesta APROBADA.
 *  - 'plan'   → escribe el mesociclo de 4 semanas en el plan mensual.
 *  - 'calendario' → crea eventos Programada en el calendario.
 * Se llama solo tras confirmación del usuario.
 */
export function integrarPropuesta(id, destino) {
  let aplicado = false
  actualizar(d => {
    const propuesta = (d.propuestas || []).find(p => p.id === id)
    if (!propuesta || propuesta.estado !== 'aprobada') return d
    const nuevo = { ...d }

    if (destino === 'plan' && Array.isArray(propuesta.datos.semanas)) {
      nuevo.plan = {
        ...d.plan,
        inicio: propuesta.datos.inicio || d.plan.inicio || hoy(),
        etapa: propuesta.datos.etapa || d.plan.etapa,
        objetivoGeneral: propuesta.datos.objetivoGeneral || d.plan.objetivoGeneral,
        semanas: propuesta.datos.semanas.map((s, i) => ({
          n: i + 1,
          objetivo: s.objetivo || '',
          enfoque: s.enfoque || '',
          sesionesGimnasio: s.sesionesGimnasio || '',
          sesionesFutbol: s.sesionesFutbol || '',
          notas: s.notas || '',
        })),
        actualizado: new Date().toISOString(),
      }
      aplicado = true
    }

    if (destino === 'calendario') {
      const existentes = new Set(
        (d.calendario || []).map(e => `${e.fecha}|${e.titulo}`),
      )
      const nuevos = (propuesta.datos.sesiones || [])
        .filter(s => fechaValida(s.fecha))
        .map(s => ({
          id: uid(),
          fecha: s.fecha,
          tipo: s.tipo === 'Gimnasio' || s.tipo === 'Fútbol' ? s.tipo : 'Gimnasio',
          titulo: s.nombre || s.foco || propuesta.nombre,
          duracion: Number(s.duracion) || 0,
          intensidad: s.intensidad || '',
          rpe: Number.isInteger(s.rpe) ? s.rpe : null,
          estado: 'Programada',
          notas: `Propuesta aprobada: ${propuesta.nombre}`,
          origenPropuesta: propuesta.id,
        }))
        .filter(e => !existentes.has(`${e.fecha}|${e.titulo}`))
      nuevo.calendario = [...(d.calendario || []), ...nuevos]
      aplicado = true
    }

    return nuevo
  })
  if (!aplicado) throw new Error('No se pudo integrar la propuesta.')
}

// ------------------------------------------------------------
// Generador local de borrador (SIN inteligencia artificial).
// Reglas transparentes de periodización de 4 semanas.
// ------------------------------------------------------------
export function borradorLocal(datos, opciones = {}) {
  const inicio = opciones.inicio || proximoLunes()
  const etapa = opciones.etapa || 'Pretemporada'
  const sesionesPorSemana = Number(opciones.sesionesGimnasio) || 3
  const objetivo =
    opciones.objetivo || datos.perfil?.objetivos || 'Preparación física de arquero'

  const estructuraSemanas = [
    { objetivo: 'Adaptación y control técnico', factor: 0.75, descarga: false },
    { objetivo: 'Desarrollo progresivo', factor: 0.9, descarga: false },
    { objetivo: 'Consolidación de fuerza y potencia', factor: 1.0, descarga: false },
    { objetivo: 'Descarga y recuperación', factor: 0.6, descarga: true },
  ]

  const plantillas = [
    {
      foco: 'Fuerza general y tronco',
      ejercicios: [
        { nombre: 'Sentadilla con carga corporal o liviana', objetivo: 'Fuerza', series: 3, repeticiones: 10, descanso: 90 },
        { nombre: 'Peso muerto rumano con mancuernas', objetivo: 'Fuerza', series: 3, repeticiones: 10, descanso: 90 },
        { nombre: 'Press de banca con mancuernas', objetivo: 'Fuerza', series: 3, repeticiones: 10, descanso: 90 },
        { nombre: 'Plancha frontal', objetivo: 'Estabilidad', series: 3, segundos: 40, descanso: 60 },
      ],
    },
    {
      foco: 'Potencia y saltabilidad',
      ejercicios: [
        { nombre: 'Sentadilla con carga corporal', objetivo: 'Potencia', series: 4, repeticiones: 6, descanso: 120 },
        { nombre: 'Salto al cajón (baja altura)', objetivo: 'Saltabilidad', series: 4, repeticiones: 5, descanso: 120 },
        { nombre: 'Balanceo de cadera con bandas', objetivo: 'Potencia', series: 3, repeticiones: 12, descanso: 60 },
        { nombre: 'Farmer carry', objetivo: 'Estabilidad', series: 3, segundos: 40, descanso: 90 },
      ],
    },
    {
      foco: 'Velocidad, estabilidad y prevención',
      ejercicios: [
        { nombre: 'Escalera de agilidad (tecnica)', objetivo: 'Velocidad', series: 4, repeticiones: 6, descanso: 60 },
        { nombre: 'Zancada caminando con mancuernas', objetivo: 'Fuerza', series: 3, repeticiones: 10, descanso: 90 },
        { nombre: 'Elevación de escápulas', objetivo: 'Estabilidad', series: 3, repeticiones: 12, descanso: 60 },
        { nombre: 'Puente de glúteos', objetivo: 'Fuerza', series: 3, repeticiones: 15, descanso: 60 },
      ],
    },
  ]

  const sesiones = []
  const lunes = new Date(`${inicio}T12:00:00`)

  estructuraSemanas.forEach((semana, i) => {
    for (let s = 0; s < sesionesPorSemana; s++) {
      const fecha = new Date(lunes)
      fecha.setDate(lunes.getDate() + i * 7 + s * 2) // lun, mié, vie…
      const plantilla = plantillas[(i + s) % plantillas.length]
      sesiones.push({
        fecha: aISO(fecha),
        tipo: 'Gimnasio',
        nombre: `${plantilla.foco} · S${i + 1}`,
        foco: plantilla.foco,
        duracion: semana.descarga ? 40 : 60,
        intensidad: semana.descarga ? 'Baja' : i === 0 ? 'Media' : 'Alta',
        rpe: semana.descarga ? 4 : i === 0 ? 6 : 7,
        ejercicios: plantilla.ejercicios.map(ej => ({
          ...ej,
          series: Math.max(2, Math.round(ej.series * (semana.descarga ? 0.75 : 1))),
          pesoKg: null, // NUNCA se inventa un peso
        })),
      })
    }
  })

  return {
    tipo: 'rutina_gimnasio',
    nombre: `Borrador local · ${etapa} · 4 semanas`,
    inicio,
    etapa,
    objetivoGeneral: objetivo,
    semanas: estructuraSemanas.map((s, i) => ({
      n: i + 1,
      objetivo: s.objetivo,
      enfoque: i === 3 ? 'Descarga' : i === 2 ? 'Fuerza y potencia' : i === 1 ? 'Desarrollo' : 'Adaptación',
      sesionesGimnasio: String(sesionesPorSemana),
      sesionesFutbol: '',
      notas: s.descarga
        ? 'Reduce volumen e intensidad; mantén técnica y movilidad.'
        : `Progresión controlada (factor ${s.factor}).`,
    })),
    sesiones,
    justificacion:
      'Borrador generado con reglas locales de periodización (sin IA): adaptación → desarrollo → consolidación → descarga. No incluye pesos porque solo tú defines las cargas.',
    distribucionCargas:
      'Semana 1 técnica, semana 2 progresiva, semana 3 máxima del bloque, semana 4 de descarga.',
    progresion:
      'El aumento de volumen es gradual y solo se sostiene si la recuperación y el RPE lo permiten.',
    descarga: 'Semana 4 con menos series y RPE objetivo menor.',
    fuente: 'local',
  }
}

function proximoLunes() {
  const d = new Date()
  const dia = d.getDay()
  const delta = dia === 0 ? 1 : 8 - dia
  d.setDate(d.getDate() + delta)
  return aISO(d)
}

function aISO(d) {
  const mes = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mes}-${dia}`
}
