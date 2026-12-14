// ============================================================
// ARQUERO PRO — Estadísticas y control de cargas.
// TODOS los cálculos se derivan exclusivamente de registros
// reales. Si no hay datos, se indica explícitamente.
// ============================================================

import { hoy } from './store.js'

export function fechaATimestamp(fecha) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha || '')) return null
  const t = Date.parse(`${fecha}T12:00:00`)
  return Number.isNaN(t) ? null : t
}

export function aDiaISO(timestamp) {
  const d = new Date(timestamp)
  const mes = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mes}-${dia}`
}

/** Lunes de la semana ISO de una fecha ISO. */
export function lunesDe(fechaISO) {
  const t = fechaATimestamp(fechaISO)
  if (t == null) return null
  const d = new Date(t)
  const dia = d.getDay() // 0 dom .. 6 sáb
  const delta = dia === 0 ? -6 : 1 - dia
  d.setDate(d.getDate() + delta)
  return aDiaISO(d.getTime())
}

export function sumar(lista, fn) {
  return lista.reduce((total, item) => total + (Number(fn(item)) || 0), 0)
}

// ------------------------------------------------------------
// Sesiones y volumen
// ------------------------------------------------------------
export function resumenSesiones(datos) {
  const futbolRealizadas = datos.futbol.filter(s => s.estado !== 'Cancelada')
  const gimnasioRealizadas = datos.gimnasio
  const eventos = datos.calendario
  const realizados = eventos.filter(e => e.estado === 'Realizada')
  const programados = eventos.filter(e => e.estado === 'Programada')

  const volumenKg = sumar(gimnasioRealizadas, s =>
    sumar(s.ejercicios || [], e => sumar(e.series || [], se => (se.peso || 0) * (se.repeticiones || 0))),
  )

  const minutosFutbol = sumar(futbolRealizadas, s => s.duracion || 0)
  const minutosGimnasio = sumar(gimnasioRealizadas, s =>
    sumar(s.ejercicios || [], () => 0),
  )
  // Duración del gimnasio: se estima solo si el usuario guardó duración.
  const minutosGimnasioReg = sumar(gimnasioRealizadas, s => s.duracion || 0)

  return {
    eventosRealizados: realizados.length,
    eventosProgramados: programados.length,
    eventosCancelados: eventos.filter(e => e.estado === 'Cancelada').length,
    sesionesFutbol: futbolRealizadas.length,
    sesionesGimnasio: gimnasioRealizadas.length,
    volumenKg,
    minutosFutbol,
    minutosGimnasio: minutosGimnasioReg,
    minutosGimnasioCalculado: minutosGimnasio,
    hayDatos:
      eventos.length > 0 ||
      datos.futbol.length > 0 ||
      datos.gimnasio.length > 0,
  }
}

// ------------------------------------------------------------
// Carga semanal (duración × RPE) — solo con registros válidos
// ------------------------------------------------------------
export function cargaDeEvento(evento) {
  const rpe = Number(evento.rpe)
  const dur = Number(evento.duracion)
  if (!Number.isFinite(rpe) || rpe < 1 || rpe > 10) return 0
  if (!Number.isFinite(dur) || dur <= 0) return 0
  if (evento.tipo === 'Descanso') return 0
  return rpe * dur
}

/** Cargas por semana (lunes) de las últimas `semanas` semanas. */
export function cargasPorSemana(datos, semanas = 8) {
  const porSemana = new Map()
  const registrar = (fechaISO, carga, tipo) => {
    const lunes = lunesDe(fechaISO)
    if (!lunes) return
    if (!porSemana.has(lunes)) {
      porSemana.set(lunes, {
        lunes,
        carga: 0,
        futbol: 0,
        gimnasio: 0,
        otros: 0,
        sesiones: 0,
      })
    }
    const fila = porSemana.get(lunes)
    fila.carga += carga
    if (carga > 0) fila.sesiones += 1
    if (tipo === 'Fútbol' || tipo === 'Partido' || tipo === 'Arquero') fila.futbol += carga
    else if (tipo === 'Gimnasio') fila.gimnasio += carga
    else fila.otros += carga
  }

  for (const e of datos.calendario) {
    if (e.estado !== 'Realizada') continue
    registrar(e.fecha, cargaDeEvento(e), e.tipo)
  }
  // Sesiones de gimnasio con RPE y duración también cuentan.
  for (const s of datos.gimnasio) {
    if (s.rpe && s.duracion) registrar(s.fecha, Number(s.rpe) * Number(s.duracion), 'Gimnasio')
  }

  // Rellena las semanas vacías hasta completar el rango.
  const lunesActual = lunesDe(hoy())
  const resultado = []
  if (lunesActual) {
    for (let i = semanas - 1; i >= 0; i--) {
      const d = new Date(`${lunesActual}T12:00:00`)
      d.setDate(d.getDate() - i * 7)
      const iso = aDiaISO(d.getTime())
      resultado.push(
        porSemana.get(iso) || {
          lunes: iso,
          carga: 0,
          futbol: 0,
          gimnasio: 0,
          otros: 0,
          sesiones: 0,
        },
      )
    }
  }
  return resultado
}

/**
 * Ratio de carga aguda/crónica (ACWR) simple:
 * carga de los últimos 7 días / promedio de las últimas 4 semanas (ventana de 28 días).
 * Devuelve null si no hay registros suficientes.
 */
export function acwr(datos) {
  const semanas = cargasPorSemana(datos, 4)
  if (semanas.length < 4) return null
  // Se necesitan al menos 3 semanas con carga real para que el ratio sea significativo.
  const semanasConCarga = semanas.filter(s => s.carga > 0).length
  if (semanasConCarga < 3) return null
  const cargaAguda = semanas[semanas.length - 1].carga
  const cargaCrónica = sumar(semanas, s => s.carga) / semanas.length
  if (cargaCrónica <= 0) return null
  return {
    ratio: Number((cargaAguda / cargaCrónica).toFixed(2)),
    aguda: cargaAguda,
    cronica: Math.round(cargaCrónica),
  }
}

/** Alertas de recuperación derivadas de registros reales. */
export function alertasRecuperacion(datos) {
  const alertas = []
  const semanas = cargasPorSemana(datos, 4)
  const ultima = semanas[semanas.length - 1]

  const conCarga = datos.calendario.filter(
    e => e.estado === 'Realizada' && cargaDeEvento(e) > 0,
  )
  const porFecha = [...conCarga].sort((a, b) => (a.fecha < b.fecha ? 1 : -1))

  if (porFecha.length > 0) {
    const ultimaActividad = porFecha[0]
    const dias = diasDesde(ultimaActividad.fecha)
    if (dias === 0 && porFecha.filter(e => e.fecha === ultimaActividad.fecha).length >= 2) {
      alertas.push({
        nivel: 'aviso',
        texto: 'Dos sesiones con carga el mismo día: prioriza descanso y nutrición.',
      })
    }
    if (dias >= 4 && ultima.carga > 0) {
      alertas.push({
        nivel: 'info',
        texto: `Última sesión con carga hace ${dias} días: retoma de forma progresiva.`,
      })
    }
  }

  // Sesiones intensas (RPE ≥ 8) en días consecutivos
  const intensas = porFecha.filter(e => Number(e.rpe) >= 8)
  for (let i = 0; i < intensas.length - 1; i++) {
    const d1 = fechaATimestamp(intensas[i].fecha)
    const d2 = fechaATimestamp(intensas[i + 1].fecha)
    if (d1 != null && d2 != null && Math.abs(d1 - d2) <= 86400000) {
      alertas.push({
        nivel: 'peligro',
        texto: `Sesiones con RPE ≥ 8 en días consecutivos (${intensas[i].fecha} y ${intensas[i + 1].fecha}).`,
      })
      break
    }
  }

  const r = acwr(datos)
  if (r) {
    if (r.ratio > 1.5) {
      alertas.push({
        nivel: 'peligro',
        texto: `Carga aguda muy superior a la crónica (ratio ${r.ratio}). Considera una descarga.`,
      })
    } else if (r.ratio > 1.3) {
      alertas.push({
        nivel: 'aviso',
        texto: `Ratio de carga ${r.ratio}: vigila la recuperación esta semana.`,
      })
    } else if (r.ratio < 0.8 && r.cronica > 0) {
      alertas.push({
        nivel: 'info',
        texto: `Carga por debajo de lo habitual (ratio ${r.ratio}): posible pérdida de estímulo.`,
      })
    }
  }

  if (!alertas.length && !conCarga.length) {
    alertas.push({
      nivel: 'info',
      texto: 'Sin registros de carga suficientes para generar alertas.',
    })
  }
  return alertas
}

export function diasDesde(fechaISO) {
  const t = fechaATimestamp(fechaISO)
  if (t == null) return null
  const hoyT = fechaATimestamp(hoy())
  return Math.max(0, Math.round((hoyT - t) / 86400000))
}

// ------------------------------------------------------------
// Cumplimiento del plan / distribución
// ------------------------------------------------------------
export function cumplimiento(datos) {
  const programados = datos.calendario.filter(e => e.estado === 'Programada').length
  const realizados = datos.calendario.filter(e => e.estado === 'Realizada').length
  const cancelados = datos.calendario.filter(e => e.estado === 'Cancelada').length
  const total = programados + realizados + cancelados
  if (total === 0) return { total: 0, porcentaje: null }
  return {
    total,
    programados,
    realizados,
    cancelados,
    porcentaje: Math.round((realizados / total) * 100),
  }
}

export function distribucionPorTipo(datos) {
  const mapa = new Map()
  for (const e of datos.calendario) {
    if (e.estado !== 'Realizada') continue
    mapa.set(e.tipo, (mapa.get(e.tipo) || 0) + (cargaDeEvento(e) || 1))
  }
  return [...mapa.entries()]
    .map(([tipo, valor]) => ({ tipo, valor }))
    .sort((a, b) => b.valor - a.valor)
}

/** Evolución de cargas: serie lista para gráfico. */
export function evolucionCargas(datos, semanas = 8) {
  return cargasPorSemana(datos, semanas).map(s => ({
    etiqueta: etiquetaSemana(s.lunes),
    carga: s.carga,
    futbol: s.futbol,
    gimnasio: s.gimnasio,
    sesiones: s.sesiones,
  }))
}

export function etiquetaSemana(lunesISO) {
  const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
  const t = fechaATimestamp(lunesISO)
  if (t == null) return ''
  const d = new Date(t)
  return `${d.getDate()} ${meses[d.getMonth()]}`
}

/**
 * Progreso por ejercicio: último peso registrado por nombre
 * (solo pesos que el usuario escribió realmente).
 */
export function progresoEjercicios(datos) {
  const mapa = new Map()
  for (const sesion of [...datos.gimnasio].sort((a, b) =>
    (a.fecha || '').localeCompare(b.fecha || ''),
  )) {
    for (const ej of sesion.ejercicios || []) {
      const nombre = (ej.nombre || '').trim().toLowerCase()
      if (!nombre) continue
      const pesos = (ej.series || [])
        .map(s => Number(s.peso))
        .filter(p => Number.isFinite(p) && p > 0)
      if (!pesos.length) continue
      const maxPeso = Math.max(...pesos)
      const fila = mapa.get(nombre) || { nombre: ej.nombre, peso: 0, fecha: '', registros: 0 }
      fila.peso = maxPeso
      fila.fecha = sesion.fecha
      fila.registros += 1
      mapa.set(nombre, fila)
    }
  }
  return [...mapa.values()].sort((a, b) => b.peso - a.peso)
}

/** Pesos previamente registrados por ejercicio (para no inventar pesos). */
export function pesosRegistrados(datos) {
  const mapa = new Map()
  for (const ej of progresoEjercicios(datos)) {
    mapa.set(ej.nombre.trim().toLowerCase(), ej.peso)
  }
  return mapa
}

/** Próximas actividades (estado Programada, desde hoy). */
export function proximasActividades(datos, limite = 5) {
  const h = hoy()
  return datos.calendario
    .filter(e => e.estado === 'Programada' && e.fecha >= h)
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .slice(0, limite)
}

/** Estado del mesociclo (4 semanas) a partir de la fecha de inicio. */
export function estadoMesociclo(datos) {
  const inicio = datos.plan?.inicio
  if (!inicio || !fechaATimestamp(inicio)) {
    return { activo: false, mensaje: 'Sin fecha de inicio definida' }
  }
  const t0 = fechaATimestamp(inicio)
  const th = fechaATimestamp(hoy())
  const dia = Math.floor((th - t0) / 86400000) + 1
  if (dia < 1) {
    return { activo: false, mensaje: `Comienza en ${-dia + 1} días`, semana: 0, dia }
  }
  if (dia > 28) {
    return { activo: false, mensaje: `Mesociclo finalizado (hace ${dia - 28} días)`, semana: 5, dia }
  }
  const semana = Math.min(4, Math.ceil(dia / 7))
  return {
    activo: true,
    semana,
    dia,
    mensaje: `Semana ${semana} de 4 · día ${dia}`,
    restantes: 28 - dia,
  }
}

/** RPE promedio de sesiones de fútbol y gimnasio registradas. */
export function rpePromedio(datos) {
  const valores = [
    ...datos.futbol.map(s => s.rpe),
    ...datos.gimnasio.map(s => s.rpe),
    ...datos.calendario.map(e => e.rpe),
  ].filter(v => Number.isInteger(v) && v >= 1 && v <= 10)
  if (!valores.length) return null
  return Number((sumar(valores, v => v) / valores.length).toFixed(1))
}
