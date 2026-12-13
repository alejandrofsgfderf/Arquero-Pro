import { useMemo } from 'react'
import {
  useDatos,
  Panel,
  Vacio,
  Aviso,
  GraficoLinea,
  GraficoBarras,
  Insignia,
} from '../ui.jsx'
import {
  cargasPorSemana,
  acwr,
  alertasRecuperacion,
  resumenSesiones,
  fechaATimestamp,
} from '../stats.js'
import { hoy } from '../store.js'

export default function Cargas() {
  const datos = useDatos()
  const semanas = useMemo(() => cargasPorSemana(datos, 8), [datos])
  const ratio = useMemo(() => acwr(datos), [datos])
  const alertas = useMemo(() => alertasRecuperacion(datos), [datos])
  const resumen = useMemo(() => resumenSesiones(datos), [datos])

  const tieneCargas = semanas.some(s => s.carga > 0)

  const sesionesRecientes = useMemo(() => {
    const lista = datos.calendario
      .filter(e => e.estado === 'Realizada' && e.rpe && e.duracion)
      .map(e => ({
        id: e.id,
        fecha: e.fecha,
        tipo: e.tipo,
        titulo: e.titulo,
        rpe: e.rpe,
        duracion: e.duracion,
        carga: e.rpe * e.duracion,
      }))
    return lista.sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 10)
  }, [datos.calendario])

  const diasSinDescanso = useMemo(() => {
    const fechas = [
      ...new Set(
        datos.calendario
          .filter(e => e.estado === 'Realizada' && e.tipo !== 'Descanso' && e.duracion > 0)
          .map(e => e.fecha),
      ),
    ].sort()
    let mejor = 0
    let actual = 0
    let anterior = null
    for (const f of fechas) {
      const t = fechaATimestamp(f)
      if (anterior != null && t - anterior <= 86400000 * 1.5) actual += 1
      else actual = 1
      mejor = Math.max(mejor, actual)
      anterior = t
    }
    return mejor
  }, [datos.calendario])

  return (
    <>
      <div className="grid grid-4 mb-18">
        <div className="tarjeta">
          <h3>Carga de la semana</h3>
          <div className="valor">{semanas[semanas.length - 1]?.carga || '—'}</div>
          <div className="detalle">duración × RPE</div>
        </div>
        <div className="tarjeta">
          <h3>Ratio aguda / crónica</h3>
          <div
            className="valor"
            style={{
              color:
                ratio && ratio.ratio > 1.3 ? 'var(--naranja)' : ratio ? 'var(--verde)' : undefined,
            }}
          >
            {ratio ? ratio.ratio : '—'}
          </div>
          <div className="detalle">
            {ratio ? `aguda ${ratio.aguda} · crónica ${ratio.cronica}` : 'se necesitan ≥ 4 semanas'}
          </div>
        </div>
        <div className="tarjeta">
          <h3>Días seguidos entrenando</h3>
          <div className="valor">{diasSinDescanso || '—'}</div>
          <div className="detalle">racha máxima sin descanso</div>
        </div>
        <div className="tarjeta">
          <h3>Minutos de fútbol</h3>
          <div className="valor">{resumen.minutosFutbol || '—'}</div>
          <div className="detalle">acumulados en registros</div>
        </div>
      </div>

      <Panel
        titulo="Alertas de recuperación"
        descripcion="Se generan solo a partir de tus registros: RPE, duración y fechas."
      >
        <div className="lista">
          {alertas.map((a, i) => (
            <Aviso key={i} tipo={a.nivel === 'peligro' ? 'peligro' : a.nivel === 'aviso' ? 'aviso' : 'info'}>
              {a.texto}
            </Aviso>
          ))}
        </div>
      </Panel>

      <div className="grid grid-2 mt-18">
        <Panel titulo="Carga semanal (8 semanas)" descripcion="Comparación fútbol vs gimnasio">
          {tieneCargas ? (
            <GraficoLinea
              datos={semanas.map(s => s.carga)}
              serie2={semanas.map(s => s.futbol)}
              etiquetas={semanas.map(s => s.lunes.slice(5))}
              etiquetaSerie="Carga total"
              etiquetaSerie2="Solo fútbol"
              formato={v => `${v} pts`}
            />
          ) : (
            <Vacio
              titulo="Sin datos de carga"
              texto="Registra actividades realizadas con duración y RPE (1–10) para calcular cargas."
            />
          )}
        </Panel>

        <Panel titulo="Distribución de la carga actual">
          {tieneCargas ? (
            <GraficoBarras
              datos={[
                { etiqueta: 'Fútbol', valor: semanas[semanas.length - 1]?.futbol || 0, color: '#38b6ff' },
                { etiqueta: 'Gimnasio', valor: semanas[semanas.length - 1]?.gimnasio || 0, color: '#c5ff38' },
                { etiqueta: 'Otros', valor: semanas[semanas.length - 1]?.otros || 0, color: '#a78bfa' },
              ]}
              formato={v => `${v} pts`}
            />
          ) : (
            <Vacio titulo="Sin distribución disponible" />
          )}
          <p className="texto-3 mt-18">
            Un ratio superior a 1.5 suele indicar carga aguda muy alta; inferior a 0.8, estímulo
            insuficiente. Es una guía, no un diagnóstico.
          </p>
        </Panel>
      </div>

      <Panel titulo="Últimas sesiones con carga" className="mt-18">
        {sesionesRecientes.length === 0 ? (
          <Vacio titulo="Sin sesiones con RPE y duración" />
        ) : (
          <div className="tabla-cont">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Actividad</th>
                  <th>Tipo</th>
                  <th>Duración</th>
                  <th>RPE</th>
                  <th>Carga</th>
                </tr>
              </thead>
              <tbody>
                {sesionesRecientes.map(s => (
                  <tr key={s.id}>
                    <td>{s.fecha}</td>
                    <td>{s.titulo}</td>
                    <td>
                      <Insignia tono="gris">{s.tipo}</Insignia>
                    </td>
                    <td>{s.duracion} min</td>
                    <td>{s.rpe}</td>
                    <td>
                      <strong>{s.carga}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="texto-3 mt-18">
          Fecha de consulta: {hoy()}. La recuperación registrada manualmente en observaciones ayuda
          a interpretar estas cifras.
        </p>
      </Panel>
    </>
  )
}
