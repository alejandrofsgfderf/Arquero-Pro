// Pruebas de la biblioteca: libros de Anselmi del repositorio (conocimientos/),
// importados, búsqueda recuperable con libro+página, citas verificables y
// contexto para el entrenador IA.
import { beforeEach, describe, expect, it } from 'vitest'
import {
  documentosDelRepositorio,
  manualAnselmiCargado,
  librosAnselmiCargados,
  obtenerReferencias,
  cargarTextos,
  cargarImportados,
  importarDocumento,
  eliminarDocumento,
  buscarEnBiblioteca,
  contextoDocumental,
  paginaEnPosicion,
  citaVerificada,
  citasAnselmi,
  claveCita,
  paginasRecuperadas,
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

  it('los tres libros de Anselmi están cargados como texto real', () => {
    expect(manualAnselmiCargado()).toBe(true)
    expect(librosAnselmiCargados().sort()).toEqual(['actualizaciones', 'cantidad', 'manual'])
    const docs = documentosDelRepositorio()
    for (const ruta of [
      'anselmi-manual-fuerza-potencia.txt',
      'anselmi-actualizaciones-potencia.txt',
      'anselmi-cantidad-de-calidad.txt',
    ]) {
      const doc = docs.find(d => d.ruta.includes(ruta))
      expect(doc, ruta).toBeTruthy()
      expect(doc.palabras).toBeGreaterThan(5000)
      expect(doc.autor).toMatch(/Horacio E\. Anselmi/i)
      // Marcadores de página para citar con página verificable
      expect(doc.contenido).toMatch(/\[página \d+\]/)
    }
  })

  it('las referencias declaran los tres libros como disponibles', () => {
    const refs = obtenerReferencias()
    for (const id of ['anselmi-manual', 'anselmi-actualizaciones', 'anselmi-cantidad-calidad']) {
      const ref = refs.find(r => r.id === id)
      expect(ref, id).toBeTruthy()
      expect(ref.estado).toBe('incluido')
      expect(ref.nota).toMatch(/libro y página/i)
    }
    const criterios = refs.find(r => r.id === 'criterios-arquero-pro')
    expect(criterios.estado).toBe('incluido')
  })

  it('la búsqueda recupera fragmentos con libro y página del texto real', () => {
    const resultados = buscarEnBiblioteca('potencia explosiva pliometría', documentosDelRepositorio())
    expect(resultados.length).toBeGreaterThan(0)
    const ans = resultados.filter(r => r.libro)
    expect(ans.length).toBeGreaterThan(0)
    expect(ans[0].autor).toMatch(/Anselmi/)
    expect(ans[0].pagina).toBeGreaterThan(0)
    // La página es la del marcador real: comprobación directa
    const doc = documentosDelRepositorio().find(d => d.titulo === ans[0].documento)
    expect(doc).toBeTruthy()
    expect(paginaEnPosicion(doc, 0)).toBeGreaterThan(0)
  })

  it('la búsqueda no inventa resultados con términos inexistentes', () => {
    const resultados = buscarEnBiblioteca('zzzqwerty inexistente', documentosDelRepositorio())
    expect(resultados).toHaveLength(0)
  })

  it('las citas de Anselmi se localizan en el libro en la página indicada', () => {
    const citas = citasAnselmi([
      'potencia-tiempos-cortos',
      'potencia-25-30',
      'zona-media-eje',
      'unipodal-pelvis',
      'hombro-manguito',
      'carga-descarga',
    ])
    expect(citas).toHaveLength(6)
    expect(citas.find(c => c.id === 'potencia-tiempos-cortos').pagina).toBe(9)
    expect(citas.find(c => c.id === 'potencia-25-30').pagina).toBe(15)
    expect(citas.find(c => c.id === 'zona-media-eje').pagina).toBe(25)
    expect(citas.find(c => c.id === 'unipodal-pelvis').pagina).toBe(50)
    expect(citas.find(c => c.id === 'hombro-manguito').pagina).toBe(173)
    expect(citas.find(c => c.id === 'carga-descarga').pagina).toBe(161)
    // Una cita inexistente no se devuelve (no se inventa)
    expect(citaVerificada('inventada')).toBeNull()
  })

  it('claveCita normaliza libro y página', () => {
    expect(claveCita('Manual de Fuerza, Potencia y Acondicionamiento Físico', 9)).toBe('manual:9')
    expect(claveCita('(Actualizaciones, pág. 15)', 15)).toBe('actualizaciones:15')
    expect(claveCita('Cantidad de Calidad', 50)).toBe('cantidad:50')
  })

  it('el contexto documental cita libro y página y respeta el presupuesto', () => {
    const contexto = contextoDocumental('potencia explosiva pliometría empuje hombro', 9000)
    expect(contexto).toContain('FUENTES DOCUMENTALES DISPONIBLES')
    expect(contexto).toContain('FRAGMENTOS RECUPERADOS')
    expect(contexto).toContain('Anselmi')
    expect(contexto).toContain('pág.')
    expect(contexto).toContain('Nunca inventes citas ni páginas')
    expect(contexto.length).toBeLessThanOrEqual(9000 + 250)
  })

  it('paginasRecuperadas devuelve páginas reales de los libros', () => {
    const paginas = paginasRecuperadas('pliometría salto')
    expect(paginas.length).toBeGreaterThan(0)
    expect(paginas.every(p => ['manual', 'actualizaciones', 'cantidad'].includes(p.libro))).toBe(true)
    expect(paginas.every(p => Number.isInteger(p.pagina))).toBe(true)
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
