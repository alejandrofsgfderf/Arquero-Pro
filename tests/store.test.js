// Pruebas de almacenamiento: migración v1 → v2, respaldo e importación.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CLAVE_V2,
  estadoInicial,
  cargarDatos,
  guardarDatos,
  actualizar,
  agregar,
  exportarRespaldo,
  validarRespaldo,
  importarRespaldo,
  suscribir,
  __reiniciarCache,
} from '../src/store.js'

describe('almacenamiento central', () => {
  beforeEach(() => {
    localStorage.clear()
    __reiniciarCache()
    vi.clearAllMocks()
  })

  it('crea un estado inicial versionado', () => {
    const datos = cargarDatos()
    expect(datos.version).toBe(2)
    expect(datos.perfil.nombre).toBe('Freddy Alejandro')
    expect(datos.perfil.posicion).toBe('Arquero')
    expect(Array.isArray(datos.calendario)).toBe(true)
    expect(datos.plan.semanas).toHaveLength(4)
    expect(localStorage.getItem(CLAVE_V2)).toBeTruthy()
  })

  it('migra datos de la versión 1 sin perderlos', () => {
    localStorage.setItem(
      'arqueroProPerfil',
      JSON.stringify({ edad: '29', estatura: '180', objetivos: 'Ser mejor arquero' }),
    )
    localStorage.setItem(
      'arqueroProCalendario',
      JSON.stringify([
        { fecha: '2026-12-12', tipo: 'Gimnasio', duracion: 90, intensidad: 'Media', estado: 'Realizada' },
      ]),
    )
    localStorage.setItem(
      'arqueroProSesionesGimnasio',
      JSON.stringify([
        {
          fecha: '2026-12-12',
          nombre: 'Gimnasio',
          ejercicios: [
            { nombre: 'sentadilla', objetivo: 'Fuerza', series: [{ peso: 40, repeticiones: 8 }] },
          ],
        },
      ]),
    )
    localStorage.setItem(
      'arqueroProEntrenamientos',
      JSON.stringify([
        { fecha: '2026-12-10', ejercicio: 'press de banca', series: 3, repeticiones: 10, peso: 30, esfuerzo: 7 },
      ]),
    )
    localStorage.setItem(
      'arqueroProRutinasIA',
      JSON.stringify([{ id: 'r1', nombre: 'Plan v1', estado: 'Propuesta', sesiones: [] }]),
    )

    const datos = cargarDatos()
    expect(datos.perfil.edad).toBe('29')
    expect(datos.calendario).toHaveLength(1)
    expect(datos.calendario[0].estado).toBe('Realizada')
    expect(datos.gimnasio.length).toBeGreaterThanOrEqual(1)
    expect(datos.gimnasio[0].ejercicios[0].series[0].peso).toBe(40)
    // Registro antiguo suelto conservado
    expect(datos.gimnasio.some(s => s.ejercicios.some(e => e.nombre === 'press de banca'))).toBe(true)
    // Propuesta v1 migrada como pendiente
    expect(datos.propuestas[0].estado).toBe('pendiente')
    expect(datos.propuestas[0].nombre).toBe('Plan v1')
    // Se persiste en v2
    expect(localStorage.getItem(CLAVE_V2)).toBeTruthy()
  })

  it('notifica a los suscriptores al actualizar', () => {
    cargarDatos()
    let vista = null
    const off = suscribir(d => (vista = d))
    actualizar(d => ({ ...d, perfil: { ...d.perfil, peso: '78' } }))
    expect(vista.perfil.peso).toBe('78')
    off()
    actualizar(d => ({ ...d, perfil: { ...d.perfil, peso: '79' } }))
    expect(vista.perfil.peso).toBe('78') // ya no recibe cambios
  })

  it('guardarDatos lanza error claro si el almacenamiento falla', () => {
    cargarDatos()
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    expect(() => guardarDatos(estadoInicial())).toThrow(/almacenamiento/)
    spy.mockRestore()
  })

  it('exporta un respaldo v2 válido', () => {
    cargarDatos()
    agregar('calendario', { fecha: '2026-12-20', tipo: 'Fútbol', titulo: 'Entreno', duracion: 90 })
    const respaldo = exportarRespaldo()
    expect(respaldo.aplicacion).toBe('ARQUERO PRO')
    expect(respaldo.version).toBe(2)
    expect(respaldo.datos.calendario).toHaveLength(1)
    expect(() => validarRespaldo(respaldo)).not.toThrow()
  })

  it('rechaza respaldos ajenos o corruptos', () => {
    expect(() => validarRespaldo(null)).toThrow()
    expect(() => validarRespaldo({ aplicacion: 'OTRO', version: 2, datos: {} })).toThrow()
    expect(() => validarRespaldo({ aplicacion: 'ARQUERO PRO', version: 99, datos: {} })).toThrow()
    expect(() =>
      validarRespaldo({ aplicacion: 'ARQUERO PRO', version: 2, datos: { perfil: {} } }),
    ).toThrow()
  })

  it('importa un respaldo v2 reemplazando datos con estructura validada', () => {
    cargarDatos()
    const respaldo = {
      aplicacion: 'ARQUERO PRO',
      version: 2,
      fecha: new Date().toISOString(),
      datos: {
        ...estadoInicial(),
        perfil: { ...estadoInicial().perfil, nombre: 'Freddy Alejandro', peso: '77.5' },
        calendario: [
          { id: 'x1', fecha: '2026-11-01', tipo: 'Partido', titulo: 'Amistoso', duracion: 90, estado: 'Realizada' },
        ],
      },
    }
    importarRespaldo(respaldo)
    const datos = cargarDatos()
    expect(datos.perfil.peso).toBe('77.5')
    expect(datos.calendario).toHaveLength(1)
    expect(datos.calendario[0].tipo).toBe('Partido')
  })

  it('importa un respaldo v1 del formato original', () => {
    const v1 = {
      aplicacion: 'ARQUERO PRO',
      version: 1,
      fecha: '2026-12-13T02:14:06.683Z',
      datos: {
        arqueroProPerfil: { estatura: '180' },
        arqueroProCalendario: [{ fecha: '2026-12-14', tipo: 'Fútbol', duracion: 100, intensidad: 'Alta' }],
        arqueroProPlanMensual: [{ semana: 1, objetivo: 'Desarrollo de fuerza', sesiones: '' }],
        arqueroProEntrenamientos: [],
        arqueroProSesionesGimnasio: [],
        arqueroProRutinasIA: [],
      },
    }
    importarRespaldo(v1)
    const datos = cargarDatos()
    expect(datos.version).toBe(2)
    expect(datos.perfil.estatura).toBe('180')
    expect(datos.calendario).toHaveLength(1)
    expect(datos.plan.semanas[0].objetivo).toBe('Desarrollo de fuerza')
  })

  it('el respaldo v2 incluye todas las colecciones clave', () => {
    cargarDatos()
    const r = exportarRespaldo()
    for (const campo of ['perfil', 'calendario', 'futbol', 'gimnasio', 'plan', 'propuestas', 'biblioteca', 'ajustes']) {
      expect(r.datos[campo]).toBeDefined()
    }
  })
})

describe('compatibilidad con datos anteriores', () => {
  it('un perfil guardado sin los campos nuevos sigue cargando sin perder datos', async () => {
    const { CLAVE_V2 } = await import('../src/store.js')
    localStorage.clear()
    __reiniciarCache()
    const previo = {
      version: 2,
      perfil: { nombre: 'Alejandro', posicion: 'Arquero', objetivos: 'potencia' },
      calendario: [
        { id: 'a', fecha: '2026-12-01', tipo: 'Fútbol', titulo: 'Entreno', duracion: 90, rpe: 7, estado: 'Realizada' },
      ],
      gimnasio: [],
      futbol: [],
      propuestas: [],
      plan: { inicio: '2026-12-01', etapa: 'Base', objetivoGeneral: 'x', semanas: [] },
      chat: [],
      biblioteca: [],
      ajustes: { proxyUrl: '', modelo: 'gemini-2.0-flash' },
    }
    localStorage.setItem(CLAVE_V2, JSON.stringify(previo))
    __reiniciarCache()
    const datos = cargarDatos()
    // Nada se pierde
    expect(datos.perfil.nombre).toBe('Alejandro')
    expect(datos.calendario).toHaveLength(1)
    expect(datos.plan.etapa).toBe('Base')
    expect(datos.propuestas).toEqual([])
    // Los campos nuevos existen vacíos, no inventados
    expect(datos.perfil.antecedentes).toBe('')
    expect(datos.perfil.toleranciaHombro).toBe('')
    expect(datos.perfil.restriccionesMedicas).toBe('')
  })
})
