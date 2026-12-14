# INFORME DE PRUEBAS — ARQUERO PRO v2

**Fecha:** 2026-12-14  
**Rama:** `arena/5ed957dc-arquero-pro`  
**Entorno:** Node.js 22 · Vite 8 · React 19 · Vitest 5 (jsdom)

---

## 1. Resumen de comandos ejecutados

| Comando | Resultado |
|---|---|
| `npm install` | ✅ 128 paquetes instalados |
| `npm run lint` (oxlint, 27 archivos) | ✅ **0 errores, 0 avisos** |
| `npm test` (Vitest) | ✅ **126/126 pruebas en 7 archivos** |
| `npm run build` (Vite) | ✅ compilación limpia · `dist/` 1 784 KB JS + 16 KB CSS (gzip 582 KB + 4 KB); el aumento es el texto de los 3 libros de Anselmi (≈1,4 MB) |
| `npm run preview` + verificación HTTP | ✅ `index.html` 200 · JS 200 · CSS 200 · foto 200 · rutas relativas (`./assets`) |

Duración total de la suite: ≈ 10 s.

---

## 2. Cobertura de las 15 verificaciones exigidas

| # | Verificación | Estado | Cómo se verificó |
|---|---|---|---|
| 1 | Compilación de React | ✅ | `npm run build` sin errores; bundle generado en `dist/` |
| 2 | Navegación completa | ✅ | Test *«navega por todas las secciones sin errores»*: 12 secciones, hash correcto en cada una y captura de errores `window.onerror` = 0 |
| 3 | Perfil deportivo | ✅ | Test *«guarda el perfil»*: edición, validación de rangos (30–250 kg) y persistencia en localStorage |
| 4 | Calendario | ✅ | Tests: cuadrícula de 42 celdas, filtros por tipo/estado, navegación de meses, alta de actividad con validación de RPE |
| 5 | Registro de entrenamientos | ✅ | Tests: sesión de fútbol (duración + RPE) y sesión de gimnasio completa (ejercicio, peso, series, repeticiones) persistidas |
| 6 | Plan mensual | ✅ | Test: fecha de inicio editable, objetivo general y 4 semanas guardados (sin fechas fijas en el código) |
| 7 | Estadísticas | ✅ | Test *«muestra estados vacíos sin datos»*: sin registros muestra «—»/estados vacíos, nunca cifras inventadas; cálculos unitarios en `stats.test.js` |
| 8 | Respaldo de datos | ✅ | Tests: exportación con nombre `ARQUERO_PRO_RESPALDO_AAAA-MM-DD.json`, importación de archivo inválido **no** toca los datos, validación v1/v2 y migración |
| 9 | Generación de propuestas | ✅ | Tests: borrador local de 12 sesiones/4 semanas generado y guardado como **pendiente** |
| 10 | Validación de rutinas | ✅ | Tests: fechas inválidas, sin nombre, sin repeticiones **ni** segundos → rechazados; trabajos por segundos aceptados |
| 11 | Aprobación manual | ✅ | Tests: nada entra al calendario antes de aprobar; al aprobar integra como *Programada*; rechazo con motivo; propuesta no aprobada no integra |
| 12 | Recuperación documental | ✅ | Suite `knowledge.test.js` (12 pruebas): los **3 libros de Anselmi** cargados al compilar con marcadores `[página N]`, búsqueda por relevancia con **libro + página**, citas verificadas contra el texto real (Manual pág. 9, Actualizaciones pág. 15/25/161, Cantidad de Calidad pág. 50, etc.), contexto con presupuesto acotado, importación/eliminación de documentos del usuario y bloqueo de borrado de los del repositorio |
| 13 | Integración con Gemini | ⚠️ **parcial** | Frontend completo y probado con dobles de red: los fragmentos de los libros de Anselmi y los pasajes clave verificados se envían en el prompt de cada propuesta; cifrado local de la clave (AES-256-GCM + PBKDF2), canal directo (`x-goog-api-key`, sin clave en la URL), respaldo automático del proxy a la clave directa, estados de error, generación y validación. **La llamada real NO se probó**: la red del entorno no alcanza a Google ni permite desplegar `serverless/`. Verifícalo en la app con *Probar conexión*. No se afirma que funcione en producción. |
| 14 | Compatibilidad móvil | ✅* | Diseño responsive por CSS (breakpoints 940/860/520 px, menú lateral colapsable, tablas con scroll, cuadrícula compacta) verificado en el código; *no hay navegador físico en el entorno* |
| 15 | Ausencia de errores críticos | ✅ | Suite completa sin excepciones; lint 0; navegación con captura de errores = 0 |

---

## 3. Detalle de las 126 pruebas

### `tests/store.test.js` (9)
Creación de estado · migración v1→v2 sin pérdidas (perfil, calendario, gimnasio, registros sueltos, propuestas) · suscriptores · error claro de cuota · exportación v2 · rechazo de respaldos ajenos/corruptos · importación v2 · **importación del formato v1 original** · colecciones completas.

### `tests/planning.test.js` (13)
Propuesta válida sin pesos · sin nombre/sesiones · sin reps ni segundos · isometrías por segundos · **neutraliza pesos no registrados** · conserva pesos registrados · fechas inválidas · aprobar/rechazar/reabrir · nada integra antes de aprobar · integración al calendario · integración del mesociclo al plan · bloqueo de integración sin aprobación · borrador local (4 semanas, descarga, **pesos siempre null**).

### `tests/stats.test.js` (12)
Sin datos → sin cifras · lunes de semana · agrupación de cargas solo de realizadas · ACWR insuficiente → null · ACWR con historial · cumplimiento · distribución por tipo · progreso por ejercicio · RPE promedio (descarta valores fuera de 1–10) · estado del mesociclo · próximas actividades · alerta de RPE ≥ 8 consecutivos.

### `tests/knowledge.test.js` (12)
Carga de `conocimientos/*.txt` al compilar · referencia bibliográfica de Anselmi con
ISBN y fuentes · **los tres libros de Anselmi cargados como texto real (más de 5 000
palabras cada uno, con marcadores `[página N]`)** · las tres referencias figuran como
disponibles · búsqueda **con relevancia** que devuelve libro y página del texto real ·
sin resultados inventados · **citas de Anselmi localizadas en la página exacta del
libro** (y una cita inexistente devuelve `null`, no se inventa) · normalización de
clave libro+página · contexto documental con libro y página y respeto del presupuesto
de caracteres · páginas recuperadas reales · importar/eliminar documentos del usuario ·
bloqueo de borrado de documentos del repositorio · rechazo de archivos demasiado cortos.

### `tests/secrets.test.js` (19)
Cifrado/descifrado de la clave con contraseña maestra · rechazo de contraseña
equivocada · exigencia de 6 caracteres · **la clave nunca aparece en claro en
localStorage/sessionStorage** · guardado por pestaña opcional · bloqueo/borrado
completos · desbloqueo con contraseña · **supervivencia a recarga (módulo
nuevo)** · validación de la clave contra Google (encabezado `x-goog-api-key`,
sin clave en la URL) · rechazo 403 con mensaje claro · generación de contenido
(mapeo de roles, systemInstruction) · error honesto sin canal · **respaldo del
proxy a la clave directa** · **modelo retirado por Google: se detecta y se
reintenta con el modelo vigente** · elección del flash más reciente entre los
modelos que admiten `generateContent` · **propuestas largas: pide JSON estricto con
8 192 tokens de salida y, si aun así se corta, reintenta una vez con instrucciones
de brevedad** (antes el JSON llegaba incompleto).

### `tests/entrenador.test.js` (40)
Planificación de 4 semanas: suma de fechas y ubicación en su semana (incluye
cruce de año) · mesociclo completo aceptado con resumen por semana · **rechazo
de mesociclos con semanas vacías, sin descripción de las 4 semanas, fechas
fuera del bloque, sesiones duplicadas, más de 6 sesiones semanales o dosis
contradictoria** · no guarda propuestas inválidas · avisos de choque con el
calendario y de RPE ≥ 9 · el prompt exige comprobar tolerancia de hombro por el
antecedente de clavícula · el contexto enviado incluye carga semanal, ACWR,
disponibilidad y antecedentes declarados · reparto de días · fechas reales del
bloque en la solicitud · corrección del intento anterior · **reparación automática del caso real: rutina
de una sola sesión completada a 3 días, sesión fuera del bloque recolocada,
semana vacía completada con la plantilla existente, duplicados descartados y
dosis contradictorias normalizadas** · una propuesta ya válida no se toca.

Además, **«los libros de Horacio Anselmi fundamentan la propuesta (IA y borrador local)»** (4 pruebas): el borrador local cita los libros con libro y página verificable (Manual pág. 9, Actualizaciones pág. 15/25, Cantidad de Calidad pág. 50, Manual pág. 173) sin páginas inventadas · el borrador incluye unipodal, pliometría, lanzamiento de balón medicinal, zona media y hombro · el prompt exige citar con libro y página y **nunca** inventar páginas · `generarPropuesta` envía fragmentos con página y pasajes clave, y **descarta las citas que la IA devuelve con página inexistente o libro desconocido**.

### `tests/app.test.jsx` (20)
Portada e identidad · navegación de las 12 secciones · perfil · calendario (alta + validación RPE) · fútbol · gimnasio · plan · estados vacíos · entrenador IA (conexión obligatoria + borrador local etiquetado) · chat sin conexión · **flujo completo propuesta → aprobación → calendario** · exportación de respaldo · importación inválida sin daños · biblioteca · cuadrícula y filtros · persistencia inicial · **pestaña Conexión con canal de clave directa cifrada**.

---

## 4. Verificación del servidor de vista previa

```
GET /                → 200 (HTML en español, lang="es")
GET /assets/*.js     → 200
GET /assets/*.css    → 200
GET /arquero.jpg     → 200
```

Rutas relativas (`./assets/…`) confirmadas ⇒ compatible con
`https://usuario.github.io/Arquero-Pro/` sin configuración extra.

---

## 5. Lo que NO se pudo verificar (sin fingirlo)

1. **Conexión real con Gemini.** La red de este entorno solo alcanza GitHub,
   npm y PyPI: no llega a `generativelanguage.googleapis.com` ni permite
   desplegar `serverless/`. Todo el flujo (cifrado local, canal directo,
   proxy con respaldo) está implementado y probado con dobles de red (errores
   HTTP, 403, sin conexión, respuestas vacías, JSON mal formado), pero la
   llamada real queda pendiente de probarla **en la app** con *Probar
   conexión* (canal 1) o desplegando `serverless/` (canal 2).
2. **Despliegue real en GitHub Pages.** La configuración (workflow, `base: './'`,
   rutas hash) está lista y el build se verificó, pero el primer push a `main`
   es el que publicará.
3. **Prueba en dispositivos físicos.** No hay navegador real en el entorno; la
   compatibilidad móvil se verificó por diseño CSS (media queries) y por la
   estructura semántica de la interfaz.
4. **Libros de Anselmi.** Los tres libros están cargados como texto en
   `conocimientos/` y la app los usa (búsqueda con página, pasajes clave
   verificados, borrador local y depuración de citas de la IA). Lo que **no**
   se pudo verificar aquí es la respuesta real de Gemini con esos fragmentos
   (red restringida): queda probado con dobles de red y hay que verlo en la app.
   Dos avisos: el texto de *Cantidad de Calidad* es **OCR** de un PDF escaneado
   (sin tildes, errores menores: no sirve para citas literales extensas) y los
   tres libros están **bajo derechos de autor** en un repositorio público; los
   PDF (42 MB) quedan como respaldo, pero solo se empaquetan los `.txt` (≈1,4 MB).

---

## 6. Funcionalidades pendientes

| Pendiente | Motivo | Qué falta |
|---|---|---|
| Entrenador IA con Gemini en producción | Requiere tu clave API (no puede vivir en el código público) | **Canal 1 (2 minutos):** en la app, *Conexión → Canal 1*, pega la clave y define una contraseña maestra → *Guardar cifrada y verificar*. **Canal 2 (opcional):** desplegar `serverless/` y pegar la URL en *Conexión*. La llamada real no se pudo probar desde este entorno (red restringida). |
| Citas literales extensas de *Cantidad de Calidad* | Su texto es OCR de un escaneo (sin tildes, errores menores) | Conseguir una versión digital con texto seleccionable y sustituir `conocimientos/anselmi-cantidad-de-calidad.txt` manteniendo los marcadores `[página N]`. Hoy se usa para fundamentar y localizar pasajes, no para citas literales. |
| Sincronización entre dispositivos | Decisión de diseño (sin servidores de datos) | Exportar/importar respaldos; futura opción: sincronía mediante algún backend (no implementada a propósito) |
| Importar PDF directamente | Requeriría una librería pesada de parsing | Convertir a .txt/.md e importar |
| Notificaciones/recordatorios | Requiere permisos del navegador y servicio push | Futura mejora |

Nada de lo anterior funciona de forma simulada: lo que está implementado está
probado, y lo que no está implementado se declara aquí.
