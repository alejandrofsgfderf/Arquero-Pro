// ============================================================
// ARQUERO PRO — Prueba rápida de tu clave de Gemini
//
// La clave se pasa por VARIABLE DE ENTORNO: nunca se escribe
// en archivos, nunca va al repositorio, nunca aparece en el
// código de la aplicación.
//
// Uso:
//   GEMINI_API_KEY="tu-clave" node serverless/probar-clave.mjs
//
// Windows (PowerShell):
//   $env:GEMINI_API_KEY="tu-clave"; node serverless/probar-clave.mjs
// ============================================================

const clave = process.env.GEMINI_API_KEY

if (!clave) {
  console.error('✗ Falta la variable de entorno GEMINI_API_KEY.')
  console.error('  Ejemplo:  GEMINI_API_KEY="..." node serverless/probar-clave.mjs')
  process.exit(1)
}

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models'
const MODELO = process.argv[2] || 'gemini-2.0-flash'

console.log('1) Consultando modelos disponibles en tu cuenta…')
try {
  const r = await fetch(`${BASE}?key=${clave}`)
  if (!r.ok) {
    const e = await r.json().catch(() => ({}))
    console.error(`✗ Gemini respondió HTTP ${r.status}: ${e?.error?.message || 'sin detalle'}`)
    if (r.status === 400 || r.status === 403) {
      console.error('  → Clave inválida o sin permiso. Verifica en https://aistudio.google.com/apikey')
    }
    process.exit(1)
  }
  const datos = await r.json()
  const modelos = (datos.models || [])
    .map(m => (m.name || '').replace(/^models\//, ''))
    .filter(Boolean)
  console.log(`✓ ${modelos.length} modelos disponibles. Primeros:`)
  console.log('  ' + modelos.slice(0, 8).join('\n  '))
  if (modelos.length && !modelos.includes(MODELO)) {
    console.log(`  (nota: "${MODELO}" no aparece; usa uno de la lista)`)
  }
} catch (error) {
  console.error(`✗ No se pudo conectar con Gemini: ${error.message}`)
  console.error('  Revisa tu conexión a internet.')
  process.exit(1)
}

console.log(`\n2) Generando una respuesta de prueba con "${MODELO}"…`)
try {
  const r = await fetch(`${BASE}/${encodeURIComponent(MODELO)}:generateContent?key=${clave}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: 'Responde exactamente: ARQUERO PRO listo' }] }],
      generationConfig: { temperature: 0, maxOutputTokens: 20 },
    }),
  })
  const datos = await r.json()
  if (!r.ok) {
    console.error(`✗ Error ${r.status}: ${datos?.error?.message || 'sin detalle'}`)
    process.exit(1)
  }
  const texto = datos?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || ''
  if (!texto) {
    console.error('✗ Gemini devolvió una respuesta vacía.')
    process.exit(1)
  }
  console.log(`✓ Respuesta: "${texto.trim()}"`)
  console.log('\n✓ TU CLAVE FUNCIONA. Ahora:')
  console.log('   1. Despliega el proxy:  wrangler deploy serverless/cloudflare-worker.js --name arquero-pro-proxy')
  console.log('   2. Guarda la clave:     wrangler secret put GEMINI_API_KEY')
  console.log('   3. En la app: Entrenador IA → Conexión → pega la URL → Probar conexión.')
  console.log('\n⚠ Recuerda: la clave NUNCA va en el repositorio ni en el código.')
} catch (error) {
  console.error(`✗ Falló la prueba de generación: ${error.message}`)
  process.exit(1)
}
