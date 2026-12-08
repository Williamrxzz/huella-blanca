// Pedido de ubicación con GPS.
//
// El límite de tiempo corre DESPUÉS de que la persona responde al cartel del
// permiso, no desde que se abre (informe de pruebas, hallazgo 12). Antes eran
// 8 s desde el principio: quien leía el cartel con calma y tocaba "Permitir" a
// los 10 s veía "No pudimos obtener tu ubicación" aunque el teléfono sí la
// tenía. Tres casos:
//
//   - permiso ya concedido: 8 s para obtener la posición;
//   - permiso por preguntar: se espera la respuesta al cartel (hasta un
//     minuto, para no dejar la pantalla colgada) y al concederlo empiezan los
//     8 s;
//   - permiso denegado: se sigue sin ubicación al instante.
//
// Algunos navegadores (Chrome/Safari en macOS sin permiso de Localización del
// sistema) nunca llaman ni al éxito ni al error, ignorando el timeout de la
// propia API: por eso el límite propio no depende de que el navegador responda.

const TRAS_EL_PERMISO_MS = 8000
const RESPUESTA_AL_CARTEL_MS = 60000
const SIN_API_DE_PERMISOS_MS = 15000

export async function pedirUbicacion({
  trasElPermiso = TRAS_EL_PERMISO_MS,
  respuestaAlCartel = RESPUESTA_AL_CARTEL_MS,
  sinApiDePermisos = SIN_API_DE_PERMISOS_MS,
} = {}) {
  if (!navigator.geolocation) return null

  let permiso = null
  try {
    permiso = (await navigator.permissions?.query({ name: 'geolocation' })) ?? null
  } catch {
    permiso = null
  }
  if (permiso?.state === 'denied') return null

  return new Promise((resolve) => {
    let resuelto = false
    let temporizador = null

    const finalizar = (valor) => {
      if (resuelto) return
      resuelto = true
      clearTimeout(temporizador)
      if (permiso) permiso.onchange = null
      resolve(valor)
    }
    const limite = (ms) => {
      clearTimeout(temporizador)
      temporizador = setTimeout(() => finalizar(null), ms)
    }

    if (!permiso) {
      limite(sinApiDePermisos)
    } else if (permiso.state === 'granted') {
      limite(trasElPermiso)
    } else {
      limite(respuestaAlCartel)
      permiso.onchange = () => {
        if (permiso.state === 'granted') limite(trasElPermiso)
        else if (permiso.state === 'denied') finalizar(null)
      }
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => finalizar({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => finalizar(null),
      { enableHighAccuracy: true, timeout: trasElPermiso },
    )
  })
}

// Para TRA04: nunca le pedimos permiso de ubicación a quien solo está
// mirando la ficha. Si el navegador ya lo tenía concedido de antes (por
// ejemplo, por haber usado "La vi acá"), la conseguimos en silencio; si
// no, no interrumpimos con un cartel de permiso.
export async function pedirUbicacionSiYaHayPermiso() {
  if (!navigator.permissions?.query) return null

  try {
    const estado = await navigator.permissions.query({ name: 'geolocation' })
    if (estado.state !== 'granted') return null
    return await pedirUbicacion()
  } catch {
    return null
  }
}
