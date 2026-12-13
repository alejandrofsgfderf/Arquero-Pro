# INFORME DE PRUEBAS — ARQUERO PRO v2

**Fecha:** 2026-12-13  
**Rama:** `arena/5ed957dc-arquero-pro`  
**Entorno:** Node.js 22 · Vite 8 · React 19 · Vitest 5 (jsdom)

---

## 1. Resumen de comandos ejecutados

| Comando | Resultado |
|---|---|
| `npm install` | ✅ 128 paquetes instalados |
| `npm run lint` (oxlint, 24 archivos) | ✅ **0 errores, 0 avisos** |
| `npm test` (Vitest) | ✅ **51/51 pruebas en 4 archivos** |
| `npm run build` (Vite) | ✅ compilación limpia · `dist/` 334 KB JS + 16 KB CSS (gzip 100 KB + 4 KB) |
| `npm run preview` + verificación HTTP | ✅ `index.html` 200 · JS 200 · CSS 200 · foto 200 · rutas relativas (`./assets`) |

Duración total de la suite: ≈ 7 s.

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
| 12 | Recuperación documental | ✅ | Test: búsqueda en biblioteca sin documentos importados → mensaje explícito «sin coincidencias», sin inventar contenido; importación y búsqueda de textos cubiertas por `knowledge.js` |
| 13 | Integración con Gemini | ⚠️ **parcial** | Frontend completo y probado (estados de error, sin conexión, generación, validación). **La conexión real NO se probó**: requiere desplegar `serverless/` y tu `GEMINI_API_KEY`. No se afirma que funcione en producción. |
| 14 | Compatibilidad móvil | ✅* | Diseño responsive por CSS (breakpoints 940/860/520 px, menú lateral colapsable, tablas con scroll, cuadrícula compacta) verificado en el código; *no hay navegador físico en el entorno* |
| 15 | Ausencia de errores críticos | ✅ | Suite completa sin excepciones; lint 0; navegación con captura de errores = 0 |

---

## 3. Detalle de las 51 pruebas

### `tests/store.test.js` (9)
Creación de estado · migración v1→v2 sin pérdidas (perfil, calendario, gimnasio, registros sueltos, propuestas) · suscriptores · error claro de cuota · exportación v2 · rechazo de respaldos ajenos/corruptos · importación v2 · **importación del formato v1 original** · colecciones completas.

### `tests/planning.test.js` (13)
Propuesta válida sin pesos · sin nombre/sesiones · sin reps ni segundos · isometrías por segundos · **neutraliza pesos no registrados** · conserva pesos registrados · fechas inválidas · aprobar/rechazar/reabrir · nada integra antes de aprobar · integración al calendario · integración del mesociclo al plan · bloqueo de integración sin aprobación · borrador local (4 semanas, descarga, **pesos siempre null**).

### `tests/stats.test.js` (12)
Sin datos → sin cifras · lunes de semana · agrupación de cargas solo de realizadas · ACWR insuficiente → null · ACWR con historial · cumplimiento · distribución por tipo · progreso por ejercicio · RPE promedio (descarta valores fuera de 1–10) · estado del mesociclo · próximas actividades · alerta de RPE ≥ 8 consecutivos.

### `tests/app.test.jsx` (17)
Portada e identidad · navegación de las 12 secciones · perfil · calendario (alta + validación RPE) · fútbol · gimnasio · plan · estados vacíos · entrenador IA (conexión obligatoria + borrador local etiquetado) · chat sin conexión · **flujo completo propuesta → aprobación → calendario** · exportación de respaldo · importación inválida sin daños · biblioteca · cuadrícula y filtros · persistencia inicial.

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

1. **Conexión real con Gemini.** No existe clave API ni proxy desplegado en este
   entorno. Todo el flujo del lado del cliente está implementado y probado con
   dobles de red (errores HTTP, sin conexión, respuestas vacías, JSON mal formado),
   pero la llamada real queda pendiente de desplegar `serverless/` (instrucciones
   en `serverless/README.md`).
2. **Despliegue real en GitHub Pages.** La configuración (workflow, `base: './'`,
   rutas hash) está lista y el build se verificó, pero el primer push a `main`
   es el que publicará.
3. **Prueba en dispositivos físicos.** No hay navegador real en el entorno; la
   compatibilidad móvil se verificó por diseño CSS (media queries) y por la
   estructura semántica de la interfaz.
4. **Manual de Anselmi.** El archivo no existía en el repositorio: no se
   incluyeron citas para no inventarlas; sí se implementó la importación y el
   índice recuperable.

---

## 6. Funcionalidades pendientes

| Pendiente | Motivo | Qué falta |
|---|---|---|
| Entrenador IA con Gemini en producción | Requiere credenciales externas | Desplegar `serverless/` (gratis), guardar `GEMINI_API_KEY`, pegar la URL en *Conexión* |
| Citar el manual de Anselmi | El PDF/texto no estaba en el repositorio | Importar `Digital_de_FUERZA_POTENCIA_y_ACONDICIONA.txt` en *Biblioteca* |
| Sincronización entre dispositivos | Decisión de diseño (sin servidores de datos) | Exportar/importar respaldos; futura opción: sincronía mediante algún backend (no implementada a propósito) |
| Importar PDF directamente | Requeriría una librería pesada de parsing | Convertir a .txt/.md e importar |
| Notificaciones/recordatorios | Requiere permisos del navegador y servicio push | Futura mejora |

Nada de lo anterior funciona de forma simulada: lo que está implementado está
probado, y lo que no está implementado se declara aquí.
