import { useState } from 'react'
import { ChevronDown } from 'lucide-react'

// Dato largo (señas, salud): una línea que se despliega al tocarla, para no ocupar lugar.
export default function DatoPlegable({ titulo, texto }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <button type="button" className={`dato-plegable${abierto ? ' abierto' : ''}`} aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
      <span className="dato-plegable-texto"><b>{titulo}:</b> {texto}</span>
      <ChevronDown size={18} aria-hidden="true" />
    </button>
  )
}
