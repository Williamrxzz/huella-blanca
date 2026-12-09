import { useEffect, useState } from 'react'
import { useMap } from 'react-leaflet'

// En el celular, un mapa que se mueve con un dedo atrapa el scroll de la página: quien baja y apoya el dedo
// sobre el mapa ya no puede seguir bajando (hay que buscar un píxel libre). Acá, con pantalla táctil, el mapa
// no se arrastra con un dedo (la página sigue deslizándose); se acerca, aleja y mueve con dos dedos (pellizcar)
// o con los botones + y −, y tocar sigue sirviendo para marcar un punto. Con mouse no cambia nada.
export default function GestoMapa() {
  const mapa = useMap()
  const [aviso, setAviso] = useState(false)

  useEffect(() => {
    if (!window.matchMedia?.('(pointer: coarse)').matches) return undefined
    const contenedor = mapa.getContainer()
    mapa.dragging.disable()
    let temporizador
    let avisado = false
    const alMover = (e) => {
      if (e.touches.length === 1 && !avisado) {
        avisado = true
        setAviso(true)
        clearTimeout(temporizador)
        temporizador = setTimeout(() => setAviso(false), 1800)
      }
    }
    const alSoltar = () => { avisado = false }
    contenedor.addEventListener('touchmove', alMover, { passive: true })
    contenedor.addEventListener('touchend', alSoltar, { passive: true })
    return () => {
      contenedor.removeEventListener('touchmove', alMover)
      contenedor.removeEventListener('touchend', alSoltar)
      clearTimeout(temporizador)
      mapa.dragging.enable()
    }
  }, [mapa])

  return aviso ? <div className="mapa-aviso" role="status">Para mover el mapa, usá dos dedos</div> : null
}
