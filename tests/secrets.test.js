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
import { consultarGemini, listarModelosDirectos } from '../src/gemini.js'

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
      vi.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({}) }),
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
