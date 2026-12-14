// ============================================================
// ARQUERO PRO — Biblioteca de conocimientos deportivos.
//
// Fuentes:
//  1) documentos del repositorio (conocimientos/*.txt) → se
//     cargan automáticamente al compilar. Incluyen el texto de
//     los tres libros de Horacio E. Anselmi:
//       · Manual de Fuerza, Potencia y Acondicionamiento Físico
//       · Actualizaciones sobre entrenamiento de la potencia
//       · Cantidad de Calidad (texto por OCR del escaneo)
//  2) documentos importados por el usuario (localStorage);
//  3) referencias bibliográficas verificables.
//
// Las citas SIEMPRE indican libro y página, y la página se
// localiza en el texto real con el marcador [página N]; nunca
// se escribe una página "a mano" sin comprobarla.
// ============================================================

// ------------------------------------------------------------
// 1) Documentos incluidos en el repositorio (Vite los empaqueta)
// ------------------------------------------------------------
const ARCHIVOS_REPO = import.meta.glob('../conocimientos/*.txt', {
  query: '?raw',
  import: 'default',
  eager: true,
})

function parsearEncabezado(contenido, ruta) {
  const lineas = contenido.split('\n').slice(0, 8)
  let titulo = ''
  let autor = ''
  let nota = ''
  for (const linea of lineas) {
    const mTitulo = linea.match(/^T[ií]tulo:\s*(.+)$/i)
    const mAutor = linea.match(/^Autor:\s*(.+)$/i)
    const mNota = linea.match(/^Nota:\s*(.+)$/i)
    if (mTitulo && !titulo) titulo = mTitulo[1].trim()
    if (mAutor && !autor) autor = mAutor[1].trim()
    if (mNota && !nota) nota = mNota[1].trim()
  }
  const nombreArchivo = ruta.split('/').pop().replace(/\.txt$/i, '')
  return {
    titulo: titulo || nombreArchivo,
    autor: autor || 'Sin autor declarado',
    nota,
  }
}

/** Libros de Horacio Anselmi cargados en conocimientos/ (clave → patrón de ruta). */
export const LIBROS_ANSELMI = {
  manual: {
    clave: 'manual',
    titulo: 'Manual de Fuerza, Potencia y Acondicionamiento Físico',
    autor: 'Horacio E. Anselmi',
    patron: /anselmi-manual/i,
    corto: 'Manual de Fuerza, Potencia y Acondicionamiento Físico',
  },
  actualizaciones: {
    clave: 'actualizaciones',
    titulo: 'Actualizaciones sobre entrenamiento de la potencia',
    autor: 'Horacio E. Anselmi',
    patron: /anselmi-actualizaciones-potencia/i,
    corto: 'Actualizaciones sobre entrenamiento de la potencia',
  },
  cantidad: {
    clave: 'cantidad',
    titulo: 'Cantidad de Calidad (el arte de la preparación física)',
    autor: 'Horacio E. Anselmi',
    patron: /anselmi-cantidad-de-calidad/i,
    corto: 'Cantidad de Calidad',
  },
}

/** Clave de libro ('manual' | 'actualizaciones' | 'cantidad') según la ruta. */
export function libroDeRuta(ruta) {
  for (const [clave, info] of Object.entries(LIBROS_ANSELMI)) {
    if (info.patron.test(ruta || '')) return clave
  }
  return ''
}

let cacheRepo = null

/** Documentos .txt incluidos en la carpeta conocimientos/ del repositorio. */
export function documentosDelRepositorio() {
  if (cacheRepo) return cacheRepo
  cacheRepo = Object.entries(ARCHIVOS_REPO).map(([ruta, contenido]) => {
    const texto = String(contenido || '')
    const { titulo, autor, nota } = parsearEncabezado(texto, ruta)
    return {
      id: `repo:${ruta}`,
      titulo,
      autor,
      origen: 'repositorio',
      soloLectura: true,
      ruta,
      libro: libroDeRuta(ruta),
      notaOcr: nota,
      caracteres: texto.length,
      palabras: texto.split(/\s+/).filter(Boolean).length,
      agregado: '',
      contenido: texto,
    }
  })
  return cacheRepo
}

/** ¿Se cargó ya el texto completo del manual en conocimientos/? */
export function manualAnselmiCargado() {
  return documentosDelRepositorio().some(
    d => LIBROS_ANSELMI.manual.patron.test(d.ruta) && d.palabras > 500,
  )
}

/** Claves de los libros de Anselmi realmente cargados (con texto, no solo referencia). */
export function librosAnselmiCargados() {
  const docs = documentosDelRepositorio()
  return Object.keys(LIBROS_ANSELMI).filter(clave =>
    docs.some(d => d.libro === clave && d.palabras > 500),
  )
}

/** Documento del libro indicado, si está cargado. */
function documentoDeLibro(clave) {
  const info = LIBROS_ANSELMI[clave]
  if (!info) return null
  return documentosDelRepositorio().find(d => info.patron.test(d.ruta)) || null
}

// ------------------------------------------------------------
// 2) Referencias bibliográficas (metadatos verificables)
// ------------------------------------------------------------
export const REFERENCIAS = [
  {
    id: 'anselmi-manual',
    claveLibro: 'manual',
    titulo: 'Manual de Fuerza, Potencia y Acondicionamiento Físico',
    autor: 'Horacio E. Anselmi · ISBN 950-43-7504-9',
    tipo: 'Referencia metodológica principal',
    estado: 'documento-no-incluido',
    nota:
      'Referencia principal declarada por el proyecto. Cuando su texto está cargado en conocimientos/, el entrenador y el borrador local lo citan con libro y página.',
  },
  {
    id: 'anselmi-actualizaciones',
    claveLibro: 'actualizaciones',
    titulo: 'Actualizaciones sobre entrenamiento de la potencia',
    autor: 'Horacio E. Anselmi',
    tipo: 'Referencia metodológica',
    estado: 'documento-no-incluido',
    nota:
      'Capítulos sobre potencia en el deporte, zona media, biomecánica, pliometría, principiantes, valoración y planificación de la sobrecarga.',
  },
  {
    id: 'anselmi-cantidad-calidad',
    claveLibro: 'cantidad',
    titulo: 'Cantidad de Calidad (el arte de la preparación física)',
    autor: 'Horacio E. Anselmi (2011)',
    tipo: 'Referencia metodológica',
    estado: 'documento-no-incluido',
    nota:
      'Texto obtenido por reconocimiento óptico (OCR) del PDF escaneado del repositorio: puede contener errores menores de transcripción. Se usa para fundamentar y localizar pasajes, no para citas literales extensas.',
  },
  {
    id: 'criterios-arquero-pro',
    titulo: 'Criterios de planificación de ARQUERO PRO',
    autor: 'Proyecto ARQUERO PRO (a partir de Modelfile.v2)',
    tipo: 'Reglas internas del proyecto',
    estado: 'incluido',
    nota:
      'Reglas de seguridad y periodización usadas por el entrenador. Las que citan a Anselmi se apoyan en los textos cargados; el resto son criterios propios del proyecto.',
  },
]

/** Referencias con el estado real según los documentos cargados. */
export function obtenerReferencias() {
  const cargados = librosAnselmiCargados()
  return REFERENCIAS.map(r => {
    if (!r.claveLibro) return r
    const info = LIBROS_ANSELMI[r.claveLibro]
    const doc = documentoDeLibro(r.claveLibro)
    const incluido = cargados.includes(r.claveLibro)
    return {
      ...r,
      titulo: doc?.titulo || info.titulo,
      estado: incluido ? 'incluido' : 'documento-no-incluido',
      nota: incluido
        ? `Texto cargado (${doc.palabras.toLocaleString('es-CO')} palabras). El entrenador lo cita con libro y página.${
            /OCR/i.test(doc.notaOcr || '') ? ' Texto por OCR: puede contener errores menores.' : ''
          }`
        : r.nota,
    }
  })
}

// Reglas internas derivadas de Modelfile.v2 y contrastadas con los textos
// de Horacio E. Anselmi cargados en conocimientos/.
export const CRITERIOS_PROYECTO = [
  'La pretemporada permite progresión de cargas, no entrenamiento máximo diario.',
  'No programar fuerza máxima intensa en días consecutivos.',
  'No prescribir pruebas de 1RM sin evaluación previa y supervisión.',
  'No proponer alturas de salto sin conocer la capacidad del deportista.',
  'Alternar estímulos exigentes con recuperación suficiente.',
  'Si faltan datos de intensidad, experiencia, lesiones o recuperación, solicitarlos antes de fijar cargas.',
  'Distinguir siempre una propuesta de un entrenamiento realizado.',
  'Priorizar la calidad del movimiento y la progresión sobre el volumen.',
  'Incluir trabajo preventivo de hombros, tronco, cadera y zona posterior.',
  'Citar a Horacio E. Anselmi solo con libro y página verificados en los textos de conocimientos/; nunca inventar citas, páginas ni cargas.',
  'La fuerza aplicada en tiempos largos no garantiza fuerza explosiva: la potencia se entrena con acciones rápidas y tiempos cortos (Manual, pág. 9).',
  'En la iniciación a la potencia son útiles las cargas ligeras (25–30 % del máximo) ejecutadas a la máxima velocidad (Actualizaciones, pág. 15).',
  'La zona media es el nexo entre la potencia del tren inferior y la del tren superior (Actualizaciones, pág. 25).',
  'Los esfuerzos unipodales exigen solidez de la pelvis; la sentadilla en dos piernas no entrena esa capacidad (Cantidad de Calidad, pág. 50).',
  'Trabajo pliométrico con progresión: valorar pie, simetría de piernas y tiempo de contacto antes de aumentar impacto (Actualizaciones, págs. 86–87).',
  'Compensar la musculatura contralateral y cuidar el manguito rotador en la articulación del hombro (Manual, pág. 173; Actualizaciones, pág. 115).',
  'Alternar semanas de carga con semanas de descarga para propiciar la supercompensación (Actualizaciones, pág. 161).',
]

// ------------------------------------------------------------
// 3) Documentos importados por el usuario (localStorage)
// ------------------------------------------------------------
const CLAVE_BIBLIOTECA = 'arqueroProBibliotecaTextos'

export function cargarImportados() {
  try {
    const texto = localStorage.getItem(CLAVE_BIBLIOTECA)
    const lista = texto ? JSON.parse(texto) : []
    return Array.isArray(lista) ? lista : []
  } catch {
    return []
  }
}

/** Todos los documentos consultables: repositorio + importados. */
export function cargarTextos() {
  return [...documentosDelRepositorio(), ...cargarImportados()]
}

function guardarImportados(lista) {
  localStorage.setItem(CLAVE_BIBLIOTECA, JSON.stringify(lista))
  return lista
}

export function importarDocumento({ titulo, autor, contenido, origen }) {
  const texto = (contenido || '').trim()
  if (texto.length < 50) {
    throw new Error('El documento está vacío o demasiado corto para indexarlo.')
  }
  const doc = {
    id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    titulo: (titulo || 'Documento sin título').trim(),
    autor: (autor || 'Sin autor declarado').trim(),
    origen: origen || 'importado',
    caracteres: texto.length,
    palabras: texto.split(/\s+/).length,
    agregado: new Date().toISOString(),
    contenido: texto,
  }
  const lista = cargarImportados()
  guardarImportados([doc, ...lista])
  return doc
}

export function eliminarDocumento(id) {
  if (String(id).startsWith('repo:')) {
    throw new Error('Los documentos del repositorio no se pueden eliminar desde la aplicación.')
  }
  guardarImportados(cargarImportados().filter(d => d.id !== id))
}

// ------------------------------------------------------------
// 4) Páginas: [página N] dentro del texto
// ------------------------------------------------------------
const cachePaginas = new Map()

/** Mapa de marcadores [página N] → posición, para citar con página real. */
function mapaDePaginas(doc) {
  if (cachePaginas.has(doc.id)) return cachePaginas.get(doc.id)
  const marcas = []
  const re = /\[p[aá]gina\s+(\d+)\]/gi
  let m
  while ((m = re.exec(doc.contenido || ''))) {
    marcas.push({ pos: m.index, pagina: Number(m[1]) })
  }
  cachePaginas.set(doc.id, marcas)
  return marcas
}

/** Número de página del documento en la posición dada (o null si no hay marcadores). */
export function paginaEnPosicion(doc, posicion) {
  const marcas = mapaDePaginas(doc)
  if (!marcas.length) return null
  let pagina = null
  for (const marca of marcas) {
    if (marca.pos > posicion) break
    pagina = marca.pagina
  }
  return pagina ?? marcas[0].pagina
}

export function tienePaginas(doc) {
  return mapaDePaginas(doc).length > 0
}

// ------------------------------------------------------------
// 5) Recuperación de información (búsqueda por relevancia)
// ------------------------------------------------------------
const MAPA_ACENTOS = {
  á: 'a', à: 'a', ä: 'a', â: 'a', ã: 'a',
  é: 'e', è: 'e', ë: 'e', ê: 'e',
  í: 'i', ì: 'i', ï: 'i', î: 'i',
  ó: 'o', ò: 'o', ö: 'o', ô: 'o', õ: 'o',
  ú: 'u', ù: 'u', ü: 'u', û: 'u',
  ñ: 'n', ç: 'c',
}

/** Minúsculas y sin tildes manteniendo la longitud (los índices siguen valiendo). */
function normalizar(texto) {
  return String(texto || '')
    .toLowerCase()
    .replace(/[áàäâãéèëêíìïîóòöôõúùüûñç]/g, c => MAPA_ACENTOS[c] || c)
}

function compactar(texto) {
  return normalizar(texto).replace(/[^a-z0-9]/g, '')
}

const PALABRAS_VACIAS = new Set([
  'que', 'con', 'para', 'por', 'los', 'las', 'una', 'uno', 'unos', 'unas', 'del',
  'como', 'sin', 'mas', 'sus', 'entre', 'desde', 'sobre', 'este', 'esta', 'esto',
  'estos', 'estas', 'otro', 'otra', 'otros', 'otras', 'todo', 'toda', 'todos',
  'todas', 'cuando', 'donde', 'porque', 'pero', 'segun', 'cada', 'muy', 'menos',
  'hay', 'son', 'fue', 'ser', 'estar', 'tiene', 'tener', 'hacer', 'puede',
  'pueden', 'debe', 'deben', 'hacia', 'hasta', 'solo', 'tambien', 'enfocado',
  'enfocada', 'priorizando', 'priorizar', 'rutina', 'ejercicio', 'ejercicios',
])

// Equivalencias sencillas para que una frase cotidiana encuentre el vocabulario
// de los libros (p. ej. «core» → «zona media»). No inventa contenido: solo
// amplía los términos buscados dentro del texto real.
const EQUIVALENCIAS = [
  { patron: /blindaje|blindar|proteccion|prevenir|prevencion/i, terminos: ['manguito rotador', 'estabilidad', 'prevencion'] },
  { patron: /core\b/i, terminos: ['zona media', 'oblicuos'] },
  { patron: /pliometr/i, terminos: ['pliometria', 'fuerza reactiva', 'salto'] },
  { patron: /empuje/i, terminos: ['empuje', 'lanzamiento', 'lagartijas con aplauso'] },
  { patron: /explosiv/i, terminos: ['explosiva', 'potencia'] },
  { patron: /unilateral|unipodal|una pierna/i, terminos: ['unipodal', 'una sola pierna'] },
]

/** Raíz de búsqueda: los términos largos se buscan por prefijo (explosiv → explosiva). */
function raizDe(termino) {
  return termino.length >= 7 ? termino.slice(0, 6) : termino
}

function terminosDeConsulta(consulta) {
  const base = normalizar(consulta)
    .split(/[^a-z0-9]+/)
    .filter(t => t.length > 2 && !PALABRAS_VACIAS.has(t))
  const lista = []
  const vistos = new Set()
  const agregar = t => {
    const clave = raizDe(t)
    if (!clave || vistos.has(clave)) return
    vistos.add(clave)
    lista.push({ termino: t, raiz: clave })
  }
  base.forEach(agregar)
  for (const eq of EQUIVALENCIAS) {
    if (eq.patron.test(consulta || '')) eq.terminos.forEach(t => agregar(normalizar(t)))
  }
  return lista
}

const VENTANA_ANTES = 240
const VENTANA_DESPUES = 340

/**
 * Busca fragmentos relevantes en los documentos consultables.
 * Devuelve, por fragmento: documento, autor, libro, página real, término y texto.
 * Si no hay coincidencias devuelve [] (nunca inventa contenido).
 */
export function buscarEnBiblioteca(consulta, documentos = cargarTextos(), maxFragmentos = 6) {
  const terminos = terminosDeConsulta(consulta)
  if (!terminos.length) return []

  const candidatos = []
  for (const doc of documentos) {
    const contenido = normalizar(doc.contenido || '')
    if (!contenido) continue
    for (const { termino, raiz } of terminos) {
      let desde = 0
      let apariciones = 0
      while (apariciones < 80) {
        const idx = contenido.indexOf(raiz, desde)
        if (idx === -1) break
        apariciones += 1
        candidatos.push({
          doc,
          idx,
          termino,
          contenido,
          inicio: Math.max(0, idx - VENTANA_ANTES),
          fin: Math.min(doc.contenido.length, idx + VENTANA_DESPUES),
        })
        desde = idx + raiz.length
      }
    }
  }
  if (!candidatos.length) return []

  // Puntuación: cuántos términos distintos de la consulta aparecen en la ventana.
  for (const c of candidatos) {
    const ventana = c.contenido.slice(c.inicio, c.fin)
    let distintos = 0
    for (const { raiz } of terminos) {
      if (ventana.includes(raiz)) distintos += 1
    }
    c.puntaje = distintos
  }
  candidatos.sort((a, b) => b.puntaje - a.puntaje || a.idx - b.idx)

  const resultados = []
  const aceptar = (c, topePorDoc, ocupados) => {
    if (resultados.length >= maxFragmentos) return false
    if (topePorDoc) {
      const cuenta = resultados.filter(r => r.docId === c.doc.id).length
      if (cuenta >= topePorDoc) return false
    }
    for (const [id, tramos] of ocupados) {
      if (id !== c.doc.id) continue
      for (const [ini, fin] of tramos) {
        if (c.inicio <= fin + 320 && fin >= ini - 320) return false
      }
    }
    const texto = c.doc.contenido
      .slice(c.inicio, c.fin)
      .replace(/\[p[aá]gina\s+\d+\]/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (!texto) return false
    const libro = LIBROS_ANSELMI[c.doc.libro]
    resultados.push({
      docId: c.doc.id,
      documento: c.doc.titulo,
      autor: c.doc.autor,
      libro: libro ? libro.clave : '',
      libroTitulo: libro ? libro.corto : '',
      pagina: paginaEnPosicion(c.doc, c.idx),
      fragmento: (c.inicio > 0 ? '…' : '') + texto + (c.fin < texto.length ? '…' : ''),
      termino: c.termino,
      puntaje: c.puntaje,
    })
    const tramos = ocupados.get(c.doc.id) || []
    tramos.push([c.inicio, c.fin])
    ocupados.set(c.doc.id, tramos)
    return true
  }

  const ocupados = new Map()
  // Primera pasada: diversidad (máximo 2 por documento).
  for (const c of candidatos) aceptar(c, 2, ocupados)
  // Segunda pasada: completar con los mejores restantes.
  if (resultados.length < maxFragmentos) {
    for (const c of candidatos) aceptar(c, 0, ocupados)
  }
  return resultados.map(r => ({
    documento: r.documento,
    autor: r.autor,
    libro: r.libro,
    libroTitulo: r.libroTitulo,
    pagina: r.pagina,
    fragmento: r.fragmento,
    termino: r.termino,
    puntaje: r.puntaje,
  }))
}

// ------------------------------------------------------------
// 6) Citas verificables de Anselmi (ancla localizada en el texto)
// ------------------------------------------------------------
// Cada cita guarda el texto-ancla que debe existir en el libro. La página se
// obtiene del marcador [página N] del propio documento: si el ancla no se
// encuentra, la cita NO se devuelve (nunca se inventa una página).
export const NOMBRE_CORTO = {
  manual: 'Manual',
  actualizaciones: 'Actualizaciones',
  cantidad: 'Cantidad de Calidad',
}

export const CITAS_ANSELMI = [
  {
    id: 'potencia-tiempos-cortos',
    libro: 'manual',
    clave: 'potencia explosiva velocidad tiempo fuerza empuje',
    ancla: 'demanda del cerebro una intensidad de estímulo de 50Hz',
    uso: 'La potencia exige aplicar fuerza en tiempos cortos (estímulo neural de 50 Hz en unos 900 ms; por encima de 100 Hz en acciones más veloces).',
  },
  {
    id: 'potencia-25-30',
    libro: 'actualizaciones',
    clave: 'potencia explosiva velocidad carga iniciacion principiante empuje',
    ancla: 'Las intensidades comprendidas entre el 25-30%',
    uso: 'Cargas del 25–30 % ejecutadas a la máxima velocidad reclutan fibras explosivas y son clave para iniciar el trabajo de potencia.',
  },
  {
    id: 'pliometria-reactiva',
    libro: 'actualizaciones',
    clave: 'pliometria saltabilidad salto reactiva',
    ancla: 'generaron una fuerza reactiva que pasó a incrementar las máximas posibilidades de fuerza',
    uso: 'En pliometría, el ciclo estiramiento-acortamiento genera fuerza reactiva que suma a la fuerza máxima.',
  },
  {
    id: 'pliometria-caracteristicas',
    libro: 'actualizaciones',
    clave: 'pliometria saltabilidad salto aterrizaje columna core zona media',
    ancla: 'La columna vertebral es el mecanismo que da estabilidad y soporte a las acciones de fuerza',
    uso: 'El entrenamiento pliométrico exige estabilidad de la columna y control del aterrizaje antes de aumentar el impacto.',
  },
  {
    id: 'pliometria-simetria',
    libro: 'actualizaciones',
    clave: 'pliometria saltabilidad simetria lesion piernas progresion',
    ancla: 'Debe controlarse también la condición de simetría de las piernas',
    uso: 'Antes de progresar en pliometría se valora el pie y la simetría entre piernas.',
  },
  {
    id: 'zona-media-eje',
    libro: 'actualizaciones',
    clave: 'zona media core tronco abdominales estabilidad',
    ancla: 'El tronco es el límite vinculante entre las posibilidades de potencia del tren superior y del tren inferior',
    uso: 'La zona media es el nexo que transfiere la potencia del tren inferior al tren superior.',
  },
  {
    id: 'unipodal-pelvis',
    libro: 'cantidad',
    clave: 'unilateral unipodal pierna tren inferior pelvis cadera',
    ancla: 'Los esfuerzos unipodales necesitan transmitir la potencia de las piernas',
    uso: 'Los esfuerzos unipodales exigen solidez de la pelvis; la sentadilla en dos piernas no entrena esa capacidad.',
  },
  {
    id: 'empuje-lanzamientos',
    libro: 'manual',
    clave: 'empuje lanzamiento medicinal pectoral tren superior',
    ancla: 'transferencia con lagartijas con aplauso o lanzamiento de pelotas medicinales',
    uso: 'Tras el trabajo de empuje (press de banca, pectoral) se transfiere con lagartijas con aplauso o lanzamientos de pelota medicinal.',
  },
  {
    id: 'empuje-pliometrico',
    libro: 'manual',
    clave: 'empuje lagartijas pliometria tren superior',
    ancla: 'Las lagartijas con aplauso son un gran ejercicio pliométrico para el tren superior',
    uso: 'El empuje pliométrico exige tiempos de contacto muy cortos: se ajusta la dificultad antes que el volumen.',
  },
  {
    id: 'hombro-manguito',
    libro: 'manual',
    clave: 'hombro manguito rotador blindaje prevencion escapular',
    ancla: 'trabajo compensatorio de la articulación del hombro y del manguito rotador',
    uso: 'El trabajo compensatorio del hombro y del manguito rotador protege la articulación y se planifica de forma específica.',
  },
  {
    id: 'cadera-gluteo',
    libro: 'actualizaciones',
    clave: 'cadera gluteo blindaje estabilidad desaceleracion',
    ancla: 'El glúteo mayor además de ser un poderoso extensor de cadera es rotador externo',
    uso: 'El glúteo mayor extiende y rota externamente la cadera: es estabilizador y desacelerador de la cadera.',
  },
  {
    id: 'carga-descarga',
    libro: 'actualizaciones',
    clave: 'descarga recuperacion planificacion semana carga',
    ancla: 'una semana de carga por una de descarga',
    uso: 'Alternar una semana de carga con una de descarga propicia la supercompensación.',
  },
  {
    id: 'calidad-cantidad',
    libro: 'actualizaciones',
    clave: 'calidad cantidad volumen intensidad',
    ancla: 'adjudicar una calidad a la cantidad',
    uso: 'El peso medio permite juzgar la calidad de la carga, no solo el volumen.',
  },
]

const cachePaginasCompactas = new Map()

/** Páginas del documento con el texto compactado (para localizar anclas del OCR). */
function paginasCompactas(doc) {
  if (cachePaginasCompactas.has(doc.id)) return cachePaginasCompactas.get(doc.id)
  const texto = doc.contenido || ''
  const partes = texto.split(/\[p[aá]gina\s+(\d+)\]/i)
  const paginas = []
  // partes = [antes, num, texto, num, texto, ...]
  for (let i = 1; i < partes.length; i += 2) {
    paginas.push({ pagina: Number(partes[i]), compacto: compactar(partes[i + 1] || '') })
  }
  if (!paginas.length) paginas.push({ pagina: null, compacto: compactar(texto) })
  cachePaginasCompactas.set(doc.id, paginas)
  return paginas
}

/** Localiza una cita por su ancla en el libro real. Devuelve null si no existe. */
export function citaVerificada(id) {
  const cita = CITAS_ANSELMI.find(c => c.id === id)
  if (!cita) return null
  const doc = documentoDeLibro(cita.libro)
  if (!doc || doc.palabras <= 500) return null
  const ancla = compactar(cita.ancla)
  if (!ancla) return null
  for (const { pagina, compacto } of paginasCompactas(doc)) {
    if (compacto.includes(ancla)) {
      return {
        id: cita.id,
        libro: cita.libro,
        libroTitulo: NOMBRE_CORTO[cita.libro],
        tituloCompleto: LIBROS_ANSELMI[cita.libro].titulo,
        autor: LIBROS_ANSELMI[cita.libro].autor,
        pagina,
        uso: cita.uso,
        ruta: doc.ruta,
      }
    }
  }
  return null
}

const CITAS_BASE = ['potencia-tiempos-cortos', 'potencia-25-30', 'carga-descarga']

/**
 * Citas verificadas relevantes para la consulta (por palabras clave) más las
 * nucleares de potencia y descarga. Sirve para que el entrenador reciba
 * siempre los principios base de Anselmi con su página real.
 */
export function citasRelevantes(consulta, maximo = 6) {
  const texto = normalizar(consulta || '')
  const seleccion = []
  for (const cita of CITAS_ANSELMI) {
    const palabras = (cita.clave || '').split(/\s+/).filter(Boolean)
    if (palabras.some(p => texto.includes(raizDe(p)))) seleccion.push(cita.id)
  }
  for (const id of CITAS_BASE) {
    if (!seleccion.includes(id)) seleccion.push(id)
  }
  return citasAnselmi(seleccion).slice(0, maximo)
}

/** Citas verificadas para la lista de ids dada (omite las no verificables). */
export function citasAnselmi(ids = []) {
  return ids.map(citaVerificada).filter(Boolean)
}

// ------------------------------------------------------------
// 7) Contexto documental para el entrenador IA
// ------------------------------------------------------------
const MAX_FRAGMENTOS_CONTEXTO = 8

/**
 * Bloque de contexto documental para el prompt del entrenador IA.
 * Respeta `maxCaracteres` descartando fragmentos completos (no corta a mitad).
 */
export function contextoDocumental(consulta, maxCaracteres = 9000) {
  const docs = cargarTextos()
  const fragments = buscarEnBiblioteca(consulta, docs, MAX_FRAGMENTOS_CONTEXTO)
  const refs = obtenerReferencias()
  const lineas = [
    'FUENTES DOCUMENTALES DISPONIBLES:',
    ...refs.map(
      r => `- ${r.titulo} (${r.autor}) [${r.estado === 'incluido' ? 'disponible' : 'NO disponible en el proyecto'}]`,
    ),
  ]
  if (docs.length) {
    lineas.push(
      `Documentos cargados: ${docs
        .map(d => `${d.titulo} (${d.palabras} palabras${d.origen === 'repositorio' ? ', repositorio' : ''})`)
        .join('; ')}.`,
    )
  } else {
    lineas.push('No hay documentos cargados: NO cites autores.')
  }
  if (fragments.length) {
    lineas.push(
      'FRAGMENTOS RECUPERADOS (cita SOLO con estas páginas, indicando libro y página; si un fragmento no está aquí, no lo atribuyas a Anselmi):',
    )
    const cabecera = lineas.join('\n')
    const presupuesto = Math.max(1200, maxCaracteres - cabecera.length - 1400)
    let usados = 0
    let añadidos = 0
    for (const f of fragments) {
      const pag = f.pagina ? `pág. ${f.pagina}` : 'sin página'
      const linea = `• [${f.libroTitulo || f.documento} — ${f.autor}, ${pag}] "${f.fragmento}"`
      if (usados + linea.length > presupuesto && añadidos > 0) break
      lineas.push(linea)
      usados += linea.length
      añadidos += 1
    }
    if (añadidos === 0) {
      lineas.push('(Sin fragmentos que quepan en el presupuesto de contexto: NO atribuyas nada a Anselmi.)')
    }
    const claves = citasRelevantes(consulta, 6)
    if (claves.length) {
      lineas.push('PASAJES CLAVE VERIFICADOS DE ANSELMI (puedes citarlos con libro y página tal como aparecen):')
      for (const c of claves) {
        lineas.push(`• (${c.libroTitulo}, pág. ${c.pagina}) — ${c.uso}`)
      }
    }
  } else {
    lineas.push(
      'Sin fragmentos recuperados para esta consulta: responde con criterios generales y NO atribuyas nada a Anselmi.',
    )
  }
  lineas.push(
    'REGLA: diferencia siempre entre información documental y tu propia interpretación. Nunca inventes citas ni páginas.',
  )
  return lineas.join('\n')
}

/**
 * Páginas realmente recuperadas para una consulta: sirve para comprobar que
 * las citas devueltas por la IA existen en el texto y descartar las inventadas.
 */
export function paginasRecuperadas(consulta, maxFragmentos = MAX_FRAGMENTOS_CONTEXTO) {
  const deTexto = buscarEnBiblioteca(consulta, documentosDelRepositorio(), maxFragmentos)
    .filter(f => f.libro && Number.isInteger(f.pagina))
    .map(f => ({ libro: f.libro, libroTitulo: f.libroTitulo, pagina: f.pagina }))
  const deClaves = citasRelevantes(consulta, 6).map(c => ({
    libro: c.libro,
    libroTitulo: c.libroTitulo,
    pagina: c.pagina,
  }))
  const vistas = new Set()
  return [...deTexto, ...deClaves].filter(p => {
    const k = `${p.libro}:${p.pagina}`
    if (vistas.has(k)) return false
    vistas.add(k)
    return true
  })
}

/** Clave para comparar una cita (libro + página) sin depender de mayúsculas ni del título. */
export function claveCita(libro, pagina) {
  const l = normalizar(libro || '').replace(/[^a-z0-9]/g, '')
  let clave = l
  if (/manual|fuerzaypotencia|fuerza,?potencia/.test(l)) clave = 'manual'
  else if (/actualizacion/.test(l)) clave = 'actualizaciones'
  else if (/cantidad/.test(l)) clave = 'cantidad'
  return `${clave}:${Number(pagina)}`
}
