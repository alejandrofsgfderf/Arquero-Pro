import { useState } from 'react'
import { useDatos, Panel, Campo, Boton, Aviso } from '../ui.jsx'
import { actualizar } from '../store.js'

const CAMPOS = [
  { campo: 'nombre', etiqueta: 'Nombre', tipo: 'text' },
  { campo: 'posicion', etiqueta: 'Posición', tipo: 'text' },
  { campo: 'edad', etiqueta: 'Edad (años)', tipo: 'number', min: 10, max: 80 },
  { campo: 'estatura', etiqueta: 'Estatura (cm)', tipo: 'number', min: 100, max: 250 },
  { campo: 'peso', etiqueta: 'Peso (kg)', tipo: 'number', min: 30, max: 250, step: '0.1' },
  { campo: 'experienciaFutbol', etiqueta: 'Experiencia en fútbol', tipo: 'text' },
  { campo: 'experienciaGimnasio', etiqueta: 'Experiencia en gimnasio', tipo: 'text' },
  { campo: 'equipamiento', etiqueta: 'Equipamiento disponible', tipo: 'text' },
  { campo: 'disponibilidad', etiqueta: 'Disponibilidad semanal', tipo: 'text' },
]

export default function Perfil() {
  const datos = useDatos()
  const [borrador, setBorrador] = useState({ ...datos.perfil })
  const [aviso, setAviso] = useState(null)

  const cambiar = (campo, valor) => setBorrador(b => ({ ...b, [campo]: valor }))

  function guardar(e) {
    e.preventDefault()
    try {
      for (const [campo, etiqueta, min, max] of [
        ['edad', 'Edad', 10, 80],
        ['estatura', 'Estatura', 100, 250],
        ['peso', 'Peso', 30, 250],
      ]) {
        if (borrador[campo] !== '' && borrador[campo] != null) {
          const v = Number(borrador[campo])
          if (!Number.isFinite(v) || v < min || v > max) {
            setAviso({ tipo: 'peligro', texto: `${etiqueta} fuera de rango válido (${min}–${max}).` })
            return
          }
        }
      }
      actualizar(d => ({ ...d, perfil: { ...borrador } }))
      setAviso({ tipo: 'exito', texto: 'Perfil guardado en este navegador.' })
    } catch (error) {
      setAviso({ tipo: 'peligro', texto: error.message })
    }
  }

  return (
    <Panel
      titulo="Perfil deportivo"
      descripcion="Estos datos alimentan al entrenador IA y a la planificación. No inventamos nada: escribe solo lo que conozcas."
    >
      <form onSubmit={guardar} className="formulario formulario-2">
        {CAMPOS.map(c => (
          <Campo
            key={c.campo}
            etiqueta={c.etiqueta}
            tipo={c.tipo}
            min={c.min}
            max={c.max}
            step={c.step}
            valor={borrador[c.campo] ?? ''}
            onChange={v => cambiar(c.campo, v)}
            placeholder="—"
          />
        ))}
        <Campo
          etiqueta="Objetivos deportivos"
          filas={3}
          ancho
          valor={borrador.objetivos || ''}
          onChange={v => cambiar('objetivos', v)}
          placeholder="Ej.: mejorar fuerza de piernas, potencia de salto y estabilidad en el arco"
        />
        <Campo
          etiqueta="Lesiones o molestias"
          filas={3}
          ancho
          valor={borrador.lesiones || ''}
          onChange={v => cambiar('lesiones', v)}
          placeholder="Describe molestias actuales o pasadas. Si no hay, deja el campo vacío."
          ayuda="Si hay lesiones activas, el entrenador IA no recomendará entrenar sobre ellas."
        />
        <Campo
          etiqueta="Antecedentes médicos"
          filas={2}
          ancho
          valor={borrador.antecedentes || ''}
          onChange={v => cambiar('antecedentes', v)}
          placeholder="Ej.: fractura de clavícula tratada con material de osteosíntesis (año)."
          ayuda="Datos que el entrenador IA debe conocer. No se asume dolor ni limitación actual: solo lo que declares aquí."
        />
        <Campo
          etiqueta="Tolerancia actual del hombro"
          filas={2}
          ancho
          valor={borrador.toleranciaHombro || ''}
          onChange={v => cambiar('toleranciaHombro', v)}
          placeholder="Ej.: sin dolor en press con mancuernas hasta 15 kg; molestia al elevar por encima de la cabeza."
          ayuda="Sin este dato, el entrenador evita cargas máximas de hombro y lo marca como pendiente de comprobar."
        />
        <Campo
          etiqueta="Restricciones médicas conocidas"
          filas={2}
          ancho
          valor={borrador.restriccionesMedicas || ''}
          onChange={v => cambiar('restriccionesMedicas', v)}
          placeholder="Ej.: evitar impacto directo; autorizado a fuerza desde enero."
          ayuda="Si no hay restricciones, escribe «ninguna conocida»."
        />
        <div className="ancho-completo btn-grupo">
          <Boton tipo="submit" variante="primary">
            Guardar perfil
          </Boton>
          <span role="status" aria-live="polite">
            {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}
          </span>
        </div>
      </form>

      {(() => {
        const p = datos.perfil || {}
        const faltan = [
          !p.edad && 'edad',
          !p.peso && 'peso',
          !p.estatura && 'estatura',
          !p.experienciaGimnasio && 'experiencia en gimnasio',
          !p.disponibilidad && 'disponibilidad semanal',
          !p.antecedentes && 'antecedentes médicos',
          !p.toleranciaHombro && 'tolerancia del hombro',
        ].filter(Boolean)
        if (!faltan.length) return null
        return (
          <div className="aviso aviso mt-18">
            <span aria-hidden="true">⚠</span>
            <div>
              <strong>Datos que mejoran la precisión del entrenador:</strong> {faltan.join(', ')}.
              {' '}Mientras falten, las propuestas se marcan como provisionales y no se cargan
              ejercicios exigentes de hombro.
            </div>
          </div>
        )
      })()}

      <div className="aviso info mt-18">
        <span aria-hidden="true">ℹ</span>
        <div>
          Tus datos se guardan en el <strong>almacenamiento local de este navegador</strong>. No se
          sincronizan automáticamente con otros dispositivos ni se envían a ningún servidor. Usa{' '}
          <strong>Respaldo</strong> para exportarlos.
        </div>
      </div>
    </Panel>
  )
}
