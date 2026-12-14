// Pruebas de integración de la interfaz: navegación, formularios,
// calendario, almacenamiento, respaldo y propuestas.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../src/App.jsx'
import { CLAVE_V2, estadoInicial, __reiniciarCache, cargarDatos } from '../src/store.js'
import { RUTAS } from '../src/ui.jsx'

function renderApp() {
  window.location.hash = ''
  return render(<App />)
}

async function navegarA(user, texto) {
  const btn = screen.getAllByRole('button', { name: new RegExp(texto, 'i') })[0]
  expect(btn).toBeTruthy()
  await user.click(btn)
}

describe('ARQUERO PRO — interfaz', () => {
  beforeEach(() => {
    localStorage.clear()
    __reiniciarCache()
    window.location.hash = ''
    vi.restoreAllMocks()
  })

  it('renderiza la portada con identidad del proyecto', () => {
    renderApp()
    expect(screen.getByText('ARQUERO PRO')).toBeTruthy()
    expect(screen.getAllByText(/Freddy Alejandro/).length).toBeGreaterThan(0)
    expect(screen.getByText(/SOY FUERZA/)).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Inicio' })).toBeTruthy()
  })

  it('el perfil avisa de los datos que faltan sin inventarlos', async () => {
    const user = userEvent.setup()
    renderApp()
    await navegarA(user, 'Mi perfil')
    expect(screen.getByText(/Datos que mejoran la precisión del entrenador/)).toBeTruthy()
    // Los campos del antecedente médico existen y están vacíos
    expect(screen.getByLabelText('Antecedentes médicos').value).toBe('')
    expect(screen.getByLabelText('Tolerancia actual del hombro').value).toBe('')
    expect(screen.getByLabelText('Restricciones médicas conocidas').value).toBe('')
  })

  it('navega por todas las secciones sin errores', async () => {
    const user = userEvent.setup()
    renderApp()
    const errores = []
    window.addEventListener('error', e => errores.push(e.message))

    const esperado = {
      inicio: 'Inicio',
      perfil: 'Mi perfil',
      calendario: 'Calendario',
      futbol: 'Fútbol',
      gimnasio: 'Gimnasio',
      plan: 'Plan mensual',
      estadisticas: 'Estadísticas',
      cargas: 'Cargas',
      biblioteca: 'Biblioteca',
      coach: 'ARQUERO PRO Coach',
      propuestas: 'Propuestas pendientes',
      respaldo: 'Respaldo y recuperación',
    }

    const navegacion = screen.getByRole('navigation', { name: 'Navegación principal' })

    for (const ruta of RUTAS) {
      const btn = within(navegacion).getByRole('button', { name: ruta.nombre })
      await user.click(btn)
      expect(window.location.hash).toBe(`#/${ruta.id}`)
      expect(
        screen.getAllByRole('heading', { name: new RegExp(esperado[ruta.id], 'i') }).length,
      ).toBeGreaterThan(0)
    }

    expect(errores).toHaveLength(0)
  })

  it('guarda el perfil deportivo en el almacenamiento', async () => {
    const user = userEvent.setup()
    renderApp()
    await navegarA(user, 'Mi perfil')
    const peso = screen.getByLabelText('Peso (kg)')
    await user.clear(peso)
    await user.type(peso, '77.5')
    await user.click(screen.getByRole('button', { name: 'Guardar perfil' }))
    await waitFor(() => expect(screen.getByText(/Perfil guardado/)).toBeTruthy())
    const datos = JSON.parse(localStorage.getItem(CLAVE_V2))
    expect(datos.perfil.peso).toBe('77.5')
  })

  it('registra una actividad en el calendario', async () => {
    const user = userEvent.setup()
    renderApp()
    await navegarA(user, 'Calendario')
    await user.click(screen.getByRole('button', { name: /Nueva actividad/i }))

    const dialogo = screen.getByRole('dialog')
    await user.type(within(dialogo).getByLabelText('Nombre de la actividad'), 'Entreno de arquero — cierres')
    await user.type(within(dialogo).getByLabelText('Duración (min)'), '75')
    await user.type(within(dialogo).getByLabelText('RPE (1–10)'), '7')
    await user.click(within(dialogo).getByRole('button', { name: 'Registrar actividad' }))

    await waitFor(() =>
      expect(screen.getAllByText('Entreno de arquero — cierres').length).toBeGreaterThan(0),
    )
    const datos = JSON.parse(localStorage.getItem(CLAVE_V2))
    expect(datos.calendario).toHaveLength(1)
    expect(datos.calendario[0].rpe).toBe(7)
    expect(datos.calendario[0].estado).toBe('Programada')
  })

  it('valida el formulario del calendario (RPE fuera de rango)', async () => {
    const user = userEvent.setup()
    renderApp()
    await navegarA(user, 'Calendario')
    await user.click(screen.getByRole('button', { name: /Nueva actividad/i }))
    const dialogo = screen.getByRole('dialog')
    await user.type(within(dialogo).getByLabelText('Nombre de la actividad'), 'Prueba')
    await user.type(within(dialogo).getByLabelText('RPE (1–10)'), '42')
    await user.click(within(dialogo).getByRole('button', { name: 'Registrar actividad' }))
    await waitFor(() => expect(within(dialogo).getByRole('alert')).toBeTruthy())
    expect(JSON.parse(localStorage.getItem(CLAVE_V2))?.calendario ?? []).toHaveLength(0)
  })

  it('registra una sesión de fútbol con duración y RPE', async () => {
    const user = userEvent.setup()
    renderApp()
    await navegarA(user, 'Fútbol')
    await user.type(screen.getByLabelText('Duración (min)'), '95')
    await user.type(screen.getByLabelText('RPE (1–10)'), '8')
    await user.click(screen.getByRole('button', { name: /Registrar sesión de fútbol/ }))
    await waitFor(() => expect(screen.getByText(/Sesión registrada/)).toBeTruthy())
    const datos = JSON.parse(localStorage.getItem(CLAVE_V2))
    expect(datos.futbol).toHaveLength(1)
    expect(datos.futbol[0].duracion).toBe(95)
    expect(datos.futbol[0].rpe).toBe(8)
  })

  it('registra una sesión completa de gimnasio con series', async () => {
    const user = userEvent.setup()
    renderApp()
    await navegarA(user, 'Gimnasio')
    await user.click(screen.getByRole('button', { name: /Nueva sesión/i }))

    const dialogo = screen.getByRole('dialog')
    const nombreSesion = within(dialogo).getByLabelText('Nombre de la sesión')
    await user.clear(nombreSesion)
    await user.type(nombreSesion, 'Fuerza inferior')
    const nombreEjercicio = within(dialogo).getByLabelText('Ejercicio')
    await user.clear(nombreEjercicio)
    await user.type(nombreEjercicio, 'Sentadilla trasera')
    const peso = within(dialogo).getByLabelText('Serie 1 · peso (kg)')
    await user.clear(peso)
    await user.type(peso, '50')
    const reps = within(dialogo).getByLabelText('Repeticiones')
    await user.clear(reps)
    await user.type(reps, '8')
    await user.click(within(dialogo).getByRole('button', { name: 'Guardar sesión' }))

    await waitFor(() => expect(screen.getByText('Sentadilla trasera')).toBeTruthy())
    const datos = JSON.parse(localStorage.getItem(CLAVE_V2))
    expect(datos.gimnasio).toHaveLength(1)
    expect(datos.gimnasio[0].ejercicios[0].series[0].peso).toBe(50)
    expect(datos.gimnasio[0].ejercicios[0].series[0].repeticiones).toBe(8)
  })

  it('el plan mensual guarda fecha de inicio y objetivos', async () => {
    const user = userEvent.setup()
    renderApp()
    await navegarA(user, 'Plan mensual')
    fireEvent.change(screen.getByLabelText('Fecha de inicio del mesociclo'), {
      target: { value: '2027-01-04' },
    })
    await user.type(screen.getByLabelText('Objetivo general'), 'Potencia de salto')
    await user.click(screen.getByRole('button', { name: 'Guardar plan mensual' }))
    await waitFor(() => expect(screen.getByText(/Plan mensual guardado/)).toBeTruthy())
    const datos = JSON.parse(localStorage.getItem(CLAVE_V2))
    expect(datos.plan.inicio).toBe('2027-01-04')
    expect(datos.plan.objetivoGeneral).toBe('Potencia de salto')
    expect(datos.plan.semanas).toHaveLength(4)
  })

  it('muestra estados vacíos sin datos (no inventa estadísticas)', async () => {
    const user = userEvent.setup()
    renderApp()
    await navegarA(user, 'Estadísticas')
    expect(screen.getByText(/Aún no hay registros suficientes/)).toBeTruthy()
    await navegarA(user, 'Cargas')
    expect(screen.getAllByText(/Sin datos|Sin sesiones|sin registros/i).length).toBeGreaterThan(0)
  })

  it('el entrenador IA exige conexión y ofrece borrador local etiquetado', async () => {
    const user = userEvent.setup()
    renderApp()
    await navegarA(user, 'Entrenador IA')
    expect(screen.getAllByText(/ARQUERO PRO Coach/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/servicio proxy/i).length).toBeGreaterThan(0)

    // Generar borrador local SIN conexión: debe quedar etiquetado como local
    await user.click(screen.getByRole('button', { name: 'Generar propuesta' }))
    await user.click(screen.getByRole('button', { name: /Generar borrador local/i }))
    await waitFor(() =>
      expect(screen.getAllByText(/reglas de periodización/i).length).toBeGreaterThan(0),
    )
    expect(screen.getByText('Pendiente')).toBeTruthy()

    // Guardar como propuesta pendiente
    const btnGuardar = screen.getByRole('button', { name: /Guardar como propuesta pendiente/i })
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    await user.click(btnGuardar)
    await waitFor(() => expect(screen.getByText(/Pendiente de aprobación/i)).toBeTruthy())
    const datos = JSON.parse(localStorage.getItem(CLAVE_V2))
    expect(datos.propuestas).toHaveLength(1)
    expect(datos.propuestas[0].estado).toBe('pendiente')
    expect(datos.propuestas[0].fuente).toBe('local')
    // Ningún peso inventado en la propuesta
    const sinPesos = datos.propuestas[0].datos.sesiones.every(s =>
      s.ejercicios.every(ej => ej.pesoKg === null),
    )
    expect(sinPesos).toBe(true)
  })

  it('la pestaña Conexión ofrece el canal de clave directa cifrada', async () => {
    const user = userEvent.setup()
    renderApp()
    await navegarA(user, 'Entrenador IA')
    await user.click(screen.getByRole('button', { name: 'Conexión' }))
    expect(screen.getByText(/Canal 1 — Clave directa/)).toBeTruthy()
    expect(screen.getByLabelText(/Tu clave de Gemini/)).toBeTruthy()
    expect(screen.getByLabelText(/Contraseña maestra/)).toBeTruthy()
    expect(
      screen.getByText(/Nunca se guarda en el repositorio/i),
    ).toBeTruthy()
    expect(screen.getByText(/Canal 2 — Proxy/)).toBeTruthy()
  })

  it('el chat sin conexión muestra instrucciones en lugar de fallar en silencio', async () => {
    const user = userEvent.setup()
    renderApp()
    await navegarA(user, 'Entrenador IA')
    await user.click(screen.getByRole('button', { name: 'Conversar' }))
    await user.type(
      screen.getByLabelText('Pregunta al entrenador'),
      '¿Cómo distribuyo la carga esta semana?',
    )
    await user.click(screen.getByRole('button', { name: 'Enviar' }))
    await waitFor(() =>
      expect(
        screen.getByText(/Configura primero la clave de Gemini o el proxy/i),
      ).toBeTruthy(),
    )
  })

  it('flujo completo: propuesta → aprobación → calendario', async () => {
    const user = userEvent.setup()
    renderApp()

    // 1. Generar borrador local y guardarlo
    await navegarA(user, 'Entrenador IA')
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await user.click(screen.getByRole('button', { name: 'Generar propuesta' }))
    await user.click(screen.getByRole('button', { name: /Generar borrador local/i }))
    await waitFor(() => expect(screen.getByText(/Pendiente/)).toBeTruthy())
    await user.click(screen.getByRole('button', { name: /Guardar como propuesta pendiente/i }))
    await waitFor(() => {
      const datos = JSON.parse(localStorage.getItem(CLAVE_V2))
      expect(datos.propuestas).toHaveLength(1)
    })

    // 2. Ir a propuestas (confirm → navega)
    window.location.hash = '#/propuestas'
    await waitFor(() => expect(screen.getByRole('heading', { name: /Propuestas pendientes/ })).toBeTruthy())

    // 3. Aprobar e integrar al calendario
    const fila = screen.getAllByText(/Borrador local/)[0].closest('.fila')
    await user.click(within(fila).getByRole('button', { name: 'Revisar' }))
    const dialogo = await screen.findByRole('dialog')
    await user.click(within(dialogo).getByRole('button', { name: 'Aprobar propuesta' }))

    await waitFor(() => {
      const datos = JSON.parse(localStorage.getItem(CLAVE_V2))
      expect(datos.propuestas[0].estado).toBe('aprobada')
      expect(datos.calendario.length).toBeGreaterThan(0)
      expect(datos.calendario[0].estado).toBe('Programada')
    })
  })

  it('exporta un respaldo con la estructura correcta', async () => {
    const user = userEvent.setup()
    renderApp()
    await navegarA(user, 'Respaldo')
    expect(screen.getByText(/NO se sincronizan automáticamente/i)).toBeTruthy()

    // Interceptar la descarga (jsdom no implementa createObjectURL)
    const clicks = []
    URL.createObjectURL = vi.fn(() => 'blob:arquero-pro')
    URL.revokeObjectURL = vi.fn()
    const originalClick = HTMLAnchorElement.prototype.click
    HTMLAnchorElement.prototype.click = function () {
      clicks.push(this.download)
    }
    await user.click(screen.getByRole('button', { name: /Descargar respaldo/i }))
    HTMLAnchorElement.prototype.click = originalClick

    await waitFor(() => expect(screen.getByText(/Respaldo descargado/)).toBeTruthy())
    expect(clicks[0]).toMatch(/^ARQUERO_PRO_RESPALDO_\d{4}-\d{2}-\d{2}\.json$/)
  })

  it('la importación de un archivo inválido no toca los datos', async () => {
    const user = userEvent.setup()
    renderApp()
    // Sembrar un dato
    localStorage.setItem(
      CLAVE_V2,
      JSON.stringify({ ...estadoInicial(), perfil: { ...estadoInicial().perfil, peso: '70' } }),
    )
    __reiniciarCache()
    window.location.hash = '#/respaldo'
    await waitFor(() =>
      expect(screen.getAllByRole('heading', { name: /Respaldo/ }).length).toBeGreaterThan(0),
    )

    const input = screen.getByLabelText('Seleccionar archivo de respaldo')
    const archivo = new File(['no soy un respaldo'], 'malo.json', { type: 'application/json' })
    await user.upload(input, archivo)

    await waitFor(() => expect(screen.getByText(/No se pudo importar/)).toBeTruthy())
    const datos = JSON.parse(localStorage.getItem(CLAVE_V2))
    expect(datos.perfil.peso).toBe('70')
  })

  it('la biblioteca recupera fragmentos reales y nunca inventa', async () => {
    const user = userEvent.setup()
    renderApp()
    await navegarA(user, 'Biblioteca')
    // Libros de Anselmi cargados: se declara con transparencia
    expect(screen.getByText(/Libros cargados:/i)).toBeTruthy()
    expect(screen.getByText(/Nunca se inventan\s+citas/i) || screen.getByText(/Nunca se inventan/i)).toBeTruthy()

    // Los libros del repositorio deben estar listados
    expect(screen.getByText(/Documentos del repositorio/)).toBeTruthy()
    expect(screen.getAllByText(/Manual de Fuerza, Potencia/i).length).toBeGreaterThan(0)

    // Búsqueda recuperable real sobre los libros cargados, con libro y página
    const consulta = screen.getByLabelText('Consulta')
    await user.type(consulta, 'pliometría potencia')
    await user.click(screen.getByRole('button', { name: /Buscar fragmentos/ }))
    await waitFor(() => expect(document.querySelector('.fuente-doc')).toBeTruthy())
    const fuente = document.querySelector('.fuente-doc').textContent
    expect(fuente).toMatch(/Anselmi/)
    expect(fuente).toMatch(/pág\. \d+/)
  })

  it('el calendario muestra la cuadrícula mensual y filtros', async () => {
    const user = userEvent.setup()
    renderApp()
    await navegarA(user, 'Calendario')
    const celdas = screen.getAllByRole('gridcell')
    expect(celdas).toHaveLength(42)
    expect(screen.getByLabelText('Filtrar por tipo')).toBeTruthy()
    expect(screen.getByLabelText('Filtrar por estado')).toBeTruthy()
    // Navegación de meses
    await user.click(screen.getByRole('button', { name: 'Mes siguiente' }))
    await user.click(screen.getByRole('button', { name: 'Hoy' }))
    expect(screen.getAllByRole('gridcell')).toHaveLength(42)
  })

  it('cargarDatos persiste el estado inicial al abrir la app', () => {
    renderApp()
    const datos = cargarDatos()
    expect(datos.version).toBe(2)
    expect(datos.chat).toEqual([])
    expect(datos.biblioteca).toEqual([])
  })
})

describe('entrenador IA en la interfaz', () => {
  beforeEach(() => {
    localStorage.clear()
    __reiniciarCache()
    window.location.hash = ''
    vi.restoreAllMocks()
  })

  it('genera una propuesta con la IA, la repara y la deja pendiente de aprobación', async () => {
    const user = userEvent.setup()
    // La IA responde con una sola sesión (caso que antes rompía).
    const propuestaPobre = {
      tipo: 'rutina_gimnasio',
      nombre: 'Rutina de pierna',
      sesiones: [
        {
          fecha: '2026-12-15',
          tipo: 'Gimnasio',
          nombre: 'Pierna',
          duracion: 60,
          rpe: 7,
          ejercicios: [
            { nombre: 'Sentadilla', objetivo: 'Fuerza', series: 4, repeticiones: 8, pesoKg: null },
          ],
        },
      ],
      justificacion: 'Trabajo de fuerza de piernas.',
    }
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            candidates: [
              {
                content: { parts: [{ text: JSON.stringify(propuestaPobre) }] },
                finishReason: 'STOP',
              },
            ],
          }),
      }),
    )
    // Clave desbloqueada en la sesión para que la app se considere conectada.
    const { guardarClaveDirecta } = await import('../src/secrets.js')
    await guardarClaveDirecta('clave-de-prueba', 'maestra-123', true)

    renderApp()
    await navegarA(user, 'Entrenador IA')
    await user.click(screen.getByRole('button', { name: 'Generar propuesta' }))
    await user.click(screen.getByRole('button', { name: /Generar con Gemini/i }))

    await waitFor(
      () => expect(screen.getByText(/Propuesta generada y verificada/i)).toBeTruthy(),
      { timeout: 4000 },
    )
    expect(screen.getByRole('button', { name: /Guardar como propuesta pendiente/i })).toBeTruthy()

    vi.spyOn(window, 'confirm').mockReturnValue(false)
    await user.click(screen.getByRole('button', { name: /Guardar como propuesta pendiente/i }))
    await waitFor(() =>
      expect(screen.getByText(/PENDIENTE de aprobación/i)).toBeTruthy(),
    )
    const datos = JSON.parse(localStorage.getItem(CLAVE_V2))
    expect(datos.propuestas).toHaveLength(1)
    expect(datos.propuestas[0].estado).toBe('pendiente')
    expect(datos.propuestas[0].datos.sesiones.length).toBeGreaterThanOrEqual(3)
  })
})
