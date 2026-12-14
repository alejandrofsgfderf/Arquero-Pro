import { useState } from 'react'
import { Panel, Campo, Boton, Aviso, Vacio, Insignia, confirmar } from '../ui.jsx'
import {
  obtenerReferencias,
  documentosDelRepositorio,
  CRITERIOS_PROYECTO,
  cargarTextos,
  cargarImportados,
  importarDocumento,
  eliminarDocumento,
  buscarEnBiblioteca,
  LIBROS_ANSELMI,
} from '../knowledge.js'

export default function Biblioteca() {
  const referencias = obtenerReferencias()
  const documentosRepo = documentosDelRepositorio()
  const [importados, setImportados] = useState(() => cargarImportados())
  const [consulta, setConsulta] = useState('')
  const [resultados, setResultados] = useState(null)
  const [aviso, setAviso] = useState(null)
  const [form, setForm] = useState({ titulo: '', autor: '' })

  function buscar(e) {
    e.preventDefault()
    if (!consulta.trim()) {
      setResultados(null)
      return
    }
    setResultados(buscarEnBiblioteca(consulta))
  }

  async function importarArchivo(evento) {
    const archivo = evento.target.files?.[0]
    if (!archivo) return
    setAviso(null)
    try {
      const contenido = await archivo.text()
      const doc = importarDocumento({
        titulo: form.titulo.trim() || archivo.name.replace(/\.[^.]+$/, ''),
        autor: form.autor.trim(),
        contenido,
        origen: archivo.name,
      })
      setImportados(cargarImportados())
      setAviso({
        tipo: 'exito',
        texto: `Documento importado: «${doc.titulo}» (${doc.palabras} palabras). Ya es consultable por el entrenador IA.`,
      })
      setForm({ titulo: '', autor: '' })
    } catch (error) {
      setAviso({ tipo: 'peligro', texto: error.message })
    } finally {
      evento.target.value = ''
    }
  }

  function borrar(id, titulo) {
    if (confirmar(`¿Eliminar el documento «${titulo}» de la biblioteca?`)) {
      try {
        eliminarDocumento(id)
      } catch (error) {
        setAviso({ tipo: 'peligro', texto: error.message })
        return
      }
      setImportados(cargarImportados())
      setResultados(null)
    }
  }

  return (
    <>
      <Panel
        titulo="Biblioteca de conocimientos deportivos"
        descripcion="Referencias verificables y documentos importados. El entrenador IA consulta estos textos antes de recomendar."
      >
        <div className="lista mb-18">
          {referencias.map(r => (
            <div key={r.id} className="fila">
              <div style={{ flex: 1, minWidth: 240 }}>
                <div className="fila-titulo">
                  {r.titulo}{' '}
                  <Insignia tono={r.estado === 'incluido' ? 'verde' : 'naranja'}>
                    {r.estado === 'incluido' ? 'disponible' : 'no incluido'}
                  </Insignia>
                </div>
                <div className="fila-detalle">
                  {r.autor} · {r.tipo}
                </div>
                <p className="texto-3 sin-margen" style={{ marginTop: 6 }}>
                  {r.nota}
                </p>
              </div>
            </div>
          ))}
        </div>

        <Aviso tipo="exito">
          <strong>Libros cargados:</strong> el entrenador (IA y borrador local) usa el texto de los
          tres libros de Horacio E. Anselmi que están en <code>conocimientos/</code> y los cita con
          <strong> libro y página</strong>: <em>Manual de Fuerza, Potencia y Acondicionamiento Físico</em>,{' '}
          <em>Actualizaciones sobre entrenamiento de la potencia</em> y <em>Cantidad de Calidad</em>.
          La página se toma del marcador <code>[página N]</code> del propio texto y toda cita que no
          se pueda localizar en el libro se descarta. El texto de <em>Cantidad de Calidad</em> se
          obtuvo por OCR del PDF escaneado (puede tener errores menores). <strong>Nunca se inventan
          citas, páginas ni cargas.</strong>
        </Aviso>
      </Panel>

      <div className="grid grid-2 mt-18">
        <Panel titulo="Importar documento de texto">
          <form
            className="formulario"
            onSubmit={e => {
              e.preventDefault()
              document.getElementById('archivo-biblio')?.click()
            }}
          >
            <div className="formulario formulario-2" style={{ marginBottom: 0 }}>
              <Campo
                etiqueta="Título del documento"
                valor={form.titulo}
                onChange={v => setForm(f => ({ ...f, titulo: v }))}
                placeholder="Ej.: Manual digital de fuerza…"
              />
              <Campo
                etiqueta="Autor"
                valor={form.autor}
                onChange={v => setForm(f => ({ ...f, autor: v }))}
                placeholder="Ej.: Horacio E. Anselmi"
              />
            </div>
            <Campo
              etiqueta="Archivo (.txt o .md)"
              tipo="file"
              id="archivo-biblio"
              accept=".txt,.md,text/plain,text/markdown"
              onChange={importarArchivo}
              ayuda="Se guarda localmente en tu navegador y se indexa para búsquedas."
            />
            <div className="btn-grupo">
              <Boton tipo="submit" variante="primary">
                Seleccionar archivo e importar
              </Boton>
            </div>
          </form>
          {aviso && (
            <div className="mt-18">
              <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>
            </div>
          )}
        </Panel>

        <Panel titulo="Buscar en la biblioteca">
          <form onSubmit={buscar} className="formulario">
            <Campo
              etiqueta="Consulta"
              valor={consulta}
              onChange={setConsulta}
              placeholder="Ej.: periodización, descarga, potencia"
            />
            <div className="btn-grupo">
              <Boton tipo="submit" variante="primary">
                Buscar fragmentos
              </Boton>
              {resultados && (
                <Boton
                  variante="fantasma"
                  onClick={() => {
                    setResultados(null)
                    setConsulta('')
                  }}
                >
                  Limpiar
                </Boton>
              )}
            </div>
          </form>
          {resultados && (
            <div className="lista mt-18" role="region" aria-label="Resultados de búsqueda">
              {resultados.length === 0 ? (
                <p className="texto-2">
                  Sin coincidencias en los documentos cargados (repositorio + importados). No se
                  inventa contenido.
                </p>
              ) : (
                resultados.map((r, i) => (
                  <blockquote key={i} className="fuente-doc">
                    <strong>{r.libroTitulo || r.documento}</strong> — {r.autor}
                    {r.pagina ? ` · pág. ${r.pagina}` : ''} · término «{r.termino}»
                    <br />
                    {r.fragmento}
                  </blockquote>
                ))
              )}
            </div>
          )}
        </Panel>
      </div>

      <Panel
        titulo={`Documentos del repositorio (${documentosRepo.length})`}
        descripcion="Carpeta conocimientos/ — se cargan automáticamente al compilar y se incluyen en cada consulta al entrenador IA."
        className="mt-18"
      >
        {documentosRepo.length === 0 ? (
          <Vacio titulo="Sin documentos en conocimientos/" />
        ) : (
          <div className="lista">
            {documentosRepo.map(d => (
              <div className="fila" key={d.id}>
                <div style={{ flex: 1, minWidth: 220 }}>
                  <div className="fila-titulo">
                    {d.titulo} <Insignia tono="azul">repositorio</Insignia>
                  </div>
                  <div className="fila-detalle">
                    {d.autor} · {d.palabras.toLocaleString('es-CO')} palabras · {d.caracteres}{' '}
                    caracteres
                    {d.libro && LIBROS_ANSELMI[d.libro] ? ' · libro de Anselmi' : ''}
                    {d.notaOcr ? ' · texto por OCR' : ''}
                  </div>
                  <p className="texto-3 sin-margen" style={{ marginTop: 4 }}>
                    {d.ruta}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel
        titulo={`Documentos importados (${importados.length})`}
        descripcion="Guardados solo en este navegador; no se publican en el repositorio."
        className="mt-18"
      >
        {importados.length === 0 ? (
          <Vacio
            titulo="Sin documentos importados"
            texto="Además de la carpeta conocimientos/, puedes importar el texto del manual u otro material (.txt/.md) aquí: queda solo en tu navegador y habilita citas verificables."
          />
        ) : (
          <div className="lista">
            {importados.map(d => (
              <div className="fila" key={d.id}>
                <div style={{ flex: 1, minWidth: 220 }}>
                  <div className="fila-titulo">{d.titulo}</div>
                  <div className="fila-detalle">
                    {d.autor} · {d.palabras.toLocaleString('es-CO')} palabras · {d.caracteres}{' '}
                    caracteres · importado {new Date(d.agregado).toLocaleDateString('es-CO')}
                  </div>
                </div>
                <Boton mini variante="peligro" onClick={() => borrar(d.id, d.titulo)}>
                  Eliminar
                </Boton>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel titulo="Criterios de planificación del proyecto" className="mt-18">
        <p className="texto-2">
          Reglas internas de ARQUERO PRO (derivadas del <code>Modelfile.v2</code> del repositorio).
          <strong> No son atribuibles a ningún autor externo.</strong>
        </p>
        <ul className="texto-2" style={{ paddingLeft: 20 }}>
          {CRITERIOS_PROYECTO.map((c, i) => (
            <li key={i} style={{ marginBottom: 6 }}>
              {c}
            </li>
          ))}
        </ul>
        <p className="texto-3">
          Documentos consultables por el entrenador en este momento:{' '}
          {cargarTextos().length} ({documentosRepo.length} del repositorio + {importados.length}{' '}
          importados) · {CRITERIOS_PROYECTO.length} criterios internos.
        </p>
      </Panel>
    </>
  )
}
