import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'

// Para quien no puede o no quiere usar la cámara: el código de 8 caracteres está
// impreso en la placa. Sin registrarse ni instalar nada, igual que escanear.
export default function IngresarCodigo() {
  const navigate = useNavigate()
  const [codigo, setCodigo] = useState('')
  const limpio = codigo.replace(/[^a-z0-9]/gi, '').toUpperCase()

  function abrir(e) {
    e.preventDefault()
    if (limpio.length >= 4) navigate(`/m/${limpio}`)
  }

  return (
    <form className="ingresar-codigo" onSubmit={abrir}>
      <label className="etiqueta-campo" htmlFor="codigo-placa">¿Preferís escribir el código de la placa?</label>
      <div className="fila-codigo">
        <input
          id="codigo-placa"
          className="entrada"
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
          placeholder="Ej.: C30A45A9"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck="false"
          maxLength={16}
        />
        <button className="boton secundario" type="submit" disabled={limpio.length < 4}>
          <Search size={18} aria-hidden="true" /> Buscar
        </button>
      </div>
    </form>
  )
}
