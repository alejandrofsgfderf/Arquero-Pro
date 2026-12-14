// Pruebas de estadísticas y control de cargas: solo datos reales.
import { beforeEach, describe, expect, it } from 'vitest'
import {
  resumenSesiones,
  cargasPorSemana,
  acwr,
  cumplimiento,
  distribucionPorTipo,
  progresoEjercicios,
  rpePromedio,
  estadoMesociclo,
  proximasActividades,
  lunesDe,
  alertasRecuperacion,
} from '../src/stats.js'
import { cargarDatos, estadoInicial, __reiniciarCache } from '../src/store.js'
import { afterEach, vi } from 'vitest'

// ------------------------------------------------------------------
// Fecha fija: "hoy" es SIEMPRE el domingo 13/12/2026. Las pruebas de
// semanas dependían del día real de ejecución (pasaban el domingo y
// fallaban el lunes), lo que rompía el despliegue automático.
// ------------------------------------------------------------------
const HOY_FIJO = new Date('2026-12-13T12:00:00')

function aISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function fechaHace(dias) {
  const d = new Date(HOY_FIJO)
  d.setDate(d.getDate() - dias)
  return aISO(d)
}

// Fecha situada en la semana ISO indicada (0 = semana actual, 1 = anterior…)
// y en un día concreto (0 = lunes … 6 = domingo). Así las pruebas de
// semanas no dependen del día real en que se ejecuten.
function fechaEnSemana(semanasAtras, diaDesdeLunes) {
  const lunes = lunesDe(aISO(HOY_FIJO))
  const d = new Date(`${lunes}T12:00:00`)
  d.setDate(d.getDate() - semanasAtras * 7 + diaDesdeLunes)
  return aISO(d)
}

describe('estadísticas', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(HOY_FIJO)
    localStorage.clear()
    __reiniciarCache()
    cargarDatos()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('sin registros no inventa cifras', () => {
    const datos = cargarDatos()
    const r = resumenSesiones(datos)
    expect(r.hayDatos).toBe(false)
    expect(r.sesionesFutbol).toBe(0)
    expect(cumplimiento(datos).porcentaje).toBeNull()
    expect(rpePromedio(datos)).toBeNull()
    expect(acwr(datos)).toBeNull()
  })

  it('calcula el lunes de la semana correctamente', () => {
    // 2026-12-13 es un domingo → lunes 2026-12-07
    expect(lunesDe('2026-12-13')).toBe('2026-12-07')
    expect(lunesDe('2026-12-07')).toBe('2026-12-07')
    expect(lunesDe('2026-12-08')).toBe('2026-12-07')
    expect(lunesDe('no-es-fecha')).toBeNull()
  })

  it('agrupa cargas por semana (duración × RPE) solo de realizadas', () => {
    const datos = {
      ...estadoInicial(),
      calendario: [
        { id: '1', fecha: fechaEnSemana(0, 0), tipo: 'Fútbol', titulo: 'Entreno', duracion: 90, rpe: 7, estado: 'Realizada' },
        { id: '2', fecha: fechaEnSemana(0, 1), tipo: 'Gimnasio', titulo: 'Fuerza', duracion: 60, rpe: 8, estado: 'Realizada' },
        { id: '3', fecha: fechaEnSemana(0, 2), tipo: 'Fútbol', titulo: 'Programada', duracion: 90, rpe: 7, estado: 'Programada' },
        { id: '4', fecha: fechaEnSemana(0, 3), tipo: 'Fútbol', titulo: 'Sin RPE', duracion: 90, rpe: null, estado: 'Realizada' },
      ],
    }
    const semanas = cargasPorSemana(datos, 4)
    const total = semanas.reduce((t, s) => t + s.carga, 0)
    expect(total).toBe(90 * 7 + 60 * 8) // 630 + 480 = 1110
    expect(semanas[semanas.length - 1].sesiones).toBe(2)
  })

  it('ACWR devuelve null si no hay 4 semanas de datos', () => {
    const datos = {
      ...estadoInicial(),
      calendario: [
        { id: '1', fecha: fechaHace(1), tipo: 'Fútbol', titulo: 'x', duracion: 60, rpe: 6, estado: 'Realizada' },
      ],
    }
    expect(acwr(datos)).toBeNull()
  })

  it('ACWR calcula ratio con historial suficiente', () => {
    // 4 semanas ISO completas: la actual y las 3 anteriores (lunes→domingo).
    const calendario = []
    for (let semana = 0; semana < 4; semana++) {
      for (let d = 0; d < 7; d++) {
        calendario.push({
          id: `${semana}-${d}`,
          fecha: fechaEnSemana(semana, d),
          tipo: 'Fútbol',
          titulo: 'Entreno',
          duracion: 60,
          rpe: 6,
          estado: 'Realizada',
        })
      }
    }
    const r = acwr({ ...estadoInicial(), calendario })
    expect(r).not.toBeNull()
    expect(r.ratio).toBeGreaterThan(0)
    // 7 sesiones/semana × 60 min × RPE 6 = 2520 puntos por semana
    expect(r.cronica).toBe(2520)
  })

  it('cumplimiento cuenta estados del calendario', () => {
    const datos = {
      ...estadoInicial(),
      calendario: [
        { id: '1', fecha: '2026-12-01', tipo: 'Fútbol', titulo: 'a', estado: 'Realizada' },
        { id: '2', fecha: '2026-12-02', tipo: 'Fútbol', titulo: 'b', estado: 'Realizada' },
        { id: '3', fecha: '2026-12-03', tipo: 'Gimnasio', titulo: 'c', estado: 'Programada' },
        { id: '4', fecha: '2026-12-04', tipo: 'Gimnasio', titulo: 'd', estado: 'Cancelada' },
      ],
    }
    const c = cumplimiento(datos)
    expect(c.total).toBe(4)
    expect(c.realizados).toBe(2)
    expect(c.porcentaje).toBe(50)
  })

  it('distribución por tipo usa solo realizadas', () => {
    const datos = {
      ...estadoInicial(),
      calendario: [
        { id: '1', fecha: '2026-12-01', tipo: 'Fútbol', titulo: 'a', duracion: 60, rpe: 7, estado: 'Realizada' },
        { id: '2', fecha: '2026-12-02', tipo: 'Fútbol', titulo: 'b', duracion: 60, rpe: 7, estado: 'Realizada' },
        { id: '3', fecha: '2026-12-03', tipo: 'Gimnasio', titulo: 'c', duracion: 60, rpe: 7, estado: 'Programada' },
      ],
    }
    const dist = distribucionPorTipo(datos)
    expect(dist).toHaveLength(1)
    expect(dist[0].tipo).toBe('Fútbol')
    expect(dist[0].valor).toBe(840)
  })

  it('progreso de ejercicios toma el último peso registrado', () => {
    const datos = {
      ...estadoInicial(),
      gimnasio: [
        {
          id: 'g1',
          fecha: '2026-12-01',
          nombre: 'S1',
          ejercicios: [{ id: 'e1', nombre: 'Sentadilla', objetivo: 'Fuerza', series: [{ peso: 50, repeticiones: 8 }] }],
        },
        {
          id: 'g2',
          fecha: '2026-12-08',
          nombre: 'S2',
          ejercicios: [{ id: 'e2', nombre: 'Sentadilla', objetivo: 'Fuerza', series: [{ peso: 55, repeticiones: 6 }] }],
        },
      ],
    }
    const progreso = progresoEjercicios(datos)
    expect(progreso).toHaveLength(1)
    expect(progreso[0].peso).toBe(55)
    expect(progreso[0].fecha).toBe('2026-12-08')
  })

  it('RPE promedio solo con enteros 1–10', () => {
    const datos = {
      ...estadoInicial(),
      futbol: [
        { id: 'f1', fecha: '2026-12-01', tipo: 'Entrenamiento', duracion: 90, rpe: 8 },
        { id: 'f2', fecha: '2026-12-03', tipo: 'Entrenamiento', duracion: 90, rpe: 6 },
        { id: 'f3', fecha: '2026-12-05', tipo: 'Entrenamiento', duracion: 90, rpe: 99 },
      ],
    }
    expect(rpePromedio(datos)).toBe(7)
  })

  it('estado del mesociclo con y sin fecha de inicio', () => {
    expect(estadoMesociclo(estadoInicial()).activo).toBe(false)

    const inicio = fechaHace(8) // semana 2
    const estado = estadoMesociclo({ ...estadoInicial(), plan: { ...estadoInicial().plan, inicio } })
    expect(estado.activo).toBe(true)
    expect(estado.semana).toBe(2)
    expect(estado.mensaje).toContain('Semana 2')
  })

  it('próximas actividades excluye pasadas y canceladas', () => {
    const datos = {
      ...estadoInicial(),
      calendario: [
        { id: '1', fecha: fechaHace(2), tipo: 'Fútbol', titulo: 'pasada', estado: 'Programada' },
        { id: '2', fecha: fechaHace(-2), tipo: 'Gimnasio', titulo: 'futura', estado: 'Programada' },
        { id: '3', fecha: fechaHace(-3), tipo: 'Gimnasio', titulo: 'cancelada', estado: 'Cancelada' },
      ],
    }
    const prox = proximasActividades(datos)
    expect(prox).toHaveLength(1)
    expect(prox[0].titulo).toBe('futura')
  })

  it('alertas de recuperación detectan RPE alto consecutivo', () => {
    const datos = {
      ...estadoInicial(),
      calendario: [
        { id: '1', fecha: fechaHace(1), tipo: 'Fútbol', titulo: 'a', duracion: 90, rpe: 9, estado: 'Realizada' },
        { id: '2', fecha: fechaHace(0), tipo: 'Gimnasio', titulo: 'b', duracion: 60, rpe: 8, estado: 'Realizada' },
      ],
    }
    const alertas = alertasRecuperacion(datos)
    expect(alertas.some(a => a.nivel === 'peligro')).toBe(true)
  })
})
