// Pruebas de la biblioteca: documentos del repositorio (conocimientos/),
// importados, búsqueda recuperable y contexto para el entrenador IA.
import { beforeEach, describe, expect, it } from 'vitest'
import {
  documentosDelRepositorio,
  manualAnselmiCargado,
  obtenerReferencias,
  cargarTextos,
  cargarImportados,
  importarDocumento,
  eliminarDocumento,
  buscarEnBiblioteca,
  contextoDocumental,
} from '../src/knowledge.js'

describe('biblioteca de conocimientos', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('carga los documentos de la carpeta conocimientos/ del repositorio', () => {
    const docs = documentosDelRepositorio()
    expect(docs.length).toBeGreaterThan(0)
    const ref = docs.find(d => d.ruta.includes('anselmi-referencia-bibliografica'))
    expect(ref).toBeTruthy()
    expect(ref.autor).toMatch(/Horacio E\. Anselmi/)
    expect(ref.titulo).toMatch(/Manual digital/i)
    expect(ref.soloLectura).toBe(true)
    expect(ref.origen).toBe('repositorio')
    expect(ref.palabras).toBeGreaterThan(100)
    // La referencia contiene datos bibliográficos verificables reales
    expect(ref.contenido).toContain('950-43-7504-9')
    expect(ref.contenido).toContain('sobreentrenamiento.com')
  })

  it('el texto completo del manual sigue sin estar cargado (sin simularlo)', () => {
    expect(manualAnselmiCargado()).toBe(false)
    const refs = obtenerReferencias()
    const anselmi = refs.find(r => r.id === 'anselmi-manual')
    expect(anselmi.estado).toBe('documento-no-incluido')
    expect(anselmi.nota).toMatch(/anselmi-manual\.txt/)
  })

  it('las referencias incluyen los criterios del proyecto como disponibles', () => {
    const refs = obtenerReferencias()
    const criterios = refs.find(r => r.id === 'criterios-arquero-pro')
    expect(criterios.estado).toBe('incluido')
  })

  it('la búsqueda recupera fragmentos del documento del repositorio', () => {
    const resultados = buscarEnBiblioteca('periodización', documentosDelRepositorio())
    expect(resultados.length).toBeGreaterThan(0)
    expect(resultados[0].documento).toMatch(/Manual digital/i)
    expect(resultados[0].fragmento).toMatch(/periodización/i)
  })

  it('la búsqueda no inventa resultados con términos inexistentes', () => {
    const resultados = buscarEnBiblioteca('zzzqwerty inexistente', documentosDelRepositorio())
    expect(resultados).toHaveLength(0)
  })

  it('el contexto documental para Gemini incluye fuentes y fragmentos', () => {
    const contexto = contextoDocumental('periodización fuerza')
    expect(contexto).toContain('FUENTES DOCUMENTALES DISPONIBLES')
    expect(contexto).toContain('FRAGMENTOS RECUPERADOS')
    expect(contexto).toContain('Anselmi')
    expect(contexto).toContain('Nunca inventes citas ni páginas')
  })

  it('importa y elimina documentos del usuario (solo los suyos)', () => {
    const doc = importarDocumento({
      titulo: 'Notas de periodización',
      autor: 'Freddy Alejandro',
      contenido: 'Semana de carga alta y semana de descarga para el arquero. '.repeat(3),
      origen: 'notas.txt',
    })
    expect(doc.palabras).toBeGreaterThan(10)
    expect(cargarImportados()).toHaveLength(1)
    expect(cargarTextos().length).toBe(documentosDelRepositorio().length + 1)

    eliminarDocumento(doc.id)
    expect(cargarImportados()).toHaveLength(0)
  })

  it('no permite eliminar documentos del repositorio', () => {
    const repo = documentosDelRepositorio()[0]
    expect(() => eliminarDocumento(repo.id)).toThrow(/repositorio/)
  })

  it('rechaza archivos demasiado cortos al importar', () => {
    expect(() => importarDocumento({ titulo: 'X', autor: '', contenido: 'corto' })).toThrow(
      /demasiado corto/,
    )
  })
})
