import { useId, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

// Campo de contraseña con botón "Mostrar" (informe de pruebas: en el celular,
// escribir una contraseña a ciegas es la causa más común de registros fallidos).
export default function CampoContrasena({ etiqueta = 'Contraseña', ayuda = null, ...resto }) {
  const [visible, setVisible] = useState(false)
  const id = useId()
  return (
    <>
    <label className="etiqueta-campo" htmlFor={id}>{etiqueta}</label>
    <div className="campo-contrasena">
      <input
        id={id}
        className="entrada"
        type={visible ? 'text' : 'password'}
        placeholder={etiqueta}
        aria-label={etiqueta}
        {...resto}
      />
      <button
        type="button"
        className="mostrar-contrasena"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Ocultar la contraseña' : 'Mostrar la contraseña'}
        aria-pressed={visible}
      >
        {visible ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
      </button>
    </div>
    {ayuda && <p className="ayuda">{ayuda}</p>}
    </>
  )
}
