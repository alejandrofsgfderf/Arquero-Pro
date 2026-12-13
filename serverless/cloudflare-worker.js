// ============================================================
// ARQUERO PRO — Proxy de Gemini para Cloudflare Workers
// La clave API vive en un secreto del Worker, NUNCA en el
// código del navegador.
//
// Despliegue (gratis):
//   1. npm i -g wrangler
//   2. wrangler secret put GEMINI_API_KEY
//   3. wrangler deploy
//   4. Copia la URL y pégala en Ajustes del entrenador IA.
// ============================================================

export default {
  async fetch(request, env) {
    const origen = request.headers.get('Origin') || '*'
    const cabeceras = {
      'Access-Control-Allow-Origin': origen,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Content-Type': 'application/json; charset=utf-8',
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: cabeceras })
    }

    if (!env.GEMINI_API_KEY) {
      return json(
        { error: 'El servidor no tiene configurada GEMINI_API_KEY.' },
        500,
        cabeceras,
      )
    }

    const base = `https://generativelanguage.googleapis.com/v1beta/models`

    // GET → lista de modelos disponibles en la cuenta
    if (request.method === 'GET') {
      try {
        const r = await fetch(`${base}?key=${env.GEMINI_API_KEY}`)
        if (!r.ok) {
          return json({ error: `Gemini respondió HTTP ${r.status}.` }, 502, cabeceras)
        }
        const datos = await r.json()
        const modelos = (datos.models || [])
          .map(m => m.name?.replace(/^models\//, ''))
          .filter(Boolean)
        return json({ models: modelos }, 200, cabeceras)
      } catch {
        return json({ error: 'No se pudo consultar Gemini.' }, 502, cabeceras)
      }
    }

    if (request.method !== 'POST') {
      return json({ error: 'Método no permitido.' }, 405, cabeceras)
    }

    let cuerpo
    try {
      cuerpo = await request.json()
    } catch {
      return json({ error: 'JSON inválido.' }, 400, cabeceras)
    }

    const model = cuerpo.model || 'gemini-2.0-flash'
    const system = typeof cuerpo.system === 'string' ? cuerpo.system : ''
    const messages = Array.isArray(cuerpo.messages) ? cuerpo.messages : []
    if (messages.length === 0) {
      return json({ error: 'Faltan mensajes.' }, 400, cabeceras)
    }

    // Formato Gemini: contents + systemInstruction
    const contents = messages.map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.content ?? '') }],
    }))

    try {
      const respuesta = await fetch(`${base}/${encodeURIComponent(model)}:generateContent?key=${env.GEMINI_API_KEY}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents,
          ...(system
            ? { systemInstruction: { parts: [{ text: system }] } }
            : {}),
          generationConfig: { temperature: 0.4, maxOutputTokens: 4096 },
        }),
      })
      const datos = await respuesta.json()
      if (!respuesta.ok) {
        const detalle =
          datos?.error?.message || `HTTP ${respuesta.status}`
        return json({ error: detalle }, respuesta.status, cabeceras)
      }
      const reply = datos?.candidates?.[0]?.content?.parts
        ?.map(p => p.text || '')
        .join('')
      if (!reply) {
        return json({ error: 'Gemini devolvió una respuesta vacía.' }, 502, cabeceras)
      }
      return json({ reply }, 200, cabeceras)
    } catch (e) {
      return json({ error: `Error de conexión con Gemini: ${e.message}` }, 502, cabeceras)
    }
  },
}

function json(objeto, estado, cabeceras) {
  return new Response(JSON.stringify(objeto), {
    status: estado,
    headers: cabeceras,
  })
}
