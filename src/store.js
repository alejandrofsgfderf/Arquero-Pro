// ============================================================
// ARQUERO PRO — Almacenamiento central (localStorage, sin servidor)
// Los datos viven SOLO en este navegador. No hay sincronización
// automática entre dispositivos: usa el módulo de respaldo.
// ============================================================

export const CLAVE_V2 = 'arqueroProV2'

// Claves usadas por la versión 1 de la aplicación (para migración).
export const CLAVES_V1 = [
  'arqueroProPerfil',
  'arqueroProCalendario',
  'arqueroProPlanMensual',
  'arqueroProEntrenamientos',
  'arqueroProSesionesGimnasio',
  'arqueroProRutinasIA',
]

export const TIPOS_ACTIVIDAD = [
  'Fútbol',
  'Arquero',
  'Gimnasio',
  'Partido',
  'Recuperación',
  'Descanso',
]

export const ESTADOS_ACTIVIDAD = ['Programada', 'Realizada', 'Cancelada']

export const OBJETIVOS_EJERCICIO = [
  'Fuerza',
  'Fuerza máxima',
  'Potencia',
  'Velocidad',
  'Saltabilidad',
  'Estabilidad',
  'Recuperación',
  'Movilidad',
  'Técnica',
]

export const uid = () =>
  (globalThis.crypto?.randomUUID?.() ??
    `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`)

export function hoy() {
  const d = new Date()
  const mes = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mes}-${dia}`
}

export function estadoInicial() {
  return {
    version: 2,
    perfil: {
      nombre: 'Freddy Alejandro',
      posicion: 'Arquero',
      edad: '',
      estatura: '',
      peso: '',
      experienciaFutbol: '',
      experienciaGimnasio: '',
      objetivos: 'Mejorar fuerza, potencia explosiva y rendimiento como guardameta',
      lesiones: '',
      equipamiento: '',
      disponibilidad: '',
      // Antecedente médico estructurado (no se asume nada: lo confirma el usuario).
      antecedentes: '',
      toleranciaHombro: '',
      restriccionesMedicas: '',
      autorizacionMedica: '',
    },
    calendario: [],
    futbol: [],
    gimnasio: [],
    plan: {
      inicio: '',
      etapa: '',
      objetivoGeneral: '',
      semanas: [1, 2, 3, 4].map(n => ({
        n,
        objetivo: '',
        enfoque: '',
        sesionesGimnasio: '',
        sesionesFutbol: '',
        notas: '',
      })),
      actualizado: '',
    },
    propuestas: [],
    chat: [],
    biblioteca: [],
    ajustes: {
      proxyUrl: '',
      modelo: 'gemini-3.8-flash',
    },
  }
}

// ------------------------------------------------------------
// Migración desde la versión 1 (claves individuales)
// ------------------------------------------------------------
function leerV1() {
  const leido = {}
  for (const clave of CLAVES_V1) {
    try {
      const texto = localStorage.getItem(clave)
      if (texto) leido[clave] = JSON.parse(texto)
    } catch {
      /* clave corrupta: se ignora */
    }
  }
  return leido
}

function migrarDesdeV1(datos, fuenteV1 = null) {
  const base = estadoInicial()
  const v1 = fuenteV1 || leerV1()

  const perfil = { ...base.perfil, ...v1.arqueroProPerfil }
  // La v1 no distinguía fútbol/gimnasio en el perfil.
  if (perfil.futbol && !perfil.experienciaFutbol) {
    perfil.experienciaFutbol = perfil.futbol
    delete perfil.futbol
  }
  if (perfil.gimnasio && !perfil.experienciaGimnasio) {
    perfil.experienciaGimnasio = perfil.gimnasio
    delete perfil.gimnasio
  }

  const calendario = Array.isArray(v1.arqueroProCalendario)
    ? v1.arqueroProCalendario.map(a => normalizarEvento(a))
    : []

  // Sesiones de gimnasio v1 → v2
  const gimnasio = Array.isArray(v1.arqueroProSesionesGimnasio)
    ? v1.arqueroProSesionesGimnasio.map(s => normalizarSesionGimnasio(s))
    : []

  // Entrenamientos sueltos v1 → se conservan como registros históricos
  // en gimnasio si tienen fecha y ejercicio.
  const historicos = Array.isArray(v1.arqueroProEntrenamientos)
    ? v1.arqueroProEntrenamientos
        .filter(e => e && e.fecha && e.ejercicio)
        .map(e => ({
          id: e.id || uid(),
          fecha: e.fecha,
          nombre: e.ejercicio,
          origen: 'v1',
          ejercicios: [
            {
              id: uid(),
              nombre: e.ejercicio,
              objetivo: 'Fuerza',
              series: [
                {
                  id: uid(),
                  peso: Number(e.peso) || 0,
                  repeticiones: Number(e.repeticiones) || 0,
                },
              ],
            },
          ],
          observaciones: `Registro importado desde la versión 1 (RPE ${e.esfuerzo ?? '—'})`,
        }))
    : []

  const planV1 = Array.isArray(v1.arqueroProPlanMensual)
    ? v1.arqueroProPlanMensual
    : []

  const propuestas = Array.isArray(v1.arqueroProRutinasIA)
    ? v1.arqueroProRutinasIA.map(r => ({
        id: r.id || uid(),
        tipo: 'rutina_gimnasio',
        nombre: r.nombre || 'Propuesta importada',
        creada: r.creada || new Date().toISOString(),
        estado:
          r.estado === 'Aprobada'
            ? 'aprobada'
            : r.estado === 'Realizada'
              ? 'realizada'
              : r.estado === 'Rechazada'
                ? 'rechazada'
                : 'pendiente',
        fuente: 'importada',
        datos: { sesiones: Array.isArray(r.sesiones) ? r.sesiones : [] },
        justificacion: '',
      }))
    : []

  const plan = {
    ...base.plan,
    semanas: base.plan.semanas.map(semana => {
      const guardada = planV1.find(p => Number(p.semana) === semana.n)
      return {
        ...semana,
        objetivo: guardada?.objetivo || '',
        notas: guardada?.sesiones || '',
      }
    }),
  }

  return {
    ...datos,
    perfil,
    calendario,
    gimnasio: [...gimnasio, ...historicos],
    plan,
    propuestas,
  }
}

function normalizarEvento(a) {
  const tipo = TIPOS_ACTIVIDAD.includes(a.tipo) ? a.tipo : a.tipo || 'Fútbol'
  const estado = ESTADOS_ACTIVIDAD.includes(a.estado)
    ? a.estado
    : a.estado === 'Realizada'
      ? 'Realizada'
      : 'Programada'
  return {
    id: a.id || uid(),
    fecha: a.fecha || hoy(),
    tipo,
    titulo: a.titulo || a.tipo || 'Actividad',
    duracion: Number(a.duracion) || 0,
    intensidad: a.intensidad || '',
    rpe: Number.isInteger(a.rpe) ? a.rpe : null,
    estado,
    notas: a.notas || '',
  }
}

function normalizarSesionGimnasio(s) {
  return {
    id: s.id || uid(),
    fecha: s.fecha || hoy(),
    nombre: s.nombre || 'Sesión de gimnasio',
    ejercicios: (Array.isArray(s.ejercicios) ? s.ejercicios : []).map(e => ({
      id: e.id || uid(),
      nombre: e.nombre || 'Ejercicio',
      objetivo: e.objetivo || 'Fuerza',
      series: (Array.isArray(e.series) ? e.series : [{}]).map(se => ({
        id: se.id || uid(),
        peso: Number(se.peso) || 0,
        repeticiones: Number(se.repeticiones) || 0,
        segundos: Number(se.segundos) || 0,
      })),
      descanso: Number(e.descanso) || 0,
      rpe: Number.isInteger(e.rpe) ? e.rpe : null,
      notas: e.notas || '',
    })),
    observaciones: s.observaciones || '',
  }
}

// ------------------------------------------------------------
// Carga / guardado
// ------------------------------------------------------------
let cache = null
const oyentes = new Set()

export function cargarDatos() {
  if (cache) return cache
  let datos = null
  try {
    const texto = localStorage.getItem(CLAVE_V2)
    if (texto) datos = JSON.parse(texto)
  } catch {
    datos = null
  }

  const v1Presente = CLAVES_V1.some(k => {
    try {
      return localStorage.getItem(k) != null
    } catch {
      return false
    }
  })

  if (!datos || typeof datos !== 'object') {
    datos = migrarDesdeV1(estadoInicial())
  } else if (v1Presente && !datos.migradoDesdeV1) {
    // Complementa con lo que haya en claves v1 sin pisar datos v2.
    const migrado = migrarDesdeV1(datos)
    datos = { ...migrado, ...datos, migradoDesdeV1: true }
  }

  datos = { ...estadoInicial(), ...datos, version: 2 }
  datos.perfil = { ...estadoInicial().perfil, ...datos.perfil }
  datos.ajustes = { ...estadoInicial().ajustes, ...datos.ajustes }
  cache = datos
  guardarDatos(datos, { silencioso: true })
  return cache
}

export function guardarDatos(datos, { silencioso = false } = {}) {
  cache = { ...datos, version: 2 }
  try {
    localStorage.setItem(CLAVE_V2, JSON.stringify(cache))
  } catch {
    if (!silencioso) {
      throw new Error(
        'No se pudo guardar: el almacenamiento del navegador está lleno o bloqueado. Exporta un respaldo.',
      )
    }
  }
  if (!silencioso) {
    for (const fn of oyentes) fn(cache)
  }
  return cache
}

export function suscribir(fn) {
  oyentes.add(fn)
  return () => oyentes.delete(fn)
}

export function getDatos() {
  return cargarDatos()
}

/** Solo para pruebas: olvida la caché en memoria. */
export function __reiniciarCache() {
  cache = null
}

export function actualizar(parcial) {
  const actuales = cargarDatos()
  const nuevos =
    typeof parcial === 'function' ? parcial(actuales) : { ...actuales, ...parcial }
  return guardarDatos(nuevos)
}

// ------------------------------------------------------------
// Respaldo: exportar / importar (compatible con versión 1)
// ------------------------------------------------------------
export function exportarRespaldo() {
  const datos = cargarDatos()
  return {
    aplicacion: 'ARQUERO PRO',
    version: 2,
    fecha: new Date().toISOString(),
    datos,
  }
}

export function validarRespaldo(respaldo) {
  if (!respaldo || typeof respaldo !== 'object') {
    throw new Error('El archivo no contiene un respaldo válido.')
  }
  if (respaldo.aplicacion !== 'ARQUERO PRO') {
    throw new Error('Este archivo no es un respaldo de ARQUERO PRO.')
  }
  if (respaldo.version === 2) {
    const d = respaldo.datos
    if (!d || typeof d !== 'object' || Array.isArray(d)) {
      throw new Error('Estructura del respaldo no válida.')
    }
    const campos = ['perfil', 'calendario', 'gimnasio', 'plan', 'propuestas']
    for (const c of campos) {
      if (d[c] === undefined) throw new Error(`El respaldo no incluye "${c}".`)
    }
    if (!Array.isArray(d.calendario) || !Array.isArray(d.gimnasio)) {
      throw new Error('Listas del respaldo corruptas.')
    }
    if (!d.perfil || typeof d.perfil !== 'object') {
      throw new Error('Perfil del respaldo no válido.')
    }
    return true
  }
  if (respaldo.version === 1) {
    const d = respaldo.datos
    if (!d || typeof d !== 'object') throw new Error('Estructura no válida.')
    if (!d.arqueroProPerfil || typeof d.arqueroProPerfil !== 'object') {
      throw new Error('Respaldo v1 sin perfil.')
    }
    if (!Array.isArray(d.arqueroProCalendario)) {
      throw new Error('Respaldo v1 sin calendario.')
    }
    return true
  }
  throw new Error(`Versión de respaldo no soportada: ${respaldo.version}`)
}

export function importarRespaldo(respaldo) {
  validarRespaldo(respaldo)
  if (respaldo.version === 1) {
    const datos = migrarDesdeV1({ ...estadoInicial(), migradoDesdeV1: true }, respaldo.datos)
    return guardarDatos({ ...datos, migradoDesdeV1: true })
  }
  const datos = {
    ...estadoInicial(),
    ...respaldo.datos,
    version: 2,
    migradoDesdeV1: true,
  }
  datos.perfil = { ...estadoInicial().perfil, ...datos.perfil }
  datos.ajustes = { ...estadoInicial().ajustes, ...datos.ajustes }
  return guardarDatos(datos)
}

// ------------------------------------------------------------
// Operaciones rápidas sobre colecciones
// ------------------------------------------------------------
export function agregar(coleccion, registro) {
  const item = { id: uid(), ...registro }
  return actualizar(d => ({
    ...d,
    [coleccion]: [item, ...(Array.isArray(d[coleccion]) ? d[coleccion] : [])],
  }))
}

export function actualizarItem(coleccion, id, cambios) {
  return actualizar(d => ({
    ...d,
    [coleccion]: (d[coleccion] || []).map(item =>
      item.id === id ? { ...item, ...cambios } : item,
    ),
  }))
}

export function eliminarItem(coleccion, id) {
  return actualizar(d => ({
    ...d,
    [coleccion]: (d[coleccion] || []).filter(item => item.id !== id),
  }))
}
