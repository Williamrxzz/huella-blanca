import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import Encabezado from '../components/Encabezado'

// Cualquier dirección que no existe (hallazgo 5: antes, pantalla en blanco).
export default function NoEncontrada() {
  return (
    <main className="pagina error-conexion">
      <Encabezado />
      <Compass size={40} strokeWidth={1.6} aria-hidden="true" />
      <h1>No encontramos esta dirección</h1>
      <p className="ayuda">
        Puede que el enlace esté mal escrito o que esa pantalla ya no exista. Si tenés la
        placa de una mascota, escaneala desde el inicio.
      </p>
      <Link className="boton" to="/">Ir al inicio</Link>
      <Link className="boton secundario" to="/escanear">Escanear un QR</Link>
    </main>
  )
}
