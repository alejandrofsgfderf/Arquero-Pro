import { useState } from 'react'
import { useDatos, Panel, Campo, Boton, Insignia, Aviso, confirmar } from '../ui.jsx'
import { actualizar, hoy } from '../store.js'
import { borradorLocal } from '../planning.js'
import { estadoMesociclo } from '../stats.js'

const ENFOQUES = [
  'Adaptación',
  'Desarrollo',
  'Fuerza y potencia',
  'Velocidad',
  'Descarga',
  'Mantención',
]

export default function Plan() {
  const datos = useDatos()
  const plan = datos.plan
  const meso = estadoMesociclo(datos)
  const [borrador, setBorrador] = useState(() => ({
    inicio: plan.inicio || '',
    etapa: plan.etapa || '',
    objetivoGeneral: plan.objetivoGeneral || '',
    semanas: plan.semanas.map(s => ({ ...s })),
  }))
  const [aviso, setAviso] = useState(null)
  const [generando, setGenerando] = useState(false)

  const cambiarSema = (n, campo, valor) =>
    setBorrador(b => ({
      ...b,
      semanas: b.semanas.map(s => (s.n === n ? { ...s, [campo]: valor } : s)),
    }))

  function guardar(e) {
    e.preventDefault()
    if (!borrador.inicio) {
      setAviso({ tipo: 'peligro', texto: 'Define la fecha de inicio del mesociclo.' })
      return
    }
    actualizar(d => ({
      ...d,
      plan: {
        ...borrador,
        semanas: borrador.semanas.map(s => ({ ...s, n: Number(s.n) })),
        actualizado: new Date().toISOString(),
      },
    }))
    setAviso({ tipo: 'exito', texto: 'Plan mensual guardado.' })
  }

  function generarBorrador() {
    if (
      plan.inicio &&
      !confirmar(
        'Se generará un borrador local (sin IA) con reglas de periodización. Reemplaza las semanas actuales del formulario. ¿Continuar?',
      )
    ) {
      return
    }
    setGenerando(true)
    try {
      const b = borradorLocal(datos, {
        inicio: borrador.inicio || hoy(),
        etapa: borrador.etapa || 'Pretemporada',
        sesionesGimnasio: 3,
      })
      setBorrador(prev => ({
        ...prev,
        inicio: b.inicio,
        etapa: b.etapa,
        objetivoGeneral: b.objetivoGeneral,
        semanas: b.semanas,
      }))
      setAviso({
        tipo: 'info',
        texto: 'Borrador local cargado en el formulario. Revisalo y guarda; no se aplica solo.',
      })
    } finally {
      setGenerando(false)
    }
  }

  return (
    <>
      <Panel
        titulo="Plan mensual · mesociclo de 4 semanas"
        descripcion="Configura fecha de inicio, etapa y objetivos. Nada de fechas fijas en el código."
        acciones={
          <>
            <Boton onClick={generarBorrador} disabled={generando}>
              {generando ? 'Generando…' : 'Generar borrador local'}
            </Boton>
            <Boton variante="primary" onClick={() => document.getElementById('form-plan')?.requestSubmit()}>
              Guardar plan
            </Boton>
          </>
        }
      >
        <div className="grid grid-3 mb-18">
          <div className="tarjeta">
            <h3>Estado del mesociclo</h3>
            <div className="valor" style={{ fontSize: '1.2rem', marginTop: 8 }}>
              {meso.mensaje}
            </div>
            <div className="detalle">
              {meso.activo
                ? `Faltan ${meso.restantes} días para la descarga`
                : 'Define una fecha de inicio para activarlo'}
            </div>
          </div>
          <div className="tarjeta">
            <h3>Semanas</h3>
            <div className="valor">4</div>
            <div className="detalle">1 adaptación · 2 progresión · 3 consolidación · 4 descarga</div>
          </div>
          <div className="tarjeta">
            <h3>Última actualización</h3>
            <div className="valor" style={{ fontSize: '1rem', marginTop: 10 }}>
              {plan.actualizado ? new Date(plan.actualizado).toLocaleDateString('es-CO') : '—'}
            </div>
            <div className="detalle">guardada en este navegador</div>
          </div>
        </div>

        <form id="form-plan" onSubmit={guardar} className="formulario">
          <div className="formulario formulario-3">
            <Campo
              etiqueta="Fecha de inicio del mesociclo"
              tipo="date"
              valor={borrador.inicio}
              onChange={v => setBorrador(b => ({ ...b, inicio: v }))}
              ayuda="Elije el lunes de la semana 1"
            />
            <Campo
              etiqueta="Etapa deportiva"
              valor={borrador.etapa}
              onChange={v => setBorrador(b => ({ ...b, etapa: v }))}
              opciones={['Pretemporada', 'Temporada', 'Competencia', 'Transición', 'Retorno a la actividad']}
            />
            <Campo
              etiqueta="Objetivo general"
              valor={borrador.objetivoGeneral}
              onChange={v => setBorrador(b => ({ ...b, objetivoGeneral: v }))}
              placeholder="Ej.: potencia de salto y estabilidad"
            />
          </div>

          <div className="lista">
            {borrador.semanas.map(s => (
              <div key={s.n} className={`semana-plan ${s.enfoque === 'Descarga' ? 'descarga' : ''}`}>
                <div className="cab">
                  <span className="num">{s.n}</span>
                  <strong>Semana {s.n}</strong>
                  {s.enfoque === 'Descarga' && <Insignia tono="azul">Descarga</Insignia>}
                </div>
                <div className="formulario formulario-3" style={{ marginBottom: 0 }}>
                  <Campo
                    etiqueta="Objetivo de la semana"
                    valor={s.objetivo}
                    onChange={v => cambiarSema(s.n, 'objetivo', v)}
                    placeholder="Ej.: adaptación y control técnico"
                  />
                  <Campo
                    etiqueta="Enfoque"
                    valor={s.enfoque}
                    onChange={v => cambiarSema(s.n, 'enfoque', v)}
                    opciones={ENFOQUES}
                  />
                  <div className="formulario formulario-2" style={{ gridColumn: 'span 2', marginBottom: 0 }}>
                    <Campo
                      etiqueta="Sesiones gimnasio/sem"
                      valor={s.sesionesGimnasio}
                      onChange={v => cambiarSema(s.n, 'sesionesGimnasio', v)}
                      placeholder="Ej.: 3"
                    />
                    <Campo
                      etiqueta="Sesiones fútbol/sem"
                      valor={s.sesionesFutbol}
                      onChange={v => cambiarSema(s.n, 'sesionesFutbol', v)}
                      placeholder="Ej.: 4"
                    />
                  </div>
                </div>
                <Campo
                  etiqueta="Notas de la semana"
                  filas={2}
                  valor={s.notas}
                  onChange={v => cambiarSema(s.n, 'notas', v)}
                  placeholder="Progresión, precauciones, recuperación…"
                />
              </div>
            ))}
          </div>

          {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}

          <div className="btn-grupo">
            <Boton tipo="submit" variante="primary">
              Guardar plan mensual
            </Boton>
            <span className="texto-3">
              El borrador local usa reglas transparentes de periodización; el entrenador IA puede
              generar una propuesta desde la sección «Entrenador IA».
            </span>
          </div>
        </form>
      </Panel>

      <Panel titulo="Estructura orientativa del mesociclo">
        <div className="grid grid-4">
          {[
            ['Semana 1', 'Adaptación y control técnico', 'Volumen moderado, técnica de movimientos clave.'],
            ['Semana 2', 'Desarrollo progresivo', 'Aumento gradual de intensidad si la recuperación lo permite.'],
            ['Semana 3', 'Consolidación de fuerza y potencia', 'Pico del bloque; vigilar RPE y sueño.'],
            ['Semana 4', 'Descarga y recuperación', 'Menos series e intensidad; mantener movilidad.'],
          ].map(([t, o, d]) => (
            <div key={t} className="tarjeta">
              <h3>{t}</h3>
              <div className="valor" style={{ fontSize: '0.98rem' }}>
                {o}
              </div>
              <div className="detalle">{d}</div>
            </div>
          ))}
        </div>
        <p className="texto-3 mt-18">
          La progresión debe justificarse con tus datos reales: no se aumentan pesos, series ni
          repeticiones de forma automática.
        </p>
      </Panel>
    </>
  )
}
