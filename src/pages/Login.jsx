import CampoContrasena from '../components/CampoContrasena'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import Encabezado from '../components/Encabezado'
import BotonGoogle from '../components/BotonGoogle'

export default function Login() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [error, setError] = useState(null)
  const [enviando, setEnviando] = useState(false)

  async function iniciarSesion(e) {
    e.preventDefault()
    setEnviando(true)
    setError(null)

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password: contrasena,
    })

    setEnviando(false)
    if (error) setError('Email o contraseña incorrectos')
    else navigate('/panel')
  }

  return (
    <main className="pagina">
      <Encabezado volver="/" />
      <h1>Ingresar</h1>
      <p className="ayuda">Accedé para gestionar la búsqueda de tu mascota.</p>

      <form className="formulario-aviso" onSubmit={iniciarSesion}>
        <label className="etiqueta-campo" htmlFor="campo-email">Email</label>
        <input
          id="campo-email"
          className="entrada"
          type="email"
          placeholder="Email"
          aria-label="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
        />
        <CampoContrasena
          value={contrasena}
          onChange={(e) => setContrasena(e.target.value)}
          autoComplete="current-password"
          required
        />

        {error && <p className="ayuda error" role="alert">{error}</p>}

        <button className="boton" type="submit" disabled={enviando}>
          {enviando ? 'Ingresando…' : 'Ingresar'}
        </button>
      </form>

      <div className="separador-o"><span>o</span></div>
      <BotonGoogle />
      <p className="ayuda">Al continuar con Google aceptás la{' '}
        <Link to="/privacidad">política de privacidad</Link>.</p>

      <Link className="enlace-discreto" to="/recuperar">¿Olvidaste tu contraseña?</Link>

      <Link className="enlace-discreto" to="/registro">Crear una cuenta</Link>
      <Link className="enlace-discreto" to="/privacidad">Política de privacidad</Link>
    </main>
  )
}
