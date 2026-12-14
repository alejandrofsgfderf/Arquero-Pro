// Pruebas de propuestas: validación estricta, pesos no inventados,
// flujo de aprobación e integración al plan/calendario.
import { beforeEach, describe, expect, it } from 'vitest'
import {
  validarPropuesta,
  guardarPropuesta,
  cambiarEstadoPropuesta,
  integrarPropuesta,
  borradorLocal,
} from '../src/planning.js'
import { cargarDatos, __reiniciarCache } from '../src/store.js'

function datosConPesoRegistrado() {
  const datos = cargarDatos()
  return {
    ...datos,
    gimnasio: [
      {
        id: 'g1',
        fecha: '2026-12-01',
        nombre: 'Sesión',
        ejercicios: [
          {
            id: 'e1',
            nombre: 'Sentadilla',
            objetivo: 'Fuerza',
            series: [{ id: 's1', peso: 60, repeticiones: 8 }],
          },
        ],
      },
    ],
  }
}

const sesionValida = fecha => ({
  fecha,
  tipo: 'Gimnasio',
  nombre: 'Fuerza',
  duracion: 60,
  ejercicios: [
    { nombre: 'Sentadilla', objetivo: 'Fuerza', series: 3, repeticiones: 8, pesoKg: null },
  ],
})

describe('validación de propuestas', () => {
  beforeEach(() => {
    localStorage.clear()
    __reiniciarCache()
    cargarDatos()
  })

  it('acepta una propuesta válida sin pesos', () => {
    const datos = cargarDatos()
    const r = validarPropuesta(
      { tipo: 'rutina_gimnasio', nombre: 'Bloque fuerza', sesiones: [sesionValida('2026-12-15')] },
      datos,
    )
    expect(r.ok).toBe(true)
  })

  it('rechaza propuestas sin nombre o sin sesiones', () => {
    const datos = cargarDatos()
    expect(validarPropuesta({ tipo: 'rutina_gimnasio', nombre: '', sesiones: [sesionValida('2026-12-15')] }, datos).ok).toBe(false)
    expect(validarPropuesta({ tipo: 'rutina_gimnasio', nombre: 'X', sesiones: [] }, datos).ok).toBe(false)
  })

  it('rechaza ejercicios sin repeticiones ni segundos', () => {
    const datos = cargarDatos()
    const r = validarPropuesta(
      {
        tipo: 'rutina_gimnasio',
        nombre: 'Plan',
        sesiones: [
          { fecha: '2026-12-15', tipo: 'Gimnasio', ejercicios: [{ nombre: 'Plancha', series: 3 }] },
        ],
      },
      datos,
    )
    expect(r.ok).toBe(false)
    expect(r.error).toMatch(/repeticiones ni segundos/)
  })

  it('acepta trabajos por segundos (isometrías, plancas)', () => {
    const datos = cargarDatos()
    const r = validarPropuesta(
      {
        tipo: 'rutina_gimnasio',
        nombre: 'Plan',
        sesiones: [
          {
            fecha: '2026-12-15',
            tipo: 'Gimnasio',
            ejercicios: [{ nombre: 'Plancha frontal', series: 3, segundos: 40 }],
          },
        ],
      },
      datos,
    )
    expect(r.ok).toBe(true)
  })

  it('neutraliza pesos que el usuario no ha registrado (no inventar pesos)', () => {
    const datos = datosConPesoRegistrado()
    const propuesta = {
      tipo: 'rutina_gimnasio',
      nombre: 'Plan con peso inventado',
      sesiones: [
        {
          fecha: '2026-12-16',
          tipo: 'Gimnasio',
          ejercicios: [{ nombre: 'Sentadilla', series: 3, repeticiones: 6, pesoKg: 180 }],
        },
      ],
    }
    const r = validarPropuesta(propuesta, datos)
    expect(r.ok).toBe(true)
    expect(propuesta.sesiones[0].ejercicios[0].pesoKg).toBeNull()
    expect(r.avisos.some(a => a.includes('no coincide con tus registros'))).toBe(true)
  })

  it('conserva pesos que sí están registrados', () => {
    const datos = datosConPesoRegistrado()
    const propuesta = {
      tipo: 'rutina_gimnasio',
      nombre: 'Plan con peso conocido',
      sesiones: [
        {
          fecha: '2026-12-16',
          tipo: 'Gimnasio',
          ejercicios: [{ nombre: 'Sentadilla', series: 3, repeticiones: 6, pesoKg: 60 }],
        },
      ],
    }
    const r = validarPropuesta(propuesta, datos)
    expect(r.ok).toBe(true)
    expect(propuesta.sesiones[0].ejercicios[0].pesoKg).toBe(60)
  })

  it('rechaza fechas inválidas', () => {
    const datos = cargarDatos()
    const r = validarPropuesta(
      { tipo: 'rutina_gimnasio', nombre: 'X', sesiones: [{ fecha: 'mañana', tipo: 'Gimnasio', ejercicios: [{ nombre: 'A', series: 1, repeticiones: 5 }] }] },
      datos,
    )
    expect(r.ok).toBe(false)
  })
})

describe('flujo de aprobación', () => {
  beforeEach(() => {
    localStorage.clear()
    __reiniciarCache()
    cargarDatos()
  })

  it('guarda propuestas como pendientes y permite aprobar/rechazar', () => {
    const datos = cargarDatos()
    const guardada = guardarPropuesta(
      { tipo: 'rutina_gimnasio', nombre: 'Bloque A', sesiones: [sesionValida('2026-12-15')] },
      datos,
    )
    expect(guardada.estado).toBe('pendiente')

    cambiarEstadoPropuesta(guardada.id, 'rechazada', 'No encaja esta semana')
    let actual = cargarDatos().propuestas.find(p => p.id === guardada.id)
    expect(actual.estado).toBe('rechazada')
    expect(actual.motivo).toBe('No encaja esta semana')

    cambiarEstadoPropuesta(guardada.id, 'pendiente')
    cambiarEstadoPropuesta(guardada.id, 'aprobada')
    actual = cargarDatos().propuestas.find(p => p.id === guardada.id)
    expect(actual.estado).toBe('aprobada')
  })

  it('NO integra nada al calendario antes de aprobar', () => {
    const datos = cargarDatos()
    guardarPropuesta(
      { tipo: 'rutina_gimnasio', nombre: 'Bloque B', sesiones: [sesionValida('2026-12-17')] },
      datos,
    )
    expect(cargarDatos().calendario).toHaveLength(0)
  })

  it('al aprobar integra sesiones al calendario como programadas', () => {
    const datos = cargarDatos()
    const p = guardarPropuesta(
      { tipo: 'rutina_gimnasio', nombre: 'Bloque C', sesiones: [sesionValida('2026-12-18')] },
      datos,
    )
    cambiarEstadoPropuesta(p.id, 'aprobada')
    integrarPropuesta(p.id, 'calendario')
    const eventos = cargarDatos().calendario
    expect(eventos).toHaveLength(1)
    expect(eventos[0].estado).toBe('Programada')
    expect(eventos[0].fecha).toBe('2026-12-18')
    expect(eventos[0].notas).toContain('aprobada')
  })

  it('integra el mesociclo aprobado en el plan mensual', () => {
    const datos = cargarDatos()
    const propuesta = {
      tipo: 'mesociclo',
      nombre: 'Mesociclo fuerza',
      inicio: '2027-01-04',
      etapa: 'Pretemporada',
      objetivoGeneral: 'Potencia de salto',
      semanas: [1, 2, 3, 4].map(n => ({ n, objetivo: `Semana ${n}`, enfoque: 'Desarrollo' })),
      // Un mesociclo real cubre las cuatro semanas (regla añadida en esta iteración).
      sesiones: [
        sesionValida('2027-01-05'),
        sesionValida('2027-01-12'),
        sesionValida('2027-01-19'),
        sesionValida('2027-01-26'),
      ],
    }
    const p = guardarPropuesta(propuesta, datos)
    cambiarEstadoPropuesta(p.id, 'aprobada')
    integrarPropuesta(p.id, 'plan')
    const plan = cargarDatos().plan
    expect(plan.inicio).toBe('2027-01-04')
    expect(plan.etapa).toBe('Pretemporada')
    expect(plan.semanas).toHaveLength(4)
    expect(plan.semanas[0].objetivo).toBe('Semana 1')
  })

  it('no integra propuestas que no estén aprobadas', () => {
    const datos = cargarDatos()
    const p = guardarPropuesta(
      { tipo: 'rutina_gimnasio', nombre: 'Bloque D', sesiones: [sesionValida('2026-12-19')] },
      datos,
    )
    expect(() => integrarPropuesta(p.id, 'calendario')).toThrow()
  })
})

describe('borrador local (sin IA)', () => {
  beforeEach(() => {
    localStorage.clear()
    __reiniciarCache()
    cargarDatos()
  })

  it('genera 4 semanas con progresión y descarga, sin pesos', () => {
    const datos = cargarDatos()
    const b = borradorLocal(datos, { inicio: '2027-02-01', sesionesGimnasio: 3 })
    expect(b.semanas).toHaveLength(4)
    expect(b.semanas[3].enfoque).toBe('Descarga')
    expect(b.sesiones).toHaveLength(12)
    expect(b.sesiones.every(s => /^\d{4}-\d{2}-\d{2}$/.test(s.fecha))).toBe(true)
    // Nunca inventa pesos
    expect(
      b.sesiones.every(s => s.ejercicios.every(ej => ej.pesoKg === null)),
    ).toBe(true)
    expect(b.fuente).toBe('local')
    // Y pasa la validación estricta
    expect(validarPropuesta({ ...b, nombre: b.nombre }, datos).ok).toBe(true)
  })
})
