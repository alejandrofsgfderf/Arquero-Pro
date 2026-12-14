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
| 10 | **Entrenador IA** | Gemini por **clave directa cifrada en tu navegador** o por **proxy seguro** (opcional): conversación con contexto real y generación de propuestas JSON validadas. |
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
npm test         # 126 pruebas (vitest + testing-library)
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
  gemini.js       cliente Gemini (canal directo y proxy) + prompts + contexto real
  secrets.js      cifrado local de la clave API (AES-256-GCM + PBKDF2)
  ui.jsx          componentes compartidos, ruteo por hash, gráficos SVG
  App.jsx         maquetación, navegación lateral/responsiva
  pages/          los 12 módulos
tests/            pruebas de almacén, planificación, estadísticas, conocimiento,
                  cifrado/canal directo e interfaz
serverless/       proxy opcional de Gemini (Cloudflare Workers / Vercel)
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

## 4. Entrenador IA (Gemini) — cómo activarlo

La clave de Gemini **no está ni puede estar** en el código público. Hay dos
canales (en la app: **Entrenador IA → Conexión**):

### Canal 1 — Clave directa (el más fácil; empieza por aquí)

1. Consigue tu clave en <https://aistudio.google.com/apikey>.
2. En la app: **Conexión → Canal 1** → pega la clave, elige una **contraseña
   maestra** (mínimo 6 caracteres) y pulsa *Guardar cifrada y verificar*.
3. Listo: la app verifica la clave contra Google y ya puedes conversar.

**Dónde queda la clave:** cifrada con AES-256-GCM + PBKDF2 (310.000
iteraciones) en el `localStorage` de **tu navegador**, protegida por tu
contraseña maestra. La contraseña nunca se guarda. En el repositorio, en
GitHub Pages y en el código **no hay nada**: la app viaja directamente de tu
navegador a Google con el encabezado `x-goog-api-key`, sin pasar por
servidores intermedios. Si olvidas la contraseña, vuelve a pegar la clave y
creas otra.

### Canal 2 — Proxy serverless (opcional, más seguro para compartir)

La clave vive en el servidor y **nunca** llega al navegador. Gratis:

```bash
# Opción recomendada: Cloudflare Workers
npm i -g wrangler && wrangler login
wrangler deploy serverless/cloudflare-worker.js --name arquero-pro-proxy
wrangler secret put GEMINI_API_KEY     # clave de https://aistudio.google.com/apikey
```

Luego en la app: **Conexión → Canal 2** → pega la URL → *Probar conexión* →
Guardar. Si hay URL válida se usa el proxy primero; si falla, se usa la clave
directa como respaldo. Detalles: [`serverless/README.md`](serverless/README.md).

**Estado:** el frontend está implementado y probado (cifrado local, validación,
errores de red, estados de carga, generación y aprobación de propuestas; 126
pruebas automatizadas). La conexión real con Gemini **no pudo probarse en este
entorno** porque la red del entorno no alcanza a Google: verifícala en la app
con el botón *Probar conexión*. Mientras no haya canal, el entrenador funciona
en modo *borrador local* etiquetado («sin IA»).

---

## 4-bis. Entrenador inteligente: qué analiza y qué verifica

Cada propuesta se genera con un **análisis deportivo real** construido desde tus
datos (no hay recomendaciones genéricas):

- perfil y objetivos; experiencia y equipamiento; disponibilidad declarada;
- cargas de las últimas 4 semanas (fútbol + gimnasio), RPE medio y **ACWR**;
- alertas de recuperación y sesiones ya realizadas;
- calendario próximo (partidos y entrenamientos) para no cargar fuerza el día
  previo a competir;
- antecedentes médicos y **tolerancia del hombro** declarados por ti.

**Un mesociclo se entrega completo**: 4 semanas con fechas reales consecutivas,
el número de sesiones semanales que pidas, repartidas en días separados, con
progresión y descarga justificadas.

**Verificación automática antes de mostrarla** (si falla, no se guarda):
fechas dentro del bloque · las 4 semanas cubiertas · máximo 6 sesiones por
semana · sin duplicados · repeticiones **o** segundos (nunca ambos) · series
1–15 · ningún peso inventado. Si algo no cumple, la app **le devuelve el error
concreto a la IA y le pide que lo corrija** una vez; si vuelve a fallar, te lo
dice y no guarda nada.

**Antecedente de clavícula:** el entrenador no asume dolor ni limitación
actuales, pero exige comprobar tolerancia y movilidad antes de cargas
exigentes de hombro y no prescribe máximos. Mientras no declares tolerancia ni
autorización médica, esos ejercicios quedan marcados como pendientes.

**Control del usuario sin cambios:** propuesta → revisión → aprobación →
ejecución. Nada se convierte en sesión realizada automáticamente ni se
sobrescriben rutinas aprobadas o registros históricos.

---

## 5. Biblioteca de Anselmi — los tres libros en uso

La carpeta `conocimientos/` contiene el texto de los tres libros de Horacio E.
Anselmi (aportados al repositorio) y la aplicación los usa en **ambas** formas
de generar la rutina:

| Libro | Texto en `conocimientos/` | Páginas |
| --- | --- | --- |
| Manual de Fuerza, Potencia y Acondicionamiento Físico | `anselmi-manual-fuerza-potencia.txt` | 201 |
| Actualizaciones sobre entrenamiento de la potencia | `anselmi-actualizaciones-potencia.txt` | 234 |
| Cantidad de Calidad (el arte de la preparación física, 2011) | `anselmi-cantidad-de-calidad.txt` (OCR) | 179 |

- **Cómo funciona la cita:** cada texto lleva marcadores `[página N]`; la app
  localiza el fragmento en el libro real y cita `(Libro, pág. N)`. Nunca se
  escribe una página sin encontrarla en el texto.
- **Entrenador IA (Gemini):** el prompt exige fundamentar en los libros y
  citar libro y página; el contexto incluye fragmentos recuperados por
  relevancia y una lista de **pasajes clave verificados** (potencia en tiempos
  cortos, 25–30 % a máxima velocidad, pliometría, zona media, unipodal,
  empuje, hombro/manguito, cadera/glúteo, carga-descarga, peso medio). Las
  citas que devuelve la IA se **depuran** contra las páginas realmente
  recuperadas: las inventadas se descartan.
- **Borrador local (sin IA):** las sesiones aplican esos principios
  (unipodal, pliometría con progresión y descarga, empuje explosivo con
  lanzamiento, zona media, hombro/cadera) y devuelve `fuentes` con libro y
  página, visibles en la propuesta.
- **Referencia bibliográfica:** `anselmi-referencia-bibliografica.txt` conserva
  la ficha verificable (ISBN 950-43-7504-9).
- **Avisos:** el texto de *Cantidad de Calidad* es **OCR** de un PDF escaneado
  (sin tildes, errores menores): se usa para fundamentar y localizar pasajes,
  no para citas literales. Los tres libros están bajo derechos de autor; los
  PDF (42 MB) quedan en el repositorio como respaldo, pero la app solo
  empaqueta los `.txt` (≈1,4 MB).

---

## 6. Informe de pruebas

Ver [`INFORME_DE_PRUEBAS.md`](INFORME_DE_PRUEBAS.md).

## 7. Versión original

Los archivos `ARQUERO_PRO_TRASLADO.zip`, `Modelfile.*` y `ARQUERO_PRO_DATOS (2).json`
se conservan como referencia de la versión anterior. La rama principal (`main`) no
se modificó: todo el trabajo está en la rama de entrega.

**Corrección (fallo detectado por Alejandro al usar la app):** al pedir una
*rutina* con un objetivo largo, la app podía responder «la IA no terminó la
propuesta». Causa real: la solicitud pedía 4 semanas × sesiones/semana también
para rutinas, y la validación exigía 4 semanas aunque no se hubieran pedido.
Ahora (1) la solicitud distingue rutina y mesociclo, (2) los defectos pequeños
(fechas fuera del bloque, duplicados, dosis contradictorias, semana vacía) se
**reparan automáticamente** antes de validar, (3) si Gemini se queda sin
espacio se reintenta con menos salida y textos breves, y (4) si aun así queda un
detalle, **la propuesta se muestra para revisarla** en lugar de perderla.

**Cuota gratuita de Gemini.** El plan gratuito limita las peticiones por día
(por ejemplo 20/día para un modelo flash). La app ahora:
1. explica el error **en español** y dice cuándo se libera la cuota, sin culpar a la clave;
2. intenta **otro modelo** de tu lista, porque cada uno tiene su propio límite;
3. muestra en «Conexión» la cuota real y cuántas peticiones quedan hoy (si Google la informa);
4. recuerda que el **borrador local** funciona sin cuota, sin claves y sin internet.

**¿Y usar la IA de Arena?** No es posible: Arena no expone su modelo como API y
no hay conector disponible para esta app. Cualquier botón que lo aparentara sería
una simulación, y aquí no se simula nada.

**Saturación y lentitud de Gemini.** Cuando Google tiene mucha demanda
(503 «high demand») o tarda, la app ahora:
1. reintenta sola hasta **3 veces** con pausas crecientes;
2. si se agota el tiempo, repite la consulta **una vez con más margen**
   (las propuestas esperan hasta 180 s y se amplían a ~5 min en el reintento);
3. traduce el mensaje técnico al español (nunca ves «high demand» en inglés);
4. muestra un aviso a los 20 s explicando que sigue intentándolo;
5. si aun así falla, te lo dice con claridad y te recuerda el borrador local.
