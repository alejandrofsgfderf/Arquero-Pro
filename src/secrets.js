// Almacenamiento SEGURO de la clave API de Gemini en el navegador del usuario.
//
// Diseño (dos capas):
// 1. La clave NUNCA se guarda en claro: se cifra con AES-256-GCM usando una
//    contraseña maestra que solo el usuario conoce, derivada con PBKDF2-SHA256
//    (310.000 iteraciones). El resultado queda en localStorage como un blob
//    ilegible; ni el repositorio ni el código público contienen la clave.
// 2. En memoria solo vive la clave mientras la sesión está desbloqueada
//    (variable de módulo) y, opcionalmente, en sessionStorage de la pestaña
//    para no volver a pedir la contraseña en cada recarga.
//
// La clave viaja de tu navegador a Google directamente (encabezado
// x-goog-api-key); el servidor de GitHub Pages solo sirve archivos estáticos
// y nunca ve la clave.

const CLAVE_BLOB = 'arqueroProGeminiCifrado'
const CLAVE_SESION = 'arqueroProGeminiDesbloqueada'
const ITERACIONES = 310000
const VERSION = 1

let memoria = null

const aB64 = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf)))

const desdeB64 = (s) => {
  const bin = atob(s)
  const u = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i += 1) u[i] = bin.charCodeAt(i)
  return u
}

const almacenar = (medio, llave, valor) => {
  try {
    if (valor === null) medio.removeItem(llave)
    else medio.setItem(llave, valor)
  } catch {
    /* modo privado sin almacenamiento: se ignora */
  }
}

const leer = (medio, llave) => {
  try {
    return medio.getItem(llave)
  } catch {
    return null
  }
}

async function derivarClave(password, salt) {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ITERACIONES, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

/** Cifra una clave API con la contraseña maestra → blob JSON guardable. */
export async function cifrarClave(clavePlana, password) {
  if (!clavePlana) throw new Error('La clave a cifrar está vacía.')
  if (!password || password.length < 6) {
    throw new Error('La contraseña maestra debe tener al menos 6 caracteres.')
  }
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const clave = await derivarClave(password, salt)
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    clave,
    new TextEncoder().encode(clavePlana),
  )
  return JSON.stringify({
    v: VERSION,
    kdf: 'PBKDF2-SHA256',
    it: ITERACIONES,
    alg: 'AES-GCM',
    salt: aB64(salt),
    iv: aB64(iv),
    ct: aB64(ct),
  })
}

/** Descifra el blob; lanza un error claro si la contraseña es incorrecta. */
export async function descifrarClave(blobJson, password) {
  let datos
  try {
    datos = JSON.parse(blobJson)
  } catch {
    throw new Error('El dato guardado no es una clave cifrada válida.')
  }
  if (!datos || datos.v !== VERSION || !datos.salt || !datos.iv || !datos.ct) {
    throw new Error('El formato de la clave cifrada no es compatible.')
  }
  const clave = await derivarClave(password, desdeB64(datos.salt))
  try {
    const plano = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: desdeB64(datos.iv) },
      clave,
      desdeB64(datos.ct),
    )
    const texto = new TextDecoder().decode(plano)
    if (!texto) throw new Error('vacía')
    return texto
  } catch {
    throw new Error('Contraseña maestra incorrecta.')
  }
}

export function hayClaveGuardada() {
  return Boolean(leer(localStorage, CLAVE_BLOB))
}

/** Guarda la clave cifrada y la deja desbloqueada en memoria. */
export async function guardarClaveDirecta(clavePlana, password, recordarPestana) {
  const blob = await cifrarClave(clavePlana, password)
  almacenar(localStorage, CLAVE_BLOB, blob)
  memoria = clavePlana
  if (recordarPestana) almacenar(sessionStorage, CLAVE_SESION, clavePlana)
  else almacenar(sessionStorage, CLAVE_SESION, null)
  return true
}

/** Intenta desbloquear con la contraseña; devuelve true o lanza error. */
export async function desbloquearClave(password, recordarPestana) {
  const blob = leer(localStorage, CLAVE_BLOB)
  if (!blob) throw new Error('No hay ninguna clave guardada en este navegador.')
  const plano = await descifrarClave(blob, password)
  memoria = plano
  if (recordarPestana) almacenar(sessionStorage, CLAVE_SESION, plano)
  return plano
}

/** Clave desbloqueada (memoria o pestaña) o null. */
export function claveActual() {
  if (memoria) return memoria
  const sesion = leer(sessionStorage, CLAVE_SESION)
  if (sesion) {
    memoria = sesion
    return sesion
  }
  return null
}

/** Desbloquea sin contraseña si la pestaña la conserva. */
export function reanudarSesion() {
  return claveActual()
}

/** Bloquea la clave en memoria (sigue guardada cifrada). */
export function bloquearClave() {
  memoria = null
  almacenar(sessionStorage, CLAVE_SESION, null)
}

/** Elimina la clave cifrada y cualquier rastro en claro del dispositivo. */
export function borrarClave() {
  memoria = null
  almacenar(localStorage, CLAVE_BLOB, null)
  almacenar(sessionStorage, CLAVE_SESION, null)
}
