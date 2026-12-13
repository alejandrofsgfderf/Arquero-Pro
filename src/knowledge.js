// ============================================================
// ARQUERO PRO — Biblioteca de conocimientos deportivos.
//
// IMPORTANTE: el PDF/manual de Horacio E. Anselmi NO estaba
// incluido en este repositorio (no existen las carpetas
// agente/conocimientos/ ni agente/textos/). Por eso:
//   1) se conserva la referencia bibliográfica del proyecto;
//   2) se implementa importación de documentos de texto;
//   3) la búsqueda recuperable funciona sobre lo importado.
// No se inventan citas ni se atribuyen frases al autor.
// ============================================================

export const REFERENCIAS = [
  {
    id: 'anselmi-manual',
    titulo: 'Manual digital de fuerza, potencia y acondicionamiento físico',
    autor: 'Horacio E. Anselmi',
    tipo: 'Referencia metodológica del proyecto',
    estado: 'documento-no-incluido',
    nota:
      'Referencia principal declarada por el proyecto. El archivo original (Digital_de_FUERZA_POTENCIA_y_ACONDICIONA.pdf) no se encontró en este repositorio; importa el texto para habilitar citas verificables.',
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

const CLAVE_BIBLIOTECA = 'arqueroProBibliotecaTextos'

export function cargarTextos() {
  try {
    const texto = localStorage.getItem(CLAVE_BIBLIOTECA)
    const lista = texto ? JSON.parse(texto) : []
    return Array.isArray(lista) ? lista : []
  } catch {
    return []
  }
}

export function guardarTextos(lista) {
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
  const lista = cargarTextos()
  guardarTextos([doc, ...lista])
  return doc
}

export function eliminarDocumento(id) {
  guardarTextos(cargarTextos().filter(d => d.id !== id))
}

/**
 * Recuperación de información: recorta las pasajes que contienen
 * los términos de la consulta. Devuelve fragmentos con documento,
 * posición y texto — nunca inventa contenido.
 */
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
  const lineas = [
    'FUENTES DOCUMENTALES DISPONIBLES:',
    ...REFERENCIAS.map(
      r => `- ${r.titulo} (${r.autor}) [${r.estado === 'incluido' ? 'disponible' : 'NO incluido en el proyecto'}]`,
    ),
  ]
  if (docs.length) {
    lineas.push(
      `Documentos importados por el usuario: ${docs.map(d => `${d.titulo} (${d.palabras} palabras)`).join('; ')}.`,
    )
  } else {
    lineas.push('No hay documentos de texto importados: NO cites autores.')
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
