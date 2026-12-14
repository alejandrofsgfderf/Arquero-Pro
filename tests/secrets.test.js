// Pruebas del cifrado local de la clave y del canal directo de Gemini.
import { webcrypto } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  cifrarClave,
  descifrarClave,
  guardarClaveDirecta,
  desbloquearClave,
  hayClaveGuardada,
  claveActual,
  bloquearClave,
  borrarClave,
} from '../src/secrets.js'
import {
  consultarGemini,
  elegirModeloDisponible,
  generarPropuesta,
  listarModelosDirectos,
  MODELO_POR_DEFECTO,
} from '../src/gemini.js'

// jsdom no expone crypto.subtle en todos los entornos: se usa el de Node.
if (!globalThis.crypto?.subtle) {
  try {
    Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true })
  } catch {
    globalThis.crypto = webcrypto
  }
}

const CLAVE_PRUEBA = 'AQ.ClaveDePrueba123'

describe('cifrado de la clave API', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    borrarClave()
  })

  afterEach(() => {
    borrarClave()
    localStorage.clear()
    sessionStorage.clear()
    vi.unstubAllGlobals()
  })

  it('cifra y descifra con la misma contraseña', async () => {
    const blob = await cifrarClave(CLAVE_PRUEBA, 'mi-contraseña-segura')
    expect(blob).toContain('"v":1')
    expect(blob).toContain('PBKDF2-SHA256')
    expect(blob).toContain('AES-GCM')
    const plano = await descifrarClave(blob, 'mi-contraseña-segura')
    expect(plano).toBe(CLAVE_PRUEBA)
  })

  it('rechaza una contraseña incorrecta con mensaje claro', async () => {
    const blob = await cifrarClave(CLAVE_PRUEBA, 'correcta-123')
    await expect(descifrarClave(blob, 'otra-contraseña')).rejects.toThrow(
      /Contraseña maestra incorrecta/,
    )
  })

  it('exige contraseña maestra de al menos 6 caracteres', async () => {
    await expect(cifrarClave(CLAVE_PRUEBA, 'abc')).rejects.toThrow(/al menos 6 caracteres/)
  })

  it('la clave NUNCA aparece en claro en el almacenamiento', async () => {
    await guardarClaveDirecta(CLAVE_PRUEBA, 'segura-999', false)
    let todo = ''
    for (let i = 0; i < localStorage.length; i += 1) {
      todo += localStorage.getItem(localStorage.key(i))
    }
    for (let i = 0; i < sessionStorage.length; i += 1) {
      todo += sessionStorage.getItem(sessionStorage.key(i))
    }
    expect(todo).not.toContain(CLAVE_PRUEBA)
    // ni siquiera un fragmento de la clave
    expect(todo).not.toContain('ClaveDePrueba')
    expect(localStorage.getItem('arqueroProGeminiCifrado')).toBeTruthy()
    expect(sessionStorage.getItem('arqueroProGeminiDesbloqueada')).toBeNull()
    // pero en memoria sí está disponible para usarla
    expect(claveActual()).toBe(CLAVE_PRUEBA)
  })

  it('guarda en la pestaña solo si se pide, y bloquear/borrar limpia todo', async () => {
    await guardarClaveDirecta(CLAVE_PRUEBA, 'segura-999', true)
    expect(sessionStorage.getItem('arqueroProGeminiDesbloqueada')).toBe(CLAVE_PRUEBA)
    await guardarClaveDirecta('otra-clave', 'segura-999', false)
    expect(sessionStorage.getItem('arqueroProGeminiDesbloqueada')).toBeNull()

    bloquearClave()
    expect(claveActual()).toBeNull()

    borrarClave()
    expect(hayClaveGuardada()).toBe(false)
    expect(claveActual()).toBeNull()
  })

  it('desbloquea con contraseña y falla con la equivocada', async () => {
    await guardarClaveDirecta(CLAVE_PRUEBA, 'buena-clave', false)
    bloquearClave()
    await expect(desbloquearClave('mala-clave', false)).rejects.toThrow(
      /Contraseña maestra incorrecta/,
    )
    expect(await desbloquearClave('buena-clave', false)).toBe(CLAVE_PRUEBA)
  })

  // Al final del archivo: simula una recarga de página con módulo nuevo.
  it('sobrevive a una recarga si se pidió mantener en la pestaña', async () => {
    await guardarClaveDirecta(CLAVE_PRUEBA, 'segura-999', true)
    vi.resetModules()
    const mod = await import('../src/secrets.js')
    expect(mod.claveActual()).toBe(CLAVE_PRUEBA)
    mod.borrarClave()
    borrarClave()
    expect(hayClaveGuardada()).toBe(false)
  })
})

describe('canal directo de Gemini', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('valida la clave contra Google y devuelve modelos', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        models: [
          { name: 'models/gemini-2.0-flash' },
          { name: 'models/gemini-2.5-flash' },
          { name: 'models/embedding-001' },
        ],
      }),
    })
    vi.stubGlobal('fetch', fetchMock)
    const modelos = await listarModelosDirectos('clave-x')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, opciones] = fetchMock.mock.calls[0]
    expect(url).toContain('generativelanguage.googleapis.com/v1beta/models')
    expect(opciones.headers['x-goog-api-key']).toBe('clave-x')
    expect(modelos).toEqual(['gemini-2.0-flash', 'gemini-2.5-flash'])
  })

  it('informa claramente cuando Google rechaza la clave', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        json: async () => ({}),
        text: async () => '{"error":{"message":"API key not valid"}}',
      }),
    )
    await expect(listarModelosDirectos('clave-mala')).rejects.toThrow(/rechazó la clave \(403\)/)
  })

  it('genera contenido con x-goog-api-key y sin clave en la URL', async () => {
    const carga = { candidates: [{ content: { parts: [{ text: 'Respuesta del coach' }] } }] }
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(carga),
      json: async () => carga,
    })
    vi.stubGlobal('fetch', fetchMock)
    const respuesta = await consultarGemini({
      claveDirecta: 'clave-secreta',
      modelo: 'gemini-2.0-flash',
      system: 'Eres el coach',
      messages: [
        { role: 'user', content: 'Hola' },
        { role: 'assistant', content: 'Buenas' },
        { role: 'user', content: '¿Cómo voy?' },
      ],
    })
    expect(respuesta).toBe('Respuesta del coach')
    const [url, opciones] = fetchMock.mock.calls[0]
    expect(url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent',
    )
    expect(url).not.toContain('clave-secreta')
    expect(opciones.headers['x-goog-api-key']).toBe('clave-secreta')
    const cuerpo = JSON.parse(opciones.body)
    expect(cuerpo.systemInstruction.parts[0].text).toBe('Eres el coach')
    expect(cuerpo.contents.map(c => c.role)).toEqual(['user', 'model', 'user'])
    expect(cuerpo.contents[2].parts[0].text).toBe('¿Cómo voy?')
  })

  it('sin ningún canal lanza un error honesto (no simula respuestas)', async () => {
    await expect(
      consultarGemini({ modelo: 'gemini-2.0-flash', messages: [{ role: 'user', content: 'x' }] }),
    ).rejects.toThrow(/Sin conexión a IA/)
  })

  it('si el proxy falla y hay clave directa, usa la clave como respaldo', async () => {
    const carga = { candidates: [{ content: { parts: [{ text: 'por respaldo' }] } }] }
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('red caída'))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => JSON.stringify(carga),
        json: async () => carga,
      })
    vi.stubGlobal('fetch', fetchMock)
    const respuesta = await consultarGemini({
      proxyUrl: 'https://proxy.example.workers.dev',
      claveDirecta: 'clave-x',
      modelo: 'gemini-2.0-flash',
      messages: [{ role: 'user', content: 'hola' }],
    })
    expect(respuesta).toBe('por respaldo')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})

describe('modelos vigentes (caso real: Google retira un modelo)', () => {
  afterEach(() => vi.unstubAllGlobals())

  const MODELOS = [
    'models/gemini-2.5-flash',
    'models/gemini-3.8-flash',
    'models/gemini-3.6-flash',
    'models/text-embedding-004',
    'models/gemini-2.5-flash-image',
  ].map(name => ({ name, supportedGenerationMethods: ['generateContent'] }))

  it('el modelo por defecto es de la familia vigente, no uno retirado', () => {
    expect(MODELO_POR_DEFECTO).toBe('gemini-3.8-flash')
  })

  it('elige el flash más reciente y descarta modelos que no generan texto', () => {
    const elegido = elegirModeloDisponible(MODELOS, MODELO_POR_DEFECTO)
    expect(elegido).toBe('gemini-3.8-flash')
    // Ignora modelos sin generateContent aunque sean de la familia gemini
    const soloImagen = [{ name: 'models/gemini-3.1-flash-image', supportedGenerationMethods: ['predict'] }]
    expect(elegirModeloDisponible(soloImagen, null)).toBeNull()
  })

  it('si el modelo configurado ya no existe, reintenta con uno vigente', async () => {
    const errorRetirado = {
      ok: false,
      status: 404,
      text: async () =>
        JSON.stringify({
          error: {
            message:
              'This model models/gemini-2.0-flash is no longer available. Please update your code to use models/gemini-3.8-flash.',
          },
        }),
    }
    const respuestaBuena = {
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({ candidates: [{ content: { parts: [{ text: 'respuesta buena' }] } }] }),
    }
    const listaModelos = { ok: true, status: 200, text: async () => '{}', json: async () => ({ models: MODELOS }) }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(errorRetirado) // intento con el modelo viejo
      .mockResolvedValueOnce(listaModelos) // consulta de modelos disponibles
      .mockResolvedValueOnce(respuestaBuena) // reintento con el modelo vigente
    vi.stubGlobal('fetch', fetchMock)

    const r = await consultarGemini({
      claveDirecta: 'clave-x',
      modelo: 'gemini-2.0-flash',
      messages: [{ role: 'user', content: 'hola' }],
    })
    expect(r).toBe('respuesta buena')
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(fetchMock.mock.calls[0][0]).toContain('/models/gemini-2.0-flash:generateContent')
    expect(fetchMock.mock.calls[2][0]).toContain('/models/gemini-3.8-flash:generateContent')
  })

  it('propaga el error si no hay ningún modelo alternativo', async () => {
    const errorRetirado = {
      ok: false,
      status: 404,
      text: async () => JSON.stringify({ error: { message: 'model not found' } }),
    }
    const sinModelos = { ok: true, status: 200, json: async () => ({ models: [] }), text: async () => '{}' }
    const fetchMock = vi.fn().mockResolvedValueOnce(errorRetirado).mockResolvedValueOnce(sinModelos)
    vi.stubGlobal('fetch', fetchMock)
    await expect(
      consultarGemini({
        claveDirecta: 'clave-x',
        modelo: 'gemini-9-inexistente',
        messages: [{ role: 'user', content: 'hola' }],
      }),
    ).rejects.toThrow(/no devuelve modelos|not found/i)
  })
})

describe('propuestas largas (JSON que antes se cortaba)', () => {
  afterEach(() => vi.unstubAllGlobals())

  const PROPUESTA = {
    tipo: 'rutina_gimnasio',
    nombre: 'Pretemporada arquero',
    inicio: '2026-12-14',
    etapa: 'Base',
    objetivoGeneral: 'Fuerza y potencia',
    sesiones: [
      {
        fecha: '2026-12-15',
        tipo: 'Gimnasio',
        nombre: 'Fuerza general',
        duracion: 60,
        rpe: 7,
        ejercicios: [
          { nombre: 'Sentadilla', objetivo: 'Fuerza', series: 3, repeticiones: 8, pesoKg: null },
        ],
      },
    ],
    justificacion: 'x',
    distribucionCargas: 'x',
    progresion: 'x',
    descarga: 'x',
  }

  const respuestaCon = (texto, finishReason) => ({
    ok: true,
    status: 200,
    text: async () =>
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: texto }] }, finishReason }],
      }),
  })

  it('pide JSON estricto y un límite amplio de tokens', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(respuestaCon(JSON.stringify(PROPUESTA), 'STOP'))
    vi.stubGlobal('fetch', fetchMock)
    await generarPropuesta({
      claveDirecta: 'clave-x',
      modelo: 'gemini-3.8-flash',
      datos: { perfil: {}, calendario: [], gimnasio: [], futbol: [], plan: null },
      objetivo: 'x',
      sesionesSemana: 3,
      tipo: 'rutina_gimnasio',
    })
    const cuerpo = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(cuerpo.generationConfig.responseMimeType).toBe('application/json')
    expect(cuerpo.generationConfig.maxOutputTokens).toBe(6144)
  })

  it('si la respuesta se corta (MAX_TOKENS), reintenta una vez y devuelve la propuesta', async () => {
    const cortada = respuestaCon('{"tipo":"rutina_gimnasio","nombre":"Pre', 'MAX_TOKENS')
    const completa = respuestaCon(JSON.stringify(PROPUESTA), 'STOP')
    const fetchMock = vi.fn().mockResolvedValueOnce(cortada).mockResolvedValueOnce(completa)
    vi.stubGlobal('fetch', fetchMock)
    const r = await generarPropuesta({
      claveDirecta: 'clave-x',
      modelo: 'gemini-3.8-flash',
      datos: { perfil: {}, calendario: [], gimnasio: [], futbol: [], plan: null },
      objetivo: 'x',
      sesionesSemana: 3,
      tipo: 'rutina_gimnasio',
    })
    expect(r.nombre).toBe('Pretemporada arquero')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    // El segundo intento pide explícitamente una propuesta más corta.
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).contents[0].parts[0].text).toMatch(
      /JSON COMPLETO y válido/,
    )
  })

  it('si vuelve a cortarse, avisa con un mensaje claro y no inventa nada', async () => {
    const cortada = () => respuestaCon('{"tipo":"rutina', 'MAX_TOKENS')
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(cortada())))
    await expect(
      generarPropuesta({
        claveDirecta: 'clave-x',
        modelo: 'gemini-3.8-flash',
        datos: { perfil: {}, calendario: [], gimnasio: [], futbol: [], plan: null },
        objetivo: 'x',
        sesionesSemana: 3,
        tipo: 'rutina_gimnasio',
      }),
    ).rejects.toThrow(/se quedó sin espacio/)
  })
})
