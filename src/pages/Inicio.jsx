import { useDatos, navegar, Panel, Insignia, Vacio, BarraProgreso, GraficoBarras, fechaCorta } from '../ui.jsx'
import {
  resumenSesiones,
  cargasPorSemana,
  cumplimiento,
  alertasRecuperacion,
  proximasActividades,
  estadoMesociclo,
  evolucionCargas,
} from '../stats.js'
import { hoy } from '../store.js'

export default function Inicio() {
  const datos = useDatos()
  const resumen = resumenSesiones(datos)
  const semanas = cargasPorSemana(datos, 4)
  const cargaSemana = semanas[semanas.length - 1]?.carga || 0
  const cumple = cumplimiento(datos)
  const alertas = alertasRecuperacion(datos)
  const proximos = proximasActividades(datos, 5)
  const mesociclo = estadoMesociclo(datos)
  const pendientes = (datos.propuestas || []).filter(p => p.estado === 'pendiente')
  const evolucion = evolucionCargas(datos, 8)

  return (
    <>
      <section className="portada">
        <div className="portada-texto">
          <span className="badge">TU CENTRO DE RENDIMIENTO</span>
          <h2>
            <span>SOY FUERZA.</span>
            <span>SOY POTENCIA.</span>
            <span>SOY DISCIPLINA.</span>
          </h2>
          <p>
            Transformo cada esfuerzo en poder, cada error en aprendizaje y cada desafío en una
            victoria. <strong>¡Soy un vencedor!</strong>
          </p>
          <div className="btn-grupo" style={{ marginTop: 16 }}>
            <button type="button" className="btn btn-primary" onClick={() => navegar('coach')}>
              ✦ Hablar con mi entrenador IA
            </button>
            <button type="button" className="btn" onClick={() => navegar('gimnasio')}>
              Registrar sesión
            </button>
          </div>
        </div>
        <div className="portada-foto">
          <img
            src="./arquero.jpg"
            alt="Arquero de fútbol realizando una acción deportiva"
            loading="lazy"
          />
        </div>
      </section>

      <div className="grid grid-4 mt-18">
        <div className="tarjeta">
          <h3>Carga de la semana</h3>
          <div className="valor">{cargaSemana || '—'}</div>
          <div className="detalle">
            {cargaSemana > 0 ? 'puntos (duración × RPE)' : 'sin registros con RPE'}
          </div>
        </div>
        <div className="tarjeta">
          <h3>Sesiones registradas</h3>
          <div className="valor">
            {resumen.sesionesFutbol + resumen.sesionesGimnasio}
            <small> totales</small>
          </div>
          <div className="detalle">
            {resumen.sesionesFutbol} fútbol · {resumen.sesionesGimnasio} gimnasio
          </div>
        </div>
        <div className="tarjeta">
          <h3>Cumplimiento</h3>
          <div className="valor">
            {cumple.porcentaje == null ? '—' : `${cumple.porcentaje}%`}
          </div>
          <div className="detalle">
            {cumple.total > 0
              ? `${cumple.realizados} de ${cumple.total} actividades`
              : 'sin actividades en calendario'}
          </div>
        </div>
        <div className="tarjeta">
          <h3>Mesociclo</h3>
          <div className="valor" style={{ fontSize: '1.15rem', marginTop: 10 }}>
            {mesociclo.activo ? `Semana ${mesociclo.semana}` : 'Sin activo'}
          </div>
          <div className="detalle">{mesociclo.mensaje}</div>
        </div>
      </div>

      <div className="grid grid-2 mt-18">
        <Panel titulo="Próximas sesiones" descripcion="Actividades programadas a partir de hoy">
          {proximos.length === 0 ? (
            <Vacio titulo="Sin actividades programadas">
              <BotonIr destino="calendario" texto="Abrir calendario" />
            </Vacio>
          ) : (
            <div className="lista">
              {proximos.map(e => (
                <div className="fila" key={e.id}>
                  <div>
                    <div className="fila-titulo">
                      {e.titulo || e.tipo} <Insignia>{e.estado}</Insignia>
                    </div>
                    <div className="fila-detalle">
                      {fechaCorta(e.fecha)} · {e.tipo}
                      {e.duracion ? ` · ${e.duracion} min` : ''}
                      {e.intensidad ? ` · ${e.intensidad}` : ''}
                    </div>
                  </div>
                  <button type="button" className="btn btn-mini" onClick={() => navegar('calendario')}>
                    Ver
                  </button>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel titulo="Alertas de recuperación" descripcion="Derivadas de tus registros de carga">
          <div className="lista">
            {alertas.map((a, i) => (
              <div key={i} className={`aviso ${a.nivel === 'peligro' ? 'peligro' : a.nivel === 'aviso' ? 'aviso' : 'info'}`}>
                <span aria-hidden="true">{a.nivel === 'peligro' ? '⚠' : a.nivel === 'aviso' ? '!' : 'ℹ'}</span>
                <div>{a.texto}</div>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid grid-2 mt-18">
        <Panel
          titulo="Evolución de cargas"
          descripcion="Últimas 8 semanas (solo registros con RPE y duración)"
          acciones={
            <button type="button" className="btn btn-mini" onClick={() => navegar('estadisticas')}>
              Ver estadísticas
            </button>
          }
        >
          {evolucion.some(e => e.carga > 0) ? (
            <GraficoBarras
              datos={evolucion.map(e => ({ etiqueta: e.etiqueta, valor: e.carga }))}
              formato={v => `${v} pts`}
              tituloGrafico="Carga semanal (duración × RPE)"
            />
          ) : (
            <Vacio titulo="Aún sin datos" texto="Registra sesiones con duración y RPE para ver la evolución." />
          )}
        </Panel>

        <Panel titulo="Objetivos y seguimiento">
          <div className="lista">
            <div>
              <BarraProgreso
                porcentaje={cumple.porcentaje}
                etiqueta="Cumplimiento del plan semanal"
              />
            </div>
            <div className="fila">
              <div>
                <div className="fila-titulo">Objetivo principal</div>
                <div className="fila-detalle">{datos.perfil?.objetivos || 'Sin definir en el perfil'}</div>
              </div>
              <button type="button" className="btn btn-mini" onClick={() => navegar('perfil')}>
                Editar
              </button>
            </div>
            <div className="fila">
              <div>
                <div className="fila-titulo">Lesiones / molestias</div>
                <div className="fila-detalle">
                  {datos.perfil?.lesiones || 'Sin registros — mantén el perfil actualizado'}
                </div>
              </div>
            </div>
            {pendientes.length > 0 && (
              <div className="fila">
                <div>
                  <div className="fila-titulo">
                    Propuestas pendientes <Insignia tono="naranja">{pendientes.length}</Insignia>
                  </div>
                  <div className="fila-detalle">Esperan tu aprobación</div>
                </div>
                <button type="button" className="btn btn-mini" onClick={() => navegar('propuestas')}>
                  Revisar
                </button>
              </div>
            )}
          </div>
        </Panel>
      </div>

      <p className="texto-3 mt-18">
        Día de hoy: {hoy()} · Los datos se guardan solo en este navegador (sin sincronización
        automática entre dispositivos). Haz un respaldo periódico.
      </p>
    </>
  )
}

function BotonIr({ destino, texto }) {
  return (
    <button type="button" className="btn btn-primary" onClick={() => navegar(destino)}>
      {texto}
    </button>
  )
}
