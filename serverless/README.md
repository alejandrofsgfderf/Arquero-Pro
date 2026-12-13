# Servicio proxy de Gemini para ARQUERO PRO — OPCIONAL

> **Este proxy es el Canal 2 (opcional).** La app ya incluye el **Canal 1**:
> guardar tu clave cifrada en tu navegador (*Entrenador IA → Conexión →
> Canal 1*) y llamar a Google directamente desde tu equipo. Usa el proxy si
> prefieres que la clave **no exista ni cifrada en el navegador** (p. ej. para
> compartir la app).

La aplicación es 100% estática (GitHub Pages). Este directorio contiene un
servicio intermediario (sencillo y de nivel gratuito) que guarda la clave en
sus secretos y hace las llamadas a Gemini por ti.

```
Navegador (ARQUERO PRO)  ──POST──▶  Proxy (tu clave aquí)  ──▶  Gemini API
```

## Qué incluye

| Archivo | Destino |
|---|---|
| `cloudflare-worker.js` | Cloudflare Workers (recomendado, gratis) |
| `vercel-api-gemini.js` | Vercel Functions → va en `api/gemini.js` |

**Contrato HTTP** (lo implementa el proxy y lo consume `src/gemini.js`):

- `POST` con `{ model, system, messages: [{role, content}] }` → `{ reply: string }`
- `GET` → `{ models: string[] }` (lista de modelos disponibles en tu cuenta)

## Opción A — Cloudflare Workers (recomendado)

1. Crea una cuenta gratuita en Cloudflare.
2. Instala el CLI: `npm i -g wrangler` y entra con `wrangler login`.
3. Crea el Worker con este archivo:
   `wrangler deploy cloudflare-worker.js --name arquero-pro-proxy`
4. Guarda tu clave de Google AI Studio como secreto:
   `wrangler secret put GEMINI_API_KEY`
5. Copia la URL (algo como `https://arquero-pro-proxy.tu-subdominio.workers.dev`).

## Opción B — Vercel

1. Crea una cuenta gratuita en Vercel.
2. Copia `vercel-api-gemini.js` a `api/gemini.js` de un proyecto Vercel.
3. Configura el secreto `GEMINI_API_KEY` en el panel del proyecto.
4. Despliega y usa `https://tu-proyecto.vercel.app/api/gemini` como URL.

## Opción C — Google Cloud Functions / Firebase Functions

Cualquier plataforma que ejecute un `fetch` a
`https://generativelanguage.googleapis.com/v1beta/models/{modelo}:generateContent`
sirve, mientras cumpla el contrato HTTP de arriba.

## Probar tu clave ANTES de desplegar

```bash
# Linux / macOS
GEMINI_API_KEY="tu-clave" node serverless/probar-clave.mjs

# Windows (PowerShell)
$env:GEMINI_API_KEY="tu-clave"; node serverless/probar-clave.mjs
```

El script lista los modelos de tu cuenta y genera una respuesta de prueba.
La clave viaja **solo por variable de entorno**: no se escribe en ningún
archivo ni en el repositorio.

> ⚠️ Si compartiste tu clave en un chat o documento, regenerala después de
> configurarla desde <https://aistudio.google.com/apikey> (las claves nuevas
> suelen empezar por `AIza`).

## Configuración en la aplicación

1. Abre ARQUERO PRO → **Entrenador IA → Conexión**.
2. Pega la URL del proxy.
3. Elige el modelo (el botón *Probar conexión* lee los modelos disponibles de
   tu cuenta).
4. Guarda. La clave **nunca** aparece en el código ni en tu navegador.

## Notas importantes

- **No se activa ningún servicio de pago**: los niveles gratuitos de Cloudflare
  y Vercel son suficientes para uso personal. Google AI Studio ofrece una capa
  gratuita de Gemini; revisa sus límites antes de usarlo.
- La clave (`GEMINI_API_KEY`) se obtiene en
  <a href="https://aistudio.google.com/apikey">https://aistudio.google.com/apikey</a>.
  Nunca la subas al repositorio ni la pegues en la aplicación.
- Si no despliegas el proxy, la aplicación sigue funcionando al 100% en todo
  lo demás, y el entrenador ofrece un **borrador local** etiquetado
  («sin IA») para propuestas básicas.
