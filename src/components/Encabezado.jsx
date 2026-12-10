import { Link } from 'react-router-dom'
import { ChevronLeft, ScanLine } from 'lucide-react'

// Cabecera de todas las pantallas: el logo (va al inicio) y, si la pantalla
// tiene una pantalla "padre", un botón de volver a la izquierda, como en
// cualquier app móvil. Reemplaza los botones "Volver al panel" que antes iban
// al pie, con el mismo peso que las acciones principales.
export default function Encabezado({ volver = null, escanearOtra = false }) {
  return (
    <header className="encabezado">
      {volver && (
        <Link to={volver} className="encabezado-volver" aria-label="Volver">
          <ChevronLeft size={22} strokeWidth={2.25} aria-hidden="true" />
        </Link>
      )}
      <Link to="/" className="encabezado-logo-enlace" aria-label="Ir al inicio de Huella Blanca">
        <img src="/favicon.svg" alt="" className="encabezado-logo" />
        <span className="encabezado-nombre">Huella Blanca</span>
      </Link>
      {escanearOtra && (
        <Link to="/escanear" className="encabezado-escanear">
          <ScanLine size={18} aria-hidden="true" /> Escanear otra
        </Link>
      )}
    </header>
  )
}
