// Mensajes de error para personas (informe de pruebas, hallazgos 6 y 34).
//
// La app mostraba el texto de la excepción tal cual: "TypeError: Failed to
// fetch" en la ficha de quien encontró una mascota con mala señal, o "email
// rate limit exceeded" en inglés al crear la cuenta. Eso no le dice a nadie qué
// hacer. Acá se decide qué pasó (sin conexión, demasiados pedidos, otra cosa) y
// se le ofrece una salida; el detalle técnico no se muestra.

const TEXTO_RED = /failed to fetch|networkerror|network request failed|load failed|fetch failed|err_internet|offline/i
const TEXTO_LIMITE = /rate limit|too many requests|demasiados/i

function textoDe(error) {
  if (!error) return ''
  return String(error.message ?? error)
}

export function esErrorDeRed(error) {
  return TEXTO_RED.test(textoDe(error)) || (typeof navigator !== 'undefined' && navigator.onLine === false)
}

export function esLimiteDePedidos(error) {
  return error?.status === 429 || TEXTO_LIMITE.test(textoDe(error))
}

// `accion` completa "No pudimos …": "guardar los cambios", "cargar tu perfil".
export function mensajeDeError(error, accion = 'completar la operación') {
  if (esErrorDeRed(error)) return 'No hay conexión con el servidor. Revisá tu señal y probá de nuevo.'
  if (esLimiteDePedidos(error)) return 'Hay muchos pedidos en este momento. Esperá unos minutos y probá de nuevo.'
  return `No pudimos ${accion}. Probá de nuevo en un momento.`
}
