import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { RotateCw, WifiOff } from 'lucide-react'
import Encabezado from './Encabezado'

// Pantalla para cuando no se pudo cargar algo (informe de pruebas, hallazgos 5
// y 6). Dice qué pasó en palabras simples, ofrece "Reintentar" y reintenta
// sola cuando vuelve la señal. Si se le pasa `codigo` (la ficha de una placa),
// lo muestra para anotarlo: quien encontró una mascota quizás ya no esté ahí
// cuando vuelva la conexión.
export default function ErrorDeConexion({ mensaje, onReintentar, codigo = null }) {
  useEffect(() => {
    if (!onReintentar) return undefined
    window.addEventListener('online', onReintentar)
    return () => window.removeEventListener('online', onReintentar)
  }, [onReintentar])

  return (
    <main className="pagina error-conexion">
      <Encabezado />
      <WifiOff size={40} strokeWidth={1.6} aria-hidden="true" />
      <h1>{/conexión|señal/i.test(mensaje || '') ? 'No hay conexión' : 'No pudimos abrir esta pantalla'}</h1>
      <p className="ayuda" role="alert">{mensaje}</p>
      {codigo && (
        <div className="caracter">
          <strong>Si encontraste una mascota, anotá este código</strong>
          <p className="codigo-placa">{codigo}</p>
          <p className="ayuda">Abrí huella-blanca.vercel.app y escribilo cuando tengas señal.</p>
        </div>
      )}
      {onReintentar && (
        <button className="boton" type="button" onClick={onReintentar}>
          <RotateCw size={18} aria-hidden="true" /> Reintentar
        </button>
      )}
      <Link className="boton secundario" to="/">Ir al inicio</Link>
    </main>
  )
}
