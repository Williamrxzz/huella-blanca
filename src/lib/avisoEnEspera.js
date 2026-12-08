// Aviso que no pudo enviarse por falta de señal. Se guarda en este teléfono y
// la ficha lo reintenta sola al volver la conexión. Nunca rompe si el navegador
// no deja guardar (modo privado): en ese caso el aviso solo espera con la página abierta.
const clave = (codigo) => `avisoEnEspera:${codigo}`

export function guardarEnEspera(codigo, datos) {
  try { localStorage.setItem(clave(codigo), JSON.stringify(datos)) } catch { /* sin almacenamiento */ }
}

export function leerEnEspera(codigo) {
  try { return JSON.parse(localStorage.getItem(clave(codigo))) } catch { return null }
}

export function borrarEnEspera(codigo) {
  try { localStorage.removeItem(clave(codigo)) } catch { /* sin almacenamiento */ }
}
