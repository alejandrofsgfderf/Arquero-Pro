import { useRef, useState } from 'react'
import { useDatos, Panel, Boton, Aviso, descargarJSON, confirmar } from '../ui.jsx'
import {
  exportarRespaldo,
  importarRespaldo,
  validarRespaldo,
  estadoInicial,
  CLAVE_V2,
  CLAVES_V1,
  actualizar,
} from '../store.js'
import { resumenSesiones, cumplimiento } from '../stats.js'

export default function Respaldo() {
  const datos = useDatos()
  const archivoRef = useRef(null)
  const [aviso, setAviso] = useState(null)
  const resumen = resumenSesiones(datos)
  const cumple = cumplimiento(datos)

  function exportar() {
    try {
      const respaldo = exportarRespaldo()
      descargarJSON(respaldo, `ARQUERO_PRO_RESPALDO_${new Date().toISOString().slice(0, 10)}.json`)
      setAviso({ tipo: 'exito', texto: 'Respaldo descargado correctamente.' })
    } catch (error) {
      setAviso({ tipo: 'peligro', texto: `Error al exportar: ${error.message}` })
    }
  }

  async function importar(evento) {
    const archivo = evento.target.files?.[0]
    if (!archivo) return
    setAviso(null)
    try {
      const texto = await archivo.text()
      let respaldo
      try {
        respaldo = JSON.parse(texto)
      } catch {
        throw new Error('El archivo no es JSON válido.')
      }
      validarRespaldo(respaldo)

      const actual = exportarRespaldo()
      const hayDatos =
        actual.datos.calendario.length > 0 ||
        actual.datos.gimnasio.length > 0 ||
        actual.datos.futbol.length > 0 ||
        actual.datos.propuestas.length > 0

      if (
        hayDatos &&
        !confirmar(
          'La importación REEMPLAZARÁ todos los datos actuales de este navegador. ' +
            'Te recomendamos exportar un respaldo antes de continuar. ¿Deseas continuar?',
        )
      ) {
        setAviso({ tipo: 'info', texto: 'Importación cancelada. No se modificó nada.' })
        return
      }

      importarRespaldo(respaldo)
      setAviso({
        tipo: 'exito',
        texto: `Respaldo v${respaldo.version} importado correctamente. Los datos se recargan…`,
      })
      setTimeout(() => window.location.reload(), 900)
    } catch (error) {
      setAviso({ tipo: 'peligro', texto: `No se pudo importar: ${error.message}` })
    } finally {
      evento.target.value = ''
    }
  }

  function borrarTodo() {
    if (
      !confirmar(
        'ESTA ACCIÓN BORRA TODOS LOS DATOS de ARQUERO PRO en este navegador (perfil, calendario, entrenamientos, plan y propuestas). No se puede deshacer sin un respaldo. ¿Continuar?',
      )
    ) {
      return
    }
    if (
      !confirmar('¿Seguro? Se eliminarán definitivamente los datos locales. Te recomendamos exportar antes.')
    ) {
      return
    }
    try {
      localStorage.removeItem(CLAVE_V2)
      for (const c of CLAVES_V1) localStorage.removeItem(c)
      localStorage.removeItem('arqueroProBibliotecaTextos')
      actualizar(() => ({ ...estadoInicial(), chat: [] }))
      setAviso({ tipo: 'exito', texto: 'Datos eliminados. La aplicación vuelve a su estado inicial.' })
      setTimeout(() => window.location.reload(), 900)
    } catch (error) {
      setAviso({ tipo: 'peligro', texto: error.message })
    }
  }

  const tamano = (() => {
    try {
      return ((localStorage.getItem(CLAVE_V2)?.length || 0) / 1024).toFixed(1)
    } catch {
      return '?'
    }
  })()

  return (
    <>
      <Panel
        titulo="Respaldo y recuperación de información"
        descripcion="Exporta tus datos a un archivo JSON y recópialos en cualquier dispositivo o navegador."
        acciones={
          <Boton variante="primary" onClick={exportar}>
            ⤓ Descargar respaldo
          </Boton>
        }
      >
        <div className="grid grid-4 mb-18">
          <div className="tarjeta">
            <h3>Perfil</h3>
            <div className="valor" style={{ fontSize: '1rem', marginTop: 8 }}>
              {datos.perfil?.nombre || '—'}
            </div>
            <div className="detalle">{datos.perfil?.posicion || ''}</div>
          </div>
          <div className="tarjeta">
            <h3>Registros</h3>
            <div className="valor" style={{ fontSize: '1rem', marginTop: 8 }}>
              {resumen.sesionesFutbol} fútbol · {resumen.sesionesGimnasio} gimnasio
            </div>
            <div className="detalle">{datos.calendario.length} eventos de calendario</div>
          </div>
          <div className="tarjeta">
            <h3>Plan y propuestas</h3>
            <div className="valor" style={{ fontSize: '1rem', marginTop: 8 }}>
              {datos.plan?.inicio ? 'plan definido' : 'sin plan'}
            </div>
            <div className="detalle">
              {(datos.propuestas || []).length} propuesta(s) ·{' '}
              {(datos.propuestas || []).filter(p => p.estado === 'pendiente').length} pendiente(s)
            </div>
          </div>
          <div className="tarjeta">
            <h3>Ocupación local</h3>
            <div className="valor" style={{ fontSize: '1rem', marginTop: 8 }}>
              {tamano} KB
            </div>
            <div className="detalle">en este navegador</div>
          </div>
        </div>

        <div className="aviso info mb-18">
          <span aria-hidden="true">ℹ</span>
          <div>
            <strong>Los datos NO se sincronizan automáticamente entre dispositivos.</strong> Viven
            solo en el almacenamiento de este navegador. Si borras los datos del sitio o cambias de
            equipo, necesitas un respaldo exportado. No existe sincronización en la nube en esta
            versión.
          </div>
        </div>

        <div className="grid grid-2">
          <div className="tarjeta">
            <h3>Exportar</h3>
            <p className="tam-85 texto-2">
              Incluye perfil, calendario, sesiones de fútbol y gimnasio, plan mensual, propuestas,
              biblioteca importada y configuración. Compatible con respaldos de la versión 1 al
              importar.
            </p>
            <Boton variante="primary" onClick={exportar}>
              Descargar archivo JSON
            </Boton>
          </div>

          <div className="tarjeta">
            <h3>Importar</h3>
            <p className="tam-85 texto-2">
              Selecciona un respaldo de ARQUERO PRO (v1 o v2). El archivo se valida antes de tocar
              tus datos actuales y siempre se pide confirmación.
            </p>
            <input
              ref={archivoRef}
              type="file"
              accept=".json,application/json"
              onChange={importar}
              aria-label="Seleccionar archivo de respaldo"
              style={{ maxWidth: '100%' }}
            />
          </div>
        </div>

        {aviso && (
          <div className="mt-18">
            <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>
          </div>
        )}
      </Panel>

      <Panel titulo="Cumplimiento actual" className="mt-18">
        <p className="texto-2">
          Actividades registradas: <strong>{cumple.total}</strong> · realizadas:{' '}
          <strong>{cumple.realizados}</strong> · programadas: <strong>{cumple.programados}</strong>{' '}
          · canceladas: <strong>{cumple.cancelados}</strong>
          {cumple.porcentaje != null && (
            <>
              {' '}
              · cumplimiento: <strong>{cumple.porcentaje}%</strong>
            </>
          )}
        </p>
      </Panel>

      <Panel titulo="Zona de peligro" className="mt-18">
        <div className="fila">
          <div style={{ flex: 1 }}>
            <div className="fila-titulo">Borrar todos los datos locales</div>
            <div className="fila-detalle">
              Elimina perfil, registros, plan, propuestas y biblioteca de este navegador. Exporta un
              respaldo antes.
            </div>
          </div>
          <Boton variante="peligro" onClick={borrarTodo}>
            Borrar todo
          </Boton>
        </div>
      </Panel>
    </>
  )
}
