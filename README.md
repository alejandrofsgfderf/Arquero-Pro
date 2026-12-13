# ARQUERO PRO · Preparación física de arqueros

Aplicación web completa para gestionar la preparación física de **Freddy Alejandro**,
guardameta de fútbol: calendario, entrenamientos de fútbol y gimnasio, mesociclo de
cuatro semanas, estadísticas, control de cargas, biblioteca documental y un
**entrenador con inteligencia artificial (Gemini)**.

Todo en **español**, sin instalar Python, Ollama ni ejecutar comandos: se abre desde
una URL y funciona en computadores, tablets y celulares.

---

## 1. Características

| # | Módulo | Descripción |
|---|---|---|
| 1 | **Inicio** | Resumen deportivo, próximas sesiones, estado del mesociclo, alertas de recuperación, acceso rápido al entrenador IA. |
| 2 | **Mi perfil** | Datos personales, experiencia, objetivos, lesiones, equipamiento y disponibilidad. |
| 3 | **Calendario** | Cuadrícula mensual interactiva con filtros; tipos fútbol / arquero / gimnasio / partido / recuperación / descanso; estados programada / realizada / cancelada. |
| 4 | **Fútbol** | Registro de sesiones y partidos con duración, intensidad y RPE. |
| 5 | **Gimnasio** | Sesiones completas con ejercicios, series, repeticiones **o** segundos, peso, descanso y RPE. |
| 6 | **Plan mensual** | Mesociclo de 4 semanas configurable (fecha de inicio sin valores fijos), con borrador local de periodización. |
| 7 | **Estadísticas** | Sesiones, volumen, minutos, distribución, cumplimiento y progreso — **solo con registros reales**; sin datos muestra «—». |
| 8 | **Cargas y recuperación** | Carga semanal (duración × RPE), ratio aguda/crónica (ACWR), rachas y alertas derivadas de tus registros. |
| 9 | **Biblioteca** | Documentos de la carpeta `conocimientos/` (se cargan solos al compilar) + importación de textos (.txt/.md) + búsqueda de fragmentos con cita al documento; todo se inyecta en los prompts del entrenador IA. |
| 10 | **Entrenador IA** | Gemini vía proxy seguro: conversación con contexto real y generación de propuestas JSON validadas. |
| 11 | **Propuestas** | Cola de aprobación: revisar, editar (fechas, series, **pesos**), aprobar o rechazar. **Nada entra al plan o calendario sin aprobación.** |
| 12 | **Respaldo** | Exportar/importar JSON con validación y confirmación; compatible con los respaldos de la versión 1. |

**Seguridad de la planificación:** el entrenador no inventa pesos (un peso debe estar
entre los que ya registraste), distingue repeticiones de trabajos por segundos,
justifica la distribución de cargas, aplica progresión con descarga en la semana 4 y
no recomienda entrenar sobre lesiones activas.

### Almacenamiento

Los datos se guardan en el **almacenamiento local del navegador** (localStorage).
**No se sincronizan automáticamente entre dispositivos.** Usa el módulo *Respaldo*
para exportar un archivo JSON y llevarlo a otro equipo. No hay nube en esta versión.

---

## 2. Desarrollo

```bash
npm install
npm run dev      # desarrollo
npm test         # 51 pruebas (vitest + testing-library)
npm run build    # compila a dist/
npm run lint     # oxlint
npm run preview  # sirve dist/ en http://localhost:4173
```

Estructura:

```
conocimientos/    documentos .txt cargados automáticamente (p. ej. Anselmi)
src/
  store.js        almacenamiento + migración v1→v2 + respaldos
  stats.js        estadísticas y control de cargas (solo datos reales)
  planning.js     validación de propuestas + flujo de aprobación + borrador local
  knowledge.js    biblioteca documental (repositorio + importados) y recuperación
  gemini.js       cliente del proxy Gemini + prompts + contexto real
  ui.jsx          componentes compartidos, ruteo por hash, gráficos SVG
  App.jsx         maquetación, navegación lateral/responsiva
  pages/          los 12 módulos
tests/            pruebas de almacén, planificación, estadísticas, conocimiento e interfaz
serverless/       proxy de Gemini (Cloudflare Workers / Vercel)
.github/workflows/deploy.yml  publicación automática en GitHub Pages
```

---

## 3. Publicación en GitHub Pages (mínimo)

1. Sube este código a la rama `main` de tu repositorio.
2. En **Settings → Pages**, elige *Source: GitHub Actions*.
3. Cada push a `main` compila, prueba y publica automáticamente.

La app usa **rutas por hash** (`#/inicio`, `#/calendario`…) y `base: './'`, así que
funciona en `https://usuario.github.io/Arquero-Pro/` sin configuración adicional.

Publicación manual (alternativa):

```bash
npm run build
# sube el contenido de dist/ a la rama gh-pages (p. ej. con la acción "peaceiris/actions-gh-pages")
```

---

## 4. Entrenador IA (Gemini) — qué falta configurar

La clave de Gemini **no está ni puede estar** en el código público. Debes desplegar
el proxy incluido en [`serverless/`](serverless/README.md) (gratis):

```bash
# Opción recomendada: Cloudflare Workers
npm i -g wrangler && wrangler login
wrangler deploy serverless/cloudflare-worker.js --name arquero-pro-proxy
wrangler secret put GEMINI_API_KEY     # clave de https://aistudio.google.com/apikey
```

Luego, en la app: **Entrenador IA → Conexión** → pega la URL → *Probar conexión* →
Guardar.

**Estado:** el frontend está implementado y probado (validación, errores de red,
estados de carga, generación y aprobación de propuestas). La conexión real con
Gemini **no pudo probarse en este entorno** porque requiere tu clave y el proxy
desplegado; mientras no exista, el entrenador funciona en modo *borrador local*
etiquetado («sin IA») para propuestas básicas. Instrucciones exactas:
[`serverless/README.md`](serverless/README.md).

---

## 5. Biblioteca de Anselmi — transparencia

Verifiqué `origin/main`, todas las ramas, releases, las 87 entradas del ZIP y todo
el workspace: el manual **no estaba en el repositorio**
(`agente/conocimientos/`, `agente/textos/`,
`Digital_de_FUERZA_POTENCIA_y_ACONDICIONA.pdf` — inexistentes). Por eso:

- se incluyó la **referencia bibliográfica verificable** en
  `conocimientos/anselmi-referencia-bibliografica.txt` (ISBN 950-43-7504-9,
  Grupo Sobre Entrenamiento, con fuentes consultadas);
- **no se incluyen citas textuales inventadas**;
- la carpeta `conocimientos/` se carga **automáticamente**: coloca tu copia
  legal como `conocimientos/anselmi-manual.txt` (con `Título:` y `Autor:` en las
  dos primeras líneas) y recompila — aparecerá en la Biblioteca, será consultable
  y el entrenador IA lo citará en cada consulta a Gemini;
- alternativa sin recompilar: *Biblioteca → Importar documento* (solo en tu
  navegador; revisa los derechos de autor antes de subirlo a un repo público).

---

## 6. Informe de pruebas

Ver [`INFORME_DE_PRUEBAS.md`](INFORME_DE_PRUEBAS.md).

## 7. Versión original

Los archivos `ARQUERO_PRO_TRASLADO.zip`, `Modelfile.*` y `ARQUERO_PRO_DATOS (2).json`
se conservan como referencia de la versión anterior. La rama principal (`main`) no
se modificó: todo el trabajo está en la rama de entrega.
