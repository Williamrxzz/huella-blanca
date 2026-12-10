// Concordancia con el sexo de la mascota (hallazgo del informe: "Podría estar
// perdida" bajo la foto de un perro macho). Sin sexo cargado (mascotas viejas)
// se usa el femenino, como hasta ahora.
export function genero(sexo) {
  const macho = sexo === 'macho'
  return {
    perdido: macho ? 'perdido' : 'perdida',
    Perdido: macho ? 'Perdido' : 'Perdida',
    lo: macho ? 'lo' : 'la',
    Lo: macho ? 'Lo' : 'La',
    el: macho ? 'el' : 'la',
    solo: macho ? 'solo' : 'sola',
    sufijo: macho ? 'o' : 'a',
  }
}

// Primera letra en mayúscula ("perro" -> "Perro"): los datos se muestran parejos en todas las pantallas.
export function mayuscula(texto) {
  return texto ? texto.charAt(0).toUpperCase() + texto.slice(1) : texto
}
