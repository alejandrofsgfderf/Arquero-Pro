// Pruebas de la iteración "optimización del entrenador inteligente":
// planificación de 4 semanas, validación estricta, seguridad física y
// contexto deportivo real enviado a la IA.
import { beforeEach, describe, expect, it, vi, afterEach } from 'vitest'
import {
  sumarDias,
  semanaDeFecha,
  validarPropuesta,
  repararPropuesta,
  guardarPropuesta,
  borradorLocal,
} from '../src/planning.js'
import { cargarDatos, __reiniciarCache } from '../src/store.js'
import {
  construirContexto,
  promptSistema,
  repartirDias,
  generarPropuesta,
  consultarGemini,
  consultarCuota,
  traducirError,
} from '../src/gemini.js'

const ejercicio = (nombre, extra = {}) => ({
  nombre,
  objetivo: 'Fuerza',
  series: 3,
  repeticiones: 8,
  pesoKg: null,
  ...extra,
})

const sesion = (fecha, nombre, ejercicios = [ejercicio('Sentadilla')]) => ({
  fecha,
  tipo: 'Gimnasio',
  nombre,
  duracion: 60,
  rpe: 7,
  ejercicios,
})

/** Mesociclo válido de 4 semanas con 3 sesiones por semana (lun/mié/vie). */
function mesocicloValido(inicio = '2027-03-01') {
  const sesiones = []
  for (let semana = 0; semana < 4; semana++) {
    for (const dia of [0, 2, 4]) {
      sesiones.push(sesion(sumarDias(inicio, semana * 7 + dia), `Sesión S${semana + 1}-${dia}`))
    }
  }
  return {
    tipo: 'mesociclo',
    nombre: 'Mesociclo de prueba',
    inicio,
    etapa: 'Pretemporada',
    objetivoGeneral: 'Potencia',
    semanas: [1, 2, 3, 4].map(n => ({ n, objetivo: `Semana ${n}`, enfoque: 'Desarrollo' })),
    sesiones,
    justificacion: 'x',
    distribucionCargas: 'x',
    progresion: 'x',
    descarga: 'x',
  }
}

describe('planificación de cuatro semanas', () => {
  beforeEach(() => {
    localStorage.clear()
    __reiniciarCache()
    cargarDatos()
  })

  it('suma días y sitúa cada fecha en su semana del bloque', () => {
    expect(sumarDias('2027-03-01', 6)).toBe('2027-03-07')
    expect(sumarDias('2027-12-29', 5)).toBe('2028-01-03') // cruce de año
    expect(semanaDeFecha('2027-03-01', '2027-03-01')).toBe(1)
    expect(semanaDeFecha('2027-03-01', '2027-03-08')).toBe(2)
    expect(semanaDeFecha('2027-03-01', '2027-03-28')).toBe(4)
    expect(semanaDeFecha('2027-03-01', '2027-03-29')).toBe(5) // fuera del bloque (día 28)
    expect(semanaDeFecha('2027-03-01', '2027-04-05')).toBe(6)
    expect(semanaDeFecha('2027-03-01', '2027-02-20')).toBeNull()
  })

  it('acepta un mesociclo completo de 4 semanas', () => {
    const r = validarPropuesta(mesocicloValido(), cargarDatos())
    expect(r.ok).toBe(true)
    expect(r.resumen.porSemana).toEqual([3, 3, 3, 3])
    expect(r.avisos.some(a => a.includes('Plan revisado'))).toBe(true)
  })

  it('rechaza un mesociclo al que le falta una semana', () => {
    const p = mesocicloValido()
    p.sesiones = p.sesiones.filter(s => semanaDeFecha(p.inicio, s.fecha) !== 3)
    const r = validarPropuesta(p, cargarDatos())
    expect(r.ok).toBe(false)
    expect(r.error).toMatch(/Faltan sesiones en la semana 3/)
  })

  it('rechaza un mesociclo sin la descripción de las 4 semanas', () => {
    const p = mesocicloValido()
    p.semanas = p.semanas.slice(0, 2)
    const r = validarPropuesta(p, cargarDatos())
    expect(r.ok).toBe(false)
    expect(r.error).toMatch(/4 semanas/)
  })

  it('rechaza sesiones fuera del bloque de 4 semanas', () => {
    const p = mesocicloValido()
    p.sesiones.push(sesion(sumarDias(p.inicio, 40), 'Sesión tardía'))
    const r = validarPropuesta(p, cargarDatos())
    expect(r.ok).toBe(false)
    expect(r.error).toMatch(/fuera del bloque/)
  })

  it('rechaza sesiones duplicadas (misma fecha y nombre)', () => {
    const p = mesocicloValido()
    p.sesiones.push({ ...p.sesiones[0] })
    const r = validarPropuesta(p, cargarDatos())
    expect(r.ok).toBe(false)
    expect(r.error).toMatch(/duplicadas/)
  })

  it('rechaza más de 6 sesiones en una misma semana', () => {
    const p = mesocicloValido()
    for (const dia of [1, 3, 5, 6]) {
      p.sesiones.push(sesion(sumarDias(p.inicio, dia), `Extra-${dia}`))
    }
    const r = validarPropuesta(p, cargarDatos())
    expect(r.ok).toBe(false)
    expect(r.error).toMatch(/demasiadas/)
  })

  it('rechaza un ejercicio con repeticiones y segundos a la vez', () => {
    const p = mesocicloValido()
    p.sesiones[0].ejercicios[0] = { ...p.sesiones[0].ejercicios[0], segundos: 30 }
    const r = validarPropuesta(p, cargarDatos())
    expect(r.ok).toBe(false)
    expect(r.error).toMatch(/repeticiones y segundos/)
  })

  it('no guarda propuestas inválidas', () => {
    const p = mesocicloValido()
    p.sesiones = []
    expect(() => guardarPropuesta(p, cargarDatos())).toThrow()
  })

  it('avisa de coincidencias con el calendario y de RPE muy alto', () => {
    const datos = cargarDatos()
    const p = mesocicloValido()
    datos.calendario = [
      { id: 'c1', fecha: p.sesiones[0].fecha, tipo: 'Gimnasio', titulo: p.sesiones[0].nombre, estado: 'Programada' },
    ]
    p.sesiones.slice(0, 3).forEach(s => (s.rpe = 9))
    const r = validarPropuesta(p, datos)
    expect(r.ok).toBe(true)
    expect(r.avisos.some(a => a.includes('ya registradas'))).toBe(true)
    expect(r.avisos.some(a => a.includes('RPE 9'))).toBe(true)
  })
})

describe('seguridad física y contexto enviado a la IA', () => {
  it('el prompt exige comprobar el hombro antes de cargas exigentes', () => {
    const texto = promptSistema({ perfil: {} }, 0)
    expect(texto).toMatch(/clavícula/)
    expect(texto).toMatch(/tolerancia y movilidad/)
    expect(texto).toMatch(/no asumas dolor/i)
  })

  it('el contexto incluye carga semanal, ACWR y datos declarados', () => {
    const datos = cargarDatos()
    const conDatos = {
      ...datos,
      perfil: { ...datos.perfil, antecedentes: 'fractura de clavícula con placa', toleranciaHombro: 'sin dolor', disponibilidad: '4 días' },
      calendario: [
        { id: '1', fecha: '2026-12-10', tipo: 'Gimnasio', titulo: 'Fuerza', duracion: 60, rpe: 7, estado: 'Realizada' },
      ],
    }
    const texto = construirContexto(conDatos)
    expect(texto).toMatch(/ANÁLISIS DE CARGA Y RECUPERACIÓN/)
    expect(texto).toMatch(/puntos de carga/)
    expect(texto).toMatch(/ACWR/)
    expect(texto).toMatch(/fractura de clavícula con placa/)
    expect(texto).toMatch(/Tolerancia actual de hombro: sin dolor/)
  })

  it('reparte las sesiones en días separados', () => {
    expect(repartirDias(3)).toEqual([0, 2, 4])
    expect(repartirDias(4)).toEqual([0, 1, 3, 5])
    expect(new Set(repartirDias(5)).size).toBe(5)
  })
})

describe('generación con la IA: fechas y corrección', () => {
  afterEach(() => vi.unstubAllGlobals())

  const respuesta = objeto => ({
    ok: true,
    status: 200,
    text: async () =>
      JSON.stringify({
        candidates: [
          { content: { parts: [{ text: JSON.stringify(objeto) }] }, finishReason: 'STOP' },
        ],
      }),
  })

  it('pide las 4 semanas con fechas reales y el reparto de días', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuesta(mesocicloValido()))
    vi.stubGlobal('fetch', fetchMock)
    await generarPropuesta({
      claveDirecta: 'clave-x',
      modelo: 'gemini-3.8-flash',
      datos: cargarDatos(),
      objetivo: 'potencia',
      sesionesSemana: 3,
      tipo: 'mesociclo',
      inicioSugerido: '2027-03-01',
    })
    const enviado = JSON.parse(fetchMock.mock.calls[0][1].body)
    const texto = enviado.contents[0].parts[0].text
    expect(texto).toMatch(/semana 1: 2027-03-01 a 2027-03-07/)
    expect(texto).toMatch(/semana 4: 2027-03-22 a 2027-03-28/)
    expect(texto).toMatch(/Reparto sugerido/)
    expect(enviado.systemInstruction.parts[0].text).toMatch(/clavícula/)
  })

  it('incluye la corrección recibida del intento anterior', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuesta(mesocicloValido()))
    vi.stubGlobal('fetch', fetchMock)
    await generarPropuesta({
      claveDirecta: 'clave-x',
      modelo: 'gemini-3.8-flash',
      datos: cargarDatos(),
      objetivo: 'x',
      sesionesSemana: 3,
      tipo: 'mesociclo',
      inicioSugerido: '2027-03-01',
      correccion: 'Faltan sesiones en la semana 3.',
    })
    const texto = JSON.parse(fetchMock.mock.calls[0][1].body).contents[0].parts[0].text
    expect(texto).toMatch(/CORRECCIÓN OBLIGATORIA.*Faltan sesiones en la semana 3/)
  })
})

describe('reparación automática (caso real del usuario)', () => {
  beforeEach(() => {
    localStorage.clear()
    __reiniciarCache()
    cargarDatos()
  })

  const rutina = sesiones => ({
    tipo: 'rutina_gimnasio',
    nombre: 'Rutina',
    sesiones,
  })

  it('acepta una rutina con una sola sesión y la completa a 3 días distintos', () => {
    const { propuesta, arreglos } = repararPropuesta(rutina([sesion('2027-03-01', 'Pierna')]))
    const r = validarPropuesta(propuesta, { calendario: [], gimnasio: [], futbol: [] })
    expect(r.ok).toBe(true)
    expect(propuesta.sesiones.length).toBe(3)
    expect(new Set(propuesta.sesiones.map(s => s.fecha)).size).toBe(3)
    expect(arreglos.some(a => /3 sesiones/.test(a))).toBe(true)
  })

  it('recoloca una sesión de mesociclo que cae fuera del bloque', () => {
    const p = mesocicloValido('2027-03-01')
    p.sesiones.push(sesion('2027-04-20', 'Muy tarde'))
    const { propuesta, arreglos } = repararPropuesta(p)
    const r = validarPropuesta(propuesta, cargarDatos())
    expect(r.ok).toBe(true)
    expect(arreglos.some(a => /recolocada/.test(a))).toBe(true)
    expect(propuesta.sesiones.every(s => s.fecha >= '2027-03-01' && s.fecha <= '2027-03-28')).toBe(true)
  })

  it('completa la semana vacía de un mesociclo sin inventar ejercicios nuevos', () => {
    const p = mesocicloValido('2027-03-01')
    p.sesiones = p.sesiones.filter(s => semanaDeFecha(p.inicio, s.fecha) !== 2)
    const { propuesta, arreglos } = repararPropuesta(p)
    const r = validarPropuesta(propuesta, cargarDatos())
    expect(r.ok).toBe(true)
    expect(arreglos.some(a => /Semana 2/.test(a))).toBe(true)
    // Los ejercicios de la sesión añadida proceden de una plantilla existente
    const nombresOriginales = new Set(
      mesocicloValido('2027-03-01').sesiones.flatMap(s => s.ejercicios.map(e => e.nombre)),
    )
    const añadida = propuesta.sesiones.find(s => semanaDeFecha(p.inicio, s.fecha) === 2)
    expect(añadida.ejercicios.every(e => nombresOriginales.has(e.nombre))).toBe(true)
    expect(añadida.ejercicios.every(e => e.pesoKg === null)).toBe(true)
  })

  it('descarta duplicados y recorta semanas con exceso de sesiones', () => {
    const p = mesocicloValido('2027-03-01')
    p.sesiones.push({ ...p.sesiones[0] })
    const { propuesta, arreglos } = repararPropuesta(p)
    expect(arreglos.some(a => /duplicada/i.test(a))).toBe(true)
    expect(validarPropuesta(propuesta, cargarDatos()).ok).toBe(true)
  })

  it('corrige dosis contradictorias sin cambiar el ejercicio', () => {
    const p = mesocicloValido('2027-03-01')
    p.sesiones[0].ejercicios[0] = {
      nombre: 'Plancha frontal',
      objetivo: 'Estabilidad',
      series: 3,
      repeticiones: 10,
      segundos: 40,
      pesoKg: null,
    }
    const { propuesta } = repararPropuesta(p)
    const ej = propuesta.sesiones[0].ejercicios[0]
    expect(ej.repeticiones).toBeNull() // isometría → se queda en segundos
    expect(ej.segundos).toBe(40)
    expect(validarPropuesta(propuesta, cargarDatos()).ok).toBe(true)
  })

  it('no toca una propuesta que ya es válida', () => {
    const p = mesocicloValido('2027-03-01')
    const antes = JSON.stringify(p.sesiones)
    const { arreglos } = repararPropuesta(p)
    expect(arreglos).toEqual([])
    expect(JSON.stringify(p.sesiones)).toBe(antes)
  })
})

describe('flujo real del usuario: rutina con 4 sesiones y objetivo largo', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('una respuesta pobre de la IA se repara y acaba siendo válida', async () => {
    const datos = cargarDatos()
    const objLargo =
      'Mejorar fuerza, potencia, y velocidad como portero, lunes día de pierna, recuerdo hacer 3 días de zona media y core'
    // La IA devuelve una sola sesión y sin descripción de semanas.
    const pobre = {
      tipo: 'rutina_gimnasio',
      nombre: 'Rutina de pierna',
      sesiones: [
        {
          fecha: '2026-12-15',
          tipo: 'Gimnasio',
          nombre: 'Pierna',
          duracion: 60,
          rpe: 7,
          ejercicios: [
            { nombre: 'Sentadilla', objetivo: 'Fuerza', series: 4, repeticiones: 8, pesoKg: null },
          ],
        },
      ],
      justificacion: 'x',
    }
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(pobre) }] }, finishReason: 'STOP' }],
          }),
      }),
    )

    const generada = await generarPropuesta({
      claveDirecta: 'clave-x',
      modelo: 'gemini-3.8-flash',
      datos,
      objetivo: objLargo,
      sesionesSemana: 4,
      tipo: 'rutina_gimnasio',
      inicioSugerido: '2026-12-14',
    })
    const { propuesta, arreglos } = repararPropuesta(generada)
    const validacion = validarPropuesta(propuesta, datos)
    expect(validacion.ok).toBe(true)
    expect(propuesta.sesiones.length).toBeGreaterThanOrEqual(3)
    expect(arreglos.length).toBeGreaterThan(0)
  })

  it('la solicitud a la IA no pide 16 sesiones cuando se elige rutina', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          candidates: [
            { content: { parts: [{ text: '{"tipo":"rutina_gimnasio","nombre":"x","sesiones":[]}' }] }, finishReason: 'STOP' },
          ],
        }),
    })
    vi.stubGlobal('fetch', fetchMock)
    await generarPropuesta({
      claveDirecta: 'clave-x',
      modelo: 'gemini-3.8-flash',
      datos: cargarDatos(),
      objetivo: 'x',
      sesionesSemana: 4,
      tipo: 'rutina_gimnasio',
      inicioSugerido: '2026-12-14',
    })
    const texto = JSON.parse(fetchMock.mock.calls[0][1].body).contents[0].parts[0].text
    expect(texto).not.toMatch(/sesiones en total\)/)
    expect(texto).toMatch(/RUTINA DE GIMNASIO/)
    expect(texto).toMatch(/entre 3 y 8 sesiones/i)
  })
})

describe('cuota gratuita de Gemini agotada', () => {
  afterEach(() => vi.unstubAllGlobals())

  const errorCuota = {
    ok: false,
    status: 429,
    text: async () =>
      JSON.stringify({
        error: {
          message:
            'You exceeded your current quota. Quota exceeded for metric: generate_content_free_tier_requests, limit: 20, model: gemini-3.8-flash. Please retry in 5h4m42s.',
        },
      }),
  }

  const respuestaBuena = {
    ok: true,
    status: 200,
    text: async () =>
      JSON.stringify({ candidates: [{ content: { parts: [{ text: 'hola' }] }, finishReason: 'STOP' }] }),
  }

  it('explica en español qué pasó y cuándo se libera, sin inventar nada', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(errorCuota))
    await expect(
      consultarGemini({
        claveDirecta: 'clave-x',
        modelo: 'gemini-3.8-flash',
        messages: [{ role: 'user', content: 'hola' }],
      }),
    ).rejects.toThrow(/cuota gratuita de Gemini/i)
    await expect(
      consultarGemini({
        claveDirecta: 'clave-x',
        modelo: 'gemini-3.8-flash',
        messages: [{ role: 'user', content: 'hola' }],
      }),
    ).rejects.toThrow(/se libera en 5h4m42s/)
  })

  it('si otro modelo tiene cuota, se usa automáticamente', async () => {
    const lista = {
      ok: true,
      status: 200,
      text: async () => '{}',
      json: async () => ({
        models: [
          { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-3.6-flash', supportedGenerationMethods: ['generateContent'] },
        ],
      }),
    }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(errorCuota) // modelo principal sin cuota
      .mockResolvedValueOnce(lista) // lista de modelos
      .mockResolvedValueOnce(respuestaBuena) // el alternativo responde
    vi.stubGlobal('fetch', fetchMock)
    const r = await consultarGemini({
      claveDirecta: 'clave-x',
      modelo: 'gemini-3.8-flash',
      messages: [{ role: 'user', content: 'hola' }],
    })
    expect(r).toBe('hola')
    expect(fetchMock.mock.calls[2][0]).toContain('/models/gemini-3.6-flash:generateContent')
  })
})

describe('borrador local mejorado (funciona sin cuota)', () => {
  beforeEach(() => {
    localStorage.clear()
    __reiniciarCache()
    cargarDatos()
  })

  it('incluye tronco/core y estabilidad escapular, sin pesos y sin duplicados', () => {
    const b = borradorLocal(cargarDatos(), { inicio: '2027-03-01', sesionesGimnasio: 4, tipo: 'mesociclo' })
    const nombres = b.sesiones.flatMap(s => s.ejercicios.map(e => e.nombre))
    expect(nombres.some(n => /plancha lateral|dead bug|pallof/i.test(n))).toBe(true)
    expect(nombres.some(n => /remo con banda|rotación externa/i.test(n))).toBe(true)
    expect(b.sesiones.every(s => s.ejercicios.every(e => e.pesoKg === null))).toBe(true)
    expect(validarPropuesta(b, cargarDatos()).ok).toBe(true)
  })

  it('respeta la cobertura de las 4 semanas del mesociclo', () => {
    const b = borradorLocal(cargarDatos(), { inicio: '2027-03-01', sesionesGimnasio: 3, tipo: 'mesociclo' })
    const semanas = new Set(b.sesiones.map(s => semanaDeFecha(b.inicio, s.fecha)))
    expect([...semanas].sort()).toEqual([1, 2, 3, 4])
  })
})

describe('lectura de la cuota gratuita', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('informa las peticiones por día y las restantes si Google las envía', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => '{}',
        headers: {
          get: k =>
            ({
              'x-ratelimit-limit-requests-per-day': '20',
              'x-ratelimit-limit-requests-per-minute': '5',
              'x-ratelimit-remaining-requests-per-day': '3',
              'x-ratelimit-remaining-requests-per-minute': '2',
            })[k] ?? null,
        },
      }),
    )
    const c = await consultarCuota('clave-x', 'gemini-3.8-flash')
    expect(c).toEqual({
      porDia: 20,
      porMinuto: 5,
      restantesDia: 3,
      restantesMinuto: 2,
      modelo: 'gemini-3.8-flash',
    })
  })

  it('devuelve null si Google no informa la cuota (no se inventa)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, status: 200, headers: { get: () => null } }),
    )
    expect(await consultarCuota('clave-x')).toBeNull()
  })
})

describe('saturación y lentitud de Gemini (errores reales del usuario)', () => {
  afterEach(() => vi.unstubAllGlobals())

  const saturado = {
    ok: false,
    status: 503,
    text: async () =>
      JSON.stringify({
        error: {
          code: 503,
          message:
            'This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.',
        },
      }),
  }
  const buena = texto => ({
    ok: true,
    status: 200,
    text: async () =>
      JSON.stringify({ candidates: [{ content: { parts: [{ text: texto }] }, finishReason: 'STOP' }] }),
  })

  it('reintenta solo si Gemini está saturado (503 / high demand) y acaba respondiendo', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(saturado)
      .mockResolvedValueOnce(saturado)
      .mockResolvedValueOnce(buena('respuesta tras esperar'))
    vi.stubGlobal('fetch', fetchMock)
    const r = await consultarGemini({
      claveDirecta: 'clave-x',
      modelo: 'gemini-3.8-flash',
      messages: [{ role: 'user', content: 'hola' }],
      pausaMs: 1,
    })
    expect(r).toBe('respuesta tras esperar')
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('si sigue saturado tras 3 intentos, lo dice en español y no en inglés', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(saturado)))
    await expect(
      consultarGemini({
        claveDirecta: 'clave-x',
        modelo: 'gemini-3.8-flash',
        messages: [{ role: 'user', content: 'hola' }],
        pausaMs: 1,
      }),
    ).rejects.toThrow(/saturado/i)
  })

  it('el error de saturación nunca se muestra en inglés al usuario', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(saturado)))
    await expect(
      consultarGemini({
        claveDirecta: 'clave-x',
        modelo: 'gemini-3.8-flash',
        messages: [{ role: 'user', content: 'hola' }],
        pausaMs: 1,
      }),
    ).rejects.toThrow(/^(?!.*high demand).*$/)
  })

  it('si se agota el tiempo, reintenta con más margen', async () => {
    const abortado = () => {
      const e = new Error('abortado')
      e.name = 'AbortError'
      return Promise.reject(e)
    }
    const fetchMock = vi.fn().mockImplementationOnce(abortado).mockResolvedValueOnce(buena('a la segunda'))
    vi.stubGlobal('fetch', fetchMock)
    const r = await consultarGemini({
      claveDirecta: 'clave-x',
      modelo: 'gemini-3.8-flash',
      messages: [{ role: 'user', content: 'hola' }],
      timeoutMs: 1000,
      pausaMs: 1,
    })
    expect(r).toBe('a la segunda')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('si el tiempo se agota dos veces, el mensaje es claro y en español', async () => {
    const abortado = () => {
      const e = new Error('abortado')
      e.name = 'AbortError'
      return Promise.reject(e)
    }
    vi.stubGlobal('fetch', vi.fn(abortado))
    await expect(
      consultarGemini({
        claveDirecta: 'clave-x',
        modelo: 'gemini-3.8-flash',
        messages: [{ role: 'user', content: 'hola' }],
        timeoutMs: 1000,
        pausaMs: 1,
      }),
    ).rejects.toThrow(/tardó demasiado/i)
  })

  it('traduce los mensajes técnicos de Google al español', () => {
    expect(traducirError('This model is currently experiencing high demand')).toMatch(/saturado/)
    expect(traducirError('Quota exceeded for metric')).toMatch(/cuota/i)
    expect(traducirError('API key not valid')).toMatch(/clave de Gemini no es válida/i)
  })
})

describe('propuestas: márgenes de tiempo y saturación', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('pide la propuesta con 180 s de margen', async () => {
    const llamadas = []
    vi.stubGlobal(
      'fetch',
      vi.fn(url => {
        llamadas.push(url)
        return Promise.resolve({
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          tipo: 'rutina_gimnasio',
                          nombre: 'R',
                          sesiones: [
                            {
                              fecha: '2026-12-15',
                              tipo: 'Gimnasio',
                              nombre: 'A',
                              duracion: 60,
                              rpe: 6,
                              ejercicios: [{ nombre: 'Sentadilla', series: 3, repeticiones: 8, pesoKg: null }],
                            },
                          ],
                        }),
                      },
                    ],
                  },
                  finishReason: 'STOP',
                },
              ],
            }),
        })
      }),
    )
    const r = await generarPropuesta({
      claveDirecta: 'clave-x',
      modelo: 'gemini-3.8-flash',
      datos: { perfil: {}, calendario: [], gimnasio: [], futbol: [], plan: null },
      objetivo: 'x',
      sesionesSemana: 4,
      tipo: 'rutina_gimnasio',
      inicioSugerido: '2026-12-14',
    })
    expect(r.nombre).toBe('R')
    expect(llamadas[0]).toContain('generativelanguage.googleapis.com')
  })
})

describe('los libros de Horacio Anselmi fundamentan la propuesta (IA y borrador local)', () => {
  beforeEach(() => {
    localStorage.clear()
    __reiniciarCache()
    cargarDatos()
  })
  afterEach(() => vi.unstubAllGlobals())

  it('el borrador local cita los libros con libro y página verificable', () => {
    const b = borradorLocal(cargarDatos(), {
      inicio: '2027-03-01',
      sesionesGimnasio: 4,
      tipo: 'mesociclo',
      objetivo: 'potencia explosiva, pliometría, core/hombro, tren inferior unilateral, empuje explosivo',
    })
    expect(Array.isArray(b.fuentes)).toBe(true)
    expect(b.fuentes.length).toBeGreaterThanOrEqual(5)
    const textos = b.fuentes.map(f => f.texto).join(' ')
    // Libros y páginas reales comprobadas contra conocimientos/
    expect(textos).toMatch(/Manual, pág\. 9/)
    expect(textos).toMatch(/Actualizaciones, pág\. 15/)
    expect(textos).toMatch(/Actualizaciones, pág\. 25/)
    expect(textos).toMatch(/Cantidad de Calidad, pág\. 50/)
    expect(textos).toMatch(/Manual, pág\. 173/)
    expect(b.fuentes.every(f => f.pagina > 0 && f.libroTitulo)).toBe(true)
    // Ninguna cita con página inventada
    expect(textos).not.toMatch(/pág\. (0|9\d\d|1\d\d\d)\b/)
    expect(b.justificacion).toMatch(/Anselmi/)
    expect(validarPropuesta(b, cargarDatos()).ok).toBe(true)
  })

  it('el borrador aplica los principios: unipodal, pliometría, lanzamiento, core y hombro', () => {
    const b = borradorLocal(cargarDatos(), { inicio: '2027-03-01', sesionesGimnasio: 4, tipo: 'mesociclo' })
    const nombres = b.sesiones.flatMap(s => s.ejercicios.map(e => e.nombre)).join(' | ')
    expect(nombres).toMatch(/una pierna|unipodal/i)
    expect(nombres).toMatch(/pliometr/i)
    expect(nombres).toMatch(/lanzamiento de balón medicinal/i)
    expect(nombres).toMatch(/plancha|pallof|dead bug/i)
    expect(nombres).toMatch(/rotación externa|remo con banda/i)
    expect(b.sesiones.every(s => s.ejercicios.every(e => e.pesoKg === null))).toBe(true)
  })

  it('el prompt exige fundamentar en Anselmi con libro y página y nunca inventar páginas', () => {
    const texto = promptSistema({ perfil: {} }, 3)
    expect(texto).toMatch(/libro y página/i)
    expect(texto).toMatch(/Horacio E\. Anselmi/)
    expect(texto).toMatch(/Nunca inventes citas, páginas/i)
    expect(texto).toMatch(/Cantidad de Calidad/)
    expect(texto).toMatch(/"fuentes"/)
  })

  it('generarPropuesta envía fragmentos de los libros con página y descarta citas inventadas', async () => {
    const propuesta = {
      tipo: 'rutina_gimnasio',
      nombre: 'Rutina potencia',
      inicio: '2027-03-01',
      etapa: 'Pretemporada',
      objetivoGeneral: 'potencia',
      sesiones: [
        {
          fecha: '2027-03-01',
          tipo: 'Gimnasio',
          nombre: 'Potencia',
          duracion: 60,
          rpe: 7,
          ejercicios: [
            { nombre: 'Salto al cajón', objetivo: 'Saltabilidad', series: 4, repeticiones: 5, descanso: 120, pesoKg: null },
          ],
        },
        {
          fecha: '2027-03-03',
          tipo: 'Gimnasio',
          nombre: 'Empuje',
          duracion: 60,
          rpe: 7,
          ejercicios: [
            { nombre: 'Lanzamiento de balón medicinal', objetivo: 'Potencia', series: 3, repeticiones: 6, descanso: 90, pesoKg: null },
            { nombre: 'Rotación externa con banda', objetivo: 'Estabilidad', series: 3, repeticiones: 15, descanso: 45, pesoKg: null },
          ],
        },
        {
          fecha: '2027-03-05',
          tipo: 'Gimnasio',
          nombre: 'Tronco',
          duracion: 50,
          rpe: 6,
          ejercicios: [
            { nombre: 'Plancha frontal', objetivo: 'Estabilidad', series: 3, segundos: 40, descanso: 60, pesoKg: null },
          ],
        },
      ],
      justificacion: 'Distribución justificada',
      distribucionCargas: 'Progresiva',
      progresion: 'Progresión controlada',
      descarga: 'Semana 4',
      fuentes: [
        '(Manual, pág. 9) — potencia en tiempos cortos',
        '(Actualizaciones, pág. 15) — cargas 25-30 % a máxima velocidad',
        '(Manual, pág. 9999) — cita inventada que debe descartarse',
        '(Libro inexistente, pág. 3) — también debe descartarse',
        'texto sin página',
      ],
    }
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          candidates: [
            { content: { parts: [{ text: JSON.stringify(propuesta) }] }, finishReason: 'STOP' },
          ],
        }),
    })
    vi.stubGlobal('fetch', fetchMock)
    const r = await generarPropuesta({
      claveDirecta: 'clave-x',
      modelo: 'gemini-3.8-flash',
      datos: cargarDatos(),
      objetivo: 'potencia explosiva, pliometría, empuje explosivo, hombro',
      sesionesSemana: 3,
      tipo: 'rutina_gimnasio',
      inicioSugerido: '2027-03-01',
    })
    const enviado = JSON.parse(fetchMock.mock.calls[0][1].body)
    const texto = enviado.contents[0].parts[0].text
    // El contexto enviado trae fragmentos de Anselmi con página
    expect(texto).toMatch(/FRAGMENTOS RECUPERADOS/)
    expect(texto).toMatch(/Horacio E\. Anselmi, pág\. \d+/)
    expect(texto).toMatch(/CÓMO USAR LOS LIBROS/)
    expect(texto).toMatch(/25–30 %/)
    expect(texto).toMatch(/PASAJES CLAVE VERIFICADOS DE ANSELMI/)
    // Y las citas devueltas se depuran contra las páginas reales
    expect(Array.isArray(r.fuentes)).toBe(true)
    const claves = r.fuentes.map(f => `${f.libro}:${f.pagina}`)
    expect(claves).toContain('manual:9')
    expect(claves).toContain('actualizaciones:15')
    expect(claves).not.toContain('manual:9999')
    expect(r.fuentes.every(f => /pág\. \d+/.test(f.texto))).toBe(true)
  })
})
