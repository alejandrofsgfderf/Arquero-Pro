// ============================================================
// ARQUERO PRO — Biblioteca de conocimientos deportivos.
//
// Fuentes:
//  1) documentos del repositorio (conocimientos/*.txt) → se
//     cargan automáticamente al compilar;
//  2) documentos importados por el usuario (localStorage);
//  3) referencias bibliográficas verificables.
//
// IMPORTANTE: el PDF/texto completo del manual de Horacio E.
// Anselmi NO estaba en el repositorio. No se incluyen citas
// textuales inventadas: se conserva la referencia verificable
// y el mecanismo para cargar el texto real cuando exista.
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
  const lineas = contenido.split('\n').slice(0, 6)
  let titulo = ''
  let autor = ''
  for (const linea of lineas) {
    const mTitulo = linea.match(/^T[ií]tulo:\s*(.+)$/i)
    const mAutor = linea.match(/^Autor:\s*(.+)$/i)
    if (mTitulo && !titulo) titulo = mTitulo[1].trim()
    if (mAutor && !autor) autor = mAutor[1].trim()
  }
  const nombreArchivo = ruta.split('/').pop().replace(/\.txt$/i, '')
  return {
    titulo: titulo || nombreArchivo,
    autor: autor || 'Sin autor declarado',
  }
}

let cacheRepo = null

/** Documentos .txt incluidos en la carpeta conocimientos/ del repositorio. */
export function documentosDelRepositorio() {
  if (cacheRepo) return cacheRepo
  cacheRepo = Object.entries(ARCHIVOS_REPO).map(([ruta, contenido]) => {
    const texto = String(contenido || '')
    const { titulo, autor } = parsearEncabezado(texto, ruta)
    return {
      id: `repo:${ruta}`,
      titulo,
      autor,
      origen: 'repositorio',
      soloLectura: true,
      ruta,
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
    d => /anselmi-manual/i.test(d.ruta) && d.palabras > 500,
  )
}

// ------------------------------------------------------------
// 2) Referencias bibliográficas (metadatos verificables)
// ------------------------------------------------------------
export const REFERENCIAS = [
  {
    id: 'anselmi-manual',
    titulo: 'Manual digital de fuerza, potencia y acondicionamiento físico',
    autor: 'Horacio E. Anselmi · ISBN 950-43-7504-9',
    tipo: 'Referencia metodológica del proyecto',
    estado: 'documento-no-incluido',
    nota:
      'Referencia principal declarada por el proyecto. La referencia bibliográfica verificable está incluida en conocimientos/anselmi-referencia-bibliografica.txt. El texto completo no estaba en el repositorio: al añadir conocimientos/anselmi-manual.txt el entrenador podrá citarlo con documento y página.',
  },
  {
    id: 'criterios-arquero-pro',
    titulo: 'Criterios de planificación de ARQUERO PRO',
    autor: 'Proyecto ARQUERO PRO (a partir de Modelfile.v2)',
    tipo: 'Reglas internas del proyecto',
    estado: 'incluido',
    nota:
      'Reglas de seguridad y periodización usadas por el entrenador. No son atribuibles a ningún autor externo.',
  },
]

/** Referencias con el estado real según los documentos cargados. */
export function obtenerReferencias() {
  const tieneManual = manualAnselmiCargado()
  return REFERENCIAS.map(r =>
    r.id === 'anselmi-manual'
      ? {
          ...r,
          estado: tieneManual ? 'incluido' : 'documento-no-incluido',
          nota: tieneManual
            ? 'Texto completo cargado desde conocimientos/anselmi-manual.txt: el entrenador puede citarlo indicando documento.'
            : r.nota,
        }
      : r,
  )
}

// Reglas internas derivadas de Modelfile.v2 del repositorio original.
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
  'No atribuir recomendaciones a Horacio Anselmi sin material verificable.',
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
// 4) Recuperación de información (búsqueda de fragmentos)
// ------------------------------------------------------------
export function buscarEnBiblioteca(consulta, documentos = cargarTextos(), maxFragmentos = 6) {
  const terminos = (consulta || '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(t => t.length > 2)
  if (!terminos.length) return []

  const resultados = []
  for (const doc of documentos) {
    const contenido = (doc.contenido || '').toLowerCase()
    for (const termino of terminos) {
      let desde = 0
      while (resultados.length < maxFragmentos) {
        const idx = contenido.indexOf(termino, desde)
        if (idx === -1) break
        const inicio = Math.max(0, idx - 220)
        const fin = Math.min(doc.contenido.length, idx + 320)
        const fragmento = doc.contenido.slice(inicio, fin).trim()
        resultados.push({
          documento: doc.titulo,
          autor: doc.autor,
          fragmento: (inicio > 0 ? '…' : '') + fragmento + (fin < doc.contenido.length ? '…' : ''),
          termino,
        })
        desde = idx + termino.length
        if (resultados.length >= maxFragmentos) break
      }
      if (resultados.length >= maxFragmentos) break
    }
    if (resultados.length >= maxFragmentos) break
  }
  return resultados
}

/** Bloque de contexto documental para el prompt del entrenador IA. */
export function contextoDocumental(consulta) {
  const docs = cargarTextos()
  const fragments = buscarEnBiblioteca(consulta, docs, 4)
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
    lineas.push('FRAGMENTOS RECUPERADOS (usa solo estos textos para citas):')
    for (const f of fragments) {
      lineas.push(`• [${f.documento}] "${f.fragmento}"`)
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
