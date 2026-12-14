// ============================================================
// ARQUERO PRO — Propuestas de entrenamiento.
// Validación estricta, generación local de borradores y flujo
// de aprobación. Ninguna propuesta entra al plan o calendario
// sin aprobación explícita del usuario.
// ============================================================

import { pesosRegistrados } from './stats.js'
import { citasAnselmi } from './knowledge.js'
import { uid, hoy, actualizar } from './store.js'

export const TIPOS_PROPUESTA = ['rutina_gimnasio', 'mesociclo']

const nombreValido = v => typeof v === 'string' && v.trim().length > 0
const entre = (n, min, max) => Number.isInteger(n) && n >= min && n <= max
const fechaValida = f => /^\d{4}-\d{2}-\d{2}$/.test(f || '')

/** Suma días a una fecha ISO (AAAA-MM-DD) sin desfases de zona horaria. */
export function sumarDias(fechaISO, dias) {
  if (!fechaValida(fechaISO)) return ''
  const d = new Date(`${fechaISO}T12:00:00`)
  d.setDate(d.getDate() + dias)
  return aISO(d)
}

/** Número de semana (1–4) de una fecha dentro de un bloque de 4 semanas. */
export function semanaDeFecha(inicioISO, fechaISO) {
  if (!fechaValida(inicioISO) || !fechaValida(fechaISO)) return null
  const ms = new Date(`${fechaISO}T12:00:00`) - new Date(`${inicioISO}T12:00:00`)
  const dias = Math.floor(ms / 86400000)
  if (dias < 0) return null
  return Math.floor(dias / 7) + 1
}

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
/**
 * Corrige automáticamente los defectos más frecuentes de una propuesta de IA,
 * sin tocar el contenido deportivo:
 *  - fechas fuera del bloque de 4 semanas → se desplazan dentro del bloque;
 *  - sesiones duplicadas → se descartan;
 *  - en un mesociclo, las semanas sin sesiones se completan copiando la
 *    plantilla de otra sesión del mismo bloque (mismo nombre de ejercicios);
 *  - en una rutina, se garantiza un mínimo de 3 sesiones en fechas distintas;
 *  - se normalizan texturas inválidas (reps y segundos a la vez, series absurdas).
 * Devuelve la lista de arreglos aplicados para poder informarlos.
 */
export function repararPropuesta(propuesta) {
  const arreglos = []
  if (!propuesta || !Array.isArray(propuesta.sesiones) || !propuesta.sesiones.length) {
    return { propuesta, arreglos }
  }

  const esMesociclo = propuesta.tipo === 'mesociclo'
  const inicio = fechaValida(propuesta.inicio) ? propuesta.inicio : propuesta.sesiones[0].fecha
  // Solo un mesociclo declara fecha de inicio de bloque. A una rutina NO se le
  // añade `inicio`: si se hiciera, la validación la trataría como bloque de
  // 4 semanas y la rechazaría (fallo corregido).
  if (esMesociclo) propuesta.inicio = inicio || propuesta.inicio
  const fin = sumarDias(inicio, 27)

  // 1) Fechas fuera del bloque → se recolocan dentro, en su propio hueco semanal.
  for (const sesion of propuesta.sesiones) {
    if (!fechaValida(sesion.fecha)) continue
    if (sesion.fecha > fin) {
      // Fuera por exceso: se trae a la semana 4, mismo día de la semana.
      const dias = Math.min(27, Math.floor((new Date(`${sesion.fecha}T12:00:00`) - new Date(`${inicio}T12:00:00`)) / 86400000))
      const nueva = sumarDias(inicio, Math.min(27, Math.max(21, dias)))
      arreglos.push(`Sesión del ${sesion.fecha} recolocada el ${nueva} (fuera del bloque).`)
      sesion.fecha = nueva
    } else if (sesion.fecha < inicio) {
      const nueva = sumarDias(inicio, 0)
      arreglos.push(`Sesión del ${sesion.fecha} recolocada el ${nueva} (anterior al inicio).`)
      sesion.fecha = nueva
    }
  }

  // 2) Duplicados (misma fecha + nombre): se conserva el primero.
  const vistos = new Set()
  const unicas = []
  for (const sesion of propuesta.sesiones) {
    const clave = `${sesion.fecha}|${(sesion.nombre || '').trim().toLowerCase()}`
    if (vistos.has(clave)) {
      arreglos.push(`Sesión duplicada el ${sesion.fecha} («${sesion.nombre}») descartada.`)
      continue
    }
    vistos.add(clave)
    unicas.push(sesion)
  }
  propuesta.sesiones = unicas

  // 3) Dosis: si trae repeticiones y segundos, se conserva el que tenga sentido.
  for (const sesion of propuesta.sesiones) {
    for (const ej of sesion.ejercicios || []) {
      const tieneReps = ej.repeticiones !== undefined && ej.repeticiones !== null
      const tieneSeg = ej.segundos !== undefined && ej.segundos !== null
      if (tieneReps && tieneSeg) {
        // Isometrías y plancas se expresan en segundos; el resto en repeticiones.
        if (/plancha|isometr|sostener|puente|hold/i.test(ej.nombre || '')) ej.repeticiones = null
        else ej.segundos = null
        arreglos.push(`«${ej.nombre}» tenía repeticiones y segundos: se dejó una sola dosis.`)
      }
      if (ej.series != null && !(Number(ej.series) >= 1 && Number(ej.series) <= 15)) {
        ej.series = Math.min(15, Math.max(1, Number(ej.series) || 3))
      }
      if (Number(ej.pesoKg) === 0) ej.pesoKg = null
    }
  }

  // 4) Cobertura de las 4 semanas (solo mesociclo): se completan las vacías.
  if (esMesociclo) {
    const plantillaSemana = [1, 2, 3, 4]
      .map(n => ({
        n,
        sesiones: propuesta.sesiones.filter(s => semanaDeFecha(inicio, s.fecha) === n),
      }))
    const referencia =
      plantillaSemana.find(w => w.sesiones.length)?.sesiones || propuesta.sesiones
    for (const semana of plantillaSemana) {
      if (semana.sesiones.length) continue
      const objetivo = propuesta.semanas?.[semana.n - 1]?.objetivo || `Semana ${semana.n}`
      // Se copia la sesión más corta como base (sin inventar ejercicios nuevos).
      const base = referencia
        .slice()
        .sort((a, b) => (a.ejercicios || []).length - (b.ejercicios || []).length)[0]
      propuesta.sesiones.push({
        fecha: sumarDias(inicio, (semana.n - 1) * 7),
        tipo: 'Gimnasio',
        nombre: `${base?.nombre || 'Sesión'} · ${objetivo}`,
        duracion: base?.duracion || 60,
        rpe: base?.rpe ?? 6,
        ejercicios: (base?.ejercicios || []).map(ej => ({ ...ej, pesoKg: null })),
      })
      arreglos.push(
        `Semana ${semana.n} sin sesiones: se añadió una sesión basada en tu plantilla (${objetivo}).`,
      )
    }
  }

  // 5) Mínimo de sesiones en una rutina (3) en fechas distintas.
  if (!esMesociclo && propuesta.sesiones.length < 3) {
    const base = propuesta.sesiones[0]
    const fechasUsadas = new Set(propuesta.sesiones.map(s => s.fecha))
    let offset = 2
    while (propuesta.sesiones.length < 3 && offset <= 10) {
      const fecha = sumarDias(base.fecha, offset)
      if (!fechasUsadas.has(fecha)) {
        propuesta.sesiones.push({
          fecha,
          tipo: 'Gimnasio',
          nombre: `${base.nombre || 'Sesión'} · variante`,
          duracion: base.duracion || 60,
          rpe: base.rpe ?? 6,
          ejercicios: (base.ejercicios || []).map(ej => ({ ...ej, pesoKg: null })),
        })
        fechasUsadas.add(fecha)
      }
      offset += 2
    }
    if (propuesta.sesiones.length >= 3) {
      arreglos.push('Se completó la rutina hasta 3 sesiones en días distintos.')
    }
  }

  // 6) Máximo 6 sesiones por semana: se recortan las sobrantes.
  const porSemana = new Map()
  propuesta.sesiones = propuesta.sesiones.filter(s => {
    const n = semanaDeFecha(inicio, s.fecha) ?? 1
    const total = (porSemana.get(n) || 0) + 1
    porSemana.set(n, total)
    if (total > 6) {
      arreglos.push(`Sesión del ${s.fecha} descartada: más de 6 en la semana ${n}.`)
      return false
    }
    return true
  })

  propuesta.sesiones.sort((a, b) => (a.fecha || '').localeCompare(b.fecha || ''))
  return { propuesta, arreglos }
}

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

  // ------------------------------------------------------------
  // Planificación: fechas, reparto semanal, duplicados y coherencia
  // ------------------------------------------------------------
  // El bloque de 4 semanas solo existe si la propuesta declara su inicio o es
  // un mesociclo. Una rutina suelta NO se juzga como bloque (error corregido:
  // antes se usaba la primera sesión como inicio y se exigían 4 semanas).
  const esMesociclo = propuesta.tipo === 'mesociclo'
  const inicioBloque = fechaValida(propuesta.inicio)
    ? propuesta.inicio
    : esMesociclo
      ? sesiones[0].fecha
      : ''
  const finBloque = inicioBloque ? sumarDias(inicioBloque, 27) : ''

  for (const sesion of sesiones) {
    // Todas las sesiones deben caer dentro de las 4 semanas del bloque.
    if (esMesociclo && (sesion.fecha < inicioBloque || sesion.fecha > finBloque)) {
      return {
        ok: false,
        error: `La sesión del ${sesion.fecha} queda fuera del bloque de 4 semanas (${inicioBloque} a ${finBloque}).`,
        avisos,
      }
    }
    // Un peso de 0 no tiene sentido: se deja sin definir para que lo ponga el usuario.
    for (const ej of sesion.ejercicios || []) {
      if (Number(ej.pesoKg) === 0) ej.pesoKg = null
    }
  }

  // Sin sesiones duplicadas (misma fecha + mismo nombre de sesión).
  const vistos = new Set()
  for (const sesion of sesiones) {
    const clave = `${sesion.fecha}|${(sesion.nombre || '').trim().toLowerCase()}`
    if (vistos.has(clave)) {
      return {
        ok: false,
        error: `Hay sesiones duplicadas el ${sesion.fecha} («${sesion.nombre}»).`,
        avisos,
      }
    }
    vistos.add(clave)
  }

  // Reparto semanal: se exige cobertura de las 4 semanas en los bloques
  // planificados (mesociclo o propuesta con fecha de inicio declarada).
  // Una rutina puntual de pocos días sigue siendo válida.
  const esBloque = Boolean(inicioBloque)
  const porSemana = new Map()
  for (const sesion of sesiones) {
    const n = inicioBloque ? semanaDeFecha(inicioBloque, sesion.fecha) : 1
    if (!n) continue
    porSemana.set(n, (porSemana.get(n) || 0) + 1)
  }
  const semanasVacias = [1, 2, 3, 4].filter(n => !porSemana.has(n))
  if (esBloque && semanasVacias.length) {
    return {
      ok: false,
      error: `Faltan sesiones en la semana ${semanasVacias.join(', ')}. Un bloque de 4 semanas debe cubrir las cuatro.`,
      avisos,
    }
  }
  for (const [n, cantidad] of porSemana) {
    if (cantidad > 6) {
      return {
        ok: false,
        error: `La semana ${n} tiene ${cantidad} sesiones: demasiadas para recuperar. Máximo 6.`,
        avisos,
      }
    }
  }

  // Coherencia de dosis: repeticiones y segundos no se usan a la vez.
  for (const sesion of sesiones) {
    for (const ej of sesion.ejercicios || []) {
      const tieneReps = ej.repeticiones !== undefined && ej.repeticiones !== null
      const tieneSeg = ej.segundos !== undefined && ej.segundos !== null
      if (tieneReps && tieneSeg) {
        return {
          ok: false,
          error: `«${ej.nombre}» indica repeticiones y segundos a la vez: elige uno.`,
          avisos,
        }
      }
    }
  }

  // Descripción de las cuatro semanas (obligatoria en un mesociclo).
  if (esMesociclo) {
    if (!Array.isArray(propuesta.semanas) || propuesta.semanas.length !== 4) {
      return {
        ok: false,
        error: 'Un mesociclo necesita la descripción de las 4 semanas (objetivo y enfoque).',
        avisos,
      }
    }
    const sinEnfoque = propuesta.semanas.filter(s => !nombreValido(s?.objetivo))
    if (sinEnfoque.length) {
      return { ok: false, error: 'Cada semana del mesociclo necesita un objetivo.', avisos }
    }
  }

  // Compatibilidad con el calendario ya registrado (no duplicar actividades).
  const ocupadas = new Set(
    (datos.calendario || [])
      .filter(e => e.estado !== 'Cancelada')
      .map(e => `${e.fecha}|${(e.titulo || '').trim().toLowerCase()}`),
  )
  const choques = sesiones.filter(s =>
    ocupadas.has(`${s.fecha}|${(s.nombre || '').trim().toLowerCase()}`),
  )
  if (choques.length) {
    avisos.push(
      `${choques.length} sesión(es) coinciden con actividades ya registradas el mismo día; al aprobarlas se conservarán ambas.`,
    )
  }

  // Carga semanal estimada (solo como aviso, nunca se inventa intensidad).
  const rpeAlto = sesiones.filter(s => Number(s.rpe) >= 9).length
  if (rpeAlto >= 3) {
    avisos.push(
      `${rpeAlto} sesiones con RPE 9 o más: revisa la recuperación antes de aprobar.`,
    )
  }

  const resumen = {
    inicio: inicioBloque || sesiones[0].fecha,
    fin: finBloque || sesiones[sesiones.length - 1].fecha,
    sesiones: sesiones.length,
    porSemana: [1, 2, 3, 4].map(n => porSemana.get(n) || 0),
  }
  if (esBloque) {
    avisos.push(
      `Plan revisado: ${resumen.sesiones} sesiones del ${resumen.inicio} al ${resumen.fin} ` +
        `(por semana: ${resumen.porSemana.join(' · ')}).`,
    )
  }

  return { ok: true, avisos, resumen }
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
    fuentes: Array.isArray(propuesta.fuentes) ? propuesta.fuentes : [],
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

  // Sesiones construidas con los principios de Horacio E. Anselmi cargados en
  // conocimientos/ (potencia con acciones rápidas, pliometría progresiva, zona
  // media como nexo, trabajo unipodal, transferencia del empuje y protección
  // del hombro y la cadera). Las citas se muestran al final de la propuesta.
  const plantillas = [
    {
      foco: 'Fuerza general, unipodal y zona media',
      citas: ['unipodal-pelvis', 'zona-media-eje'],
      ejercicios: [
        { nombre: 'Sentadilla con carga corporal o liviana', objetivo: 'Fuerza', series: 3, repeticiones: 10, descanso: 90 },
        { nombre: 'Peso muerto rumano a una pierna con apoyo', objetivo: 'Fuerza', series: 3, repeticiones: 8, descanso: 90 },
        { nombre: 'Plancha frontal', objetivo: 'Estabilidad', series: 3, segundos: 40, descanso: 60 },
        { nombre: 'Pallof press con banda', objetivo: 'Estabilidad', series: 3, repeticiones: 12, descanso: 60 },
      ],
    },
    {
      foco: 'Potencia explosiva y saltabilidad (pliometría inicial)',
      citas: ['potencia-25-30', 'potencia-tiempos-cortos', 'pliometria-reactiva'],
      ejercicios: [
        { nombre: 'Salto al cajón (baja altura)', objetivo: 'Saltabilidad', series: 4, repeticiones: 5, descanso: 120 },
        { nombre: 'Sentadilla con carga liviana a máxima velocidad', objetivo: 'Potencia', series: 4, repeticiones: 5, descanso: 120 },
        { nombre: 'Pliometría de baja intensidad: saltos laterales con pausa', objetivo: 'Saltabilidad', series: 3, repeticiones: 6, descanso: 90 },
        { nombre: 'Puente de glúteos', objetivo: 'Fuerza', series: 3, repeticiones: 15, descanso: 60 },
      ],
    },
    {
      foco: 'Empuje explosivo y estabilidad escapular',
      citas: ['empuje-pliometrico', 'empuje-lanzamientos', 'hombro-manguito'],
      ejercicios: [
        { nombre: 'Press de banca con mancuernas', objetivo: 'Fuerza', series: 3, repeticiones: 8, descanso: 90 },
        { nombre: 'Lanzamiento de balón medicinal hacia adelante (si tolera hombro)', objetivo: 'Potencia', series: 3, repeticiones: 6, descanso: 90 },
        { nombre: 'Remo con banda', objetivo: 'Estabilidad', series: 3, repeticiones: 12, descanso: 60 },
        { nombre: 'Rotación externa con banda', objetivo: 'Estabilidad', series: 3, repeticiones: 15, descanso: 45 },
      ],
    },
    {
      foco: 'Velocidad, cambio de dirección y blindaje de cadera',
      citas: ['cadera-gluteo', 'pliometria-simetria'],
      ejercicios: [
        { nombre: 'Escalera de agilidad (técnica)', objetivo: 'Velocidad', series: 4, repeticiones: 6, descanso: 60 },
        { nombre: 'Zancada caminando con mancuernas', objetivo: 'Fuerza', series: 3, repeticiones: 10, descanso: 90 },
        { nombre: 'Balanceo de cadera con bandas', objetivo: 'Potencia', series: 3, repeticiones: 12, descanso: 60 },
        { nombre: 'Farmer carry', objetivo: 'Estabilidad', series: 3, segundos: 40, descanso: 90 },
      ],
    },
    {
      foco: 'Tronco y core (sin impacto)',
      citas: ['zona-media-eje'],
      ejercicios: [
        { nombre: 'Plancha lateral', objetivo: 'Estabilidad', series: 3, segundos: 30, descanso: 45 },
        { nombre: 'Dead bug', objetivo: 'Estabilidad', series: 3, repeticiones: 10, descanso: 45 },
        { nombre: 'Elevación de tronco controlada', objetivo: 'Estabilidad', series: 3, repeticiones: 12, descanso: 45 },
        { nombre: 'Hipopresivos', objetivo: 'Estabilidad', series: 3, segundos: 20, descanso: 45 },
      ],
    },
    {
      foco: 'Estabilidad escapular y hombro (tolerancia)',
      citas: ['hombro-manguito'],
      ejercicios: [
        { nombre: 'Remo con banda', objetivo: 'Estabilidad', series: 3, repeticiones: 12, descanso: 60 },
        { nombre: 'Rotación externa con banda', objetivo: 'Estabilidad', series: 3, repeticiones: 15, descanso: 45 },
        { nombre: 'Face pull ligero', objetivo: 'Estabilidad', series: 3, repeticiones: 12, descanso: 60 },
        { nombre: 'Movilidad de hombro (sin carga)', objetivo: 'Movilidad', series: 2, segundos: 40, descanso: 30 },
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
          // La pliometría progresa reduciendo altura/impacto en la descarga y
          // nunca se sube el volumen de golpeo (Actualizaciones, págs. 86–87).
          series: Math.max(
            2,
            Math.round(
              ej.series *
                (semana.descarga ? 0.75 : ej.objetivo === 'Saltabilidad' ? 0.8 + i * 0.06 : 1),
            ),
          ),
          pesoKg: null, // NUNCA se inventa un peso
        })),
      })
    }
  })

  // Citas de los libros consultados: se guardan y se muestran en la propuesta.
  const idsCitas = []
  estructuraSemanas.forEach((semana, i) => {
    for (let s = 0; s < sesionesPorSemana; s++) {
      const plantilla = plantillas[(i + s) % plantillas.length]
      for (const id of plantilla.citas || []) {
        if (!idsCitas.includes(id)) idsCitas.push(id)
      }
    }
  })
  const citas = citasAnselmi([...idsCitas, 'carga-descarga']).slice(0, 8)
  const fuentes = citas.map(c => ({
    libro: c.libro,
    libroTitulo: c.libroTitulo,
    pagina: c.pagina,
    texto: `(${c.libroTitulo}, pág. ${c.pagina}) — ${c.uso}`,
  }))
  const lineasFuentes = fuentes.map(f => f.texto).join(' ')
  const nombresLibros = [...new Set(citas.map(c => c.libroTitulo))]

  const esMesociclo = opciones.tipo !== 'rutina_gimnasio'
  return {
    tipo: esMesociclo ? 'mesociclo' : 'rutina_gimnasio',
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
      'Borrador generado con reglas locales de periodización (sin IA): adaptación → desarrollo → consolidación → descarga. ' +
      'No incluye pesos porque solo tú defines las cargas.' +
      (nombresLibros.length
        ? ` Se apoya en los libros de Horacio E. Anselmi cargados en conocimientos/ (${nombresLibros.join('; ')}): potencia con acciones rápidas, pliometría progresiva, zona media como nexo, trabajo unipodal y protección de hombro y cadera.`
        : ' Los libros de Anselmi no están cargados en conocimientos/: se aplican solo los criterios del proyecto, sin citarlos.'),
    distribucionCargas:
      'Semana 1 técnica y control, semana 2 progresiva, semana 3 máxima del bloque, semana 4 de descarga. ' +
      'La pliometría empieza con saltos bajos y se progresa por semanas controlando la simetría de las piernas.',
    progresion:
      'El aumento de volumen es gradual y solo se sostiene si la recuperación y el RPE lo permiten. ' +
      'Antes de subir la altura del salto o la velocidad del empuje, comprueba que toleras el hombro sin dolor.',
    descarga: 'Semana 4 con menos series, menos impacto y RPE objetivo menor.',
    fuentes,
    ...(lineasFuentes ? { fuentesTexto: lineasFuentes } : {}),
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
