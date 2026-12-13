// ============================================================
// ARQUERO PRO — Proxy de Gemini para Vercel Functions
// Ubicación: api/gemini.js
//
// Despliegue (nivel gratuito):
//   1. Importa el proyecto en Vercel.
//   2. Configura el secreto GEMINI_API_KEY en el panel
//      (Settings → Environment Variables).
//   3. Despliega y copia la URL https://tu-proyecto.vercel.app/api/gemini
//   4. Pégala en Ajustes del entrenador IA de ARQUERO PRO.
// ============================================================

const MODELOS_BASE = 'https://generativelanguage.googleapis.com/v1beta/models'

export default async function handler(req, res) {
  // CORS para GitHub Pages
  const origen = req.headers.origin || '*'
  res.setHeader('Access-Control-Allow-Origin', origen)
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  if (req.method === 'OPTIONS') return res.status(204).end()

  const clave = process.env.GEMINI_API_KEY
  if (!clave) {
    return res.status(500).json({ error: 'Falta GEMINI_API_KEY en el servidor.' })
  }

  if (req.method === 'GET') {
    try {
      const r = await fetch(`${MODELOS_BASE}?key=${clave}`)
      if (!r.ok) return res.status(502).json({ error: `Gemini HTTP ${r.status}` })
      const datos = await r.json()
      const models = (datos.models || [])
        .map(m => (m.name || '').replace(/^models\//, ''))
        .filter(Boolean)
      return res.status(200).json({ models })
    } catch {
      return res.status(502).json({ error: 'No se pudo consultar Gemini.' })
    }
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido.' })

  const { model = 'gemini-2.0-flash', system = '', messages = [] } = req.body || {}
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'Faltan mensajes.' })
  }

  const contents = messages.map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: String(m.content ?? '') }],
  }))

  try {
    const r = await fetch(
      `${MODELOS_BASE}/${encodeURIComponent(model)}:generateContent?key=${clave}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents,
          ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
          generationConfig: { temperature: 0.4, maxOutputTokens: 4096 },
        }),
      },
    )
    const datos = await r.json()
    if (!r.ok) {
      return res
        .status(r.status)
        .json({ error: datos?.error?.message || `HTTP ${r.status}` })
    }
    const reply = datos?.candidates?.[0]?.content?.parts
      ?.map(p => p.text || '')
      .join('')
    if (!reply) return res.status(502).json({ error: 'Respuesta vacía de Gemini.' })
    return res.status(200).json({ reply })
  } catch (e) {
    return res.status(502).json({ error: `Error de conexión: ${e.message}` })
  }
}
