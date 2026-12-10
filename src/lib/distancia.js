// Distancia entre dos coordenadas (Haversine) y textos cortos para mostrarla.
// La base tiene su propia `distancia_metros()`; esta es la misma fórmula para
// mostrar en el panel el dato de un escaneo sin una consulta más.
export function distanciaMetros(lat1, lng1, lat2, lng2) {
  const aRad = (g) => (g * Math.PI) / 180
  const dLat = aRad(lat2 - lat1)
  const dLng = aRad(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(aRad(lat1)) * Math.cos(aRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

// 145 m · 1,6 km · 12 km
export function textoDistancia(metros) {
  if (metros < 1000) return `${Math.round(metros / 5) * 5 || 5} m`
  const km = metros / 1000
  return `${km < 10 ? km.toFixed(1).replace('.', ',') : Math.round(km)} km`
}

// "hoy 20:35" · "ayer 20:35" · "9 dic, 20:35"
export function textoCuando(iso, ahora = new Date()) {
  const f = new Date(iso)
  const hora = f.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })
  const dia = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const dias = Math.round((dia(ahora) - dia(f)) / 86400000)
  if (dias === 0) return `hoy ${hora}`
  if (dias === 1) return `ayer ${hora}`
  return `${f.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }).replace('.', '')}, ${hora}`
}
