import { genero } from '../lib/genero'
import IngresarCodigo from '../components/IngresarCodigo'
import CampoContrasena from '../components/CampoContrasena'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ChevronDown, MapPin, Phone } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { pedirUbicacion, pedirUbicacionSiYaHayPermiso } from '../lib/ubicacion'
import Encabezado from '../components/Encabezado'
import { FICHA_EJEMPLO } from '../lib/fichaEjemplo'
import AceptoPrivacidad from '../components/AceptoPrivacidad'
import Cargando from '../components/Cargando'
import ErrorDeConexion from '../components/ErrorDeConexion'
import { esErrorDeRed, mensajeDeError } from '../lib/errores'
import { guardarEnEspera, leerEnEspera, borrarEnEspera } from '../lib/avisoEnEspera'
import SinFoto from '../components/SinFoto'

function IconoWhatsApp(props) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M17.47 14.38c-.3-.15-1.75-.86-2.02-.96-.27-.1-.47-.15-.67.15-.2.3-.77.96-.94 1.15-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.48-1.76-1.66-2.06-.17-.3-.02-.46.13-.61.14-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.6-.91-2.2-.24-.58-.49-.5-.67-.5-.17-.01-.37-.01-.57-.01s-.52.07-.8.37c-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.75-.72 2-1.41.25-.69.25-1.28.17-1.41-.07-.12-.27-.2-.57-.35Z" />
      <path d="M12.02 2C6.5 2 2 6.48 2 12c0 1.85.5 3.58 1.38 5.07L2 22l5.07-1.33A9.96 9.96 0 0 0 12.02 22C17.53 22 22 17.52 22 12S17.53 2 12.02 2Zm0 18.2c-1.6 0-3.1-.45-4.37-1.23l-.31-.19-3.01.79.8-2.93-.2-.3A8.17 8.17 0 0 1 3.8 12c0-4.54 3.7-8.2 8.22-8.2 4.53 0 8.2 3.67 8.2 8.2 0 4.53-3.68 8.2-8.2 8.2Z" />
    </svg>
  )
}

// Los textos concuerdan con el sexo de la mascota (hallazgo 23); `g` viene de lib/genero.js.
// Dato largo (señas, salud): una línea que se despliega al tocarla, para no ocupar lugar.
function DatoPlegable({ titulo, texto }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <button type="button" className={`dato-plegable${abierto ? ' abierto' : ''}`} aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
      <span className="dato-plegable-texto"><b>{titulo}:</b> {texto}</span>
      <ChevronDown size={18} aria-hidden="true" />
    </button>
  )
}

const infoCaracter = (g, macho) => ({
  amigable: {
    etiqueta: 'Es amigable',
    recomendacion: `Podés acercarte con calma. Hablale suave y dejá que te huela la mano antes de tocar${g.lo}.`,
  },
  temerosa: {
    etiqueta: macho ? 'Es temeroso, acercate despacio' : 'Es temerosa, acercate despacio',
    recomendacion: `No ${g.lo} persigas ni le grites. Agachate, hablale bajito y dejá que sea ${macho ? 'él' : 'ella'} quien se acerque.`,
  },
  no_acercarse: {
    etiqueta: 'Mejor no acercarse, avisá al dueño',
    recomendacion: `No intentes tocar${g.lo} ni agarrar${g.lo}. Quedate a distancia, avisá al dueño con tu ubicación y esperá indicaciones.`,
  },
})

const CENTRO_INICIAL = { lat: -46.4380, lng: -67.5280 } // Caleta Olivia

// Los mapas se descargan recién cuando se muestran (ver MapasFicha.jsx).
const ZonaUltimaUbicacion = lazy(() => import('../components/MapasFicha').then((m) => ({ default: m.ZonaUltimaUbicacion })))
const SelectorLugar = lazy(() => import('../components/MapasFicha').then((m) => ({ default: m.SelectorLugar })))
const MapaCargando = () => <div className="mapa-domicilio mapa-cargando" aria-hidden="true" />

// `demo`: la ficha de ejemplo de /ejemplo. Misma pantalla, datos fijos
// (src/lib/fichaEjemplo.js); no lee ni escribe nada en la base.
export default function FichaPublica({ demo = false }) {
  const { codigo } = useParams()
  const [ficha, setFicha] = useState(demo ? FICHA_EJEMPLO : null)
  const [cargando, setCargando] = useState(!demo)
  const [error, setError] = useState(null)

  const [mostrarFormulario, setMostrarFormulario] = useState(false)
  const [buscandoUbicacion, setBuscandoUbicacion] = useState(false)
  const [ubicacion, setUbicacion] = useState(null)
  const [centroMapa, setCentroMapa] = useState(CENTRO_INICIAL)
  const [origenUbicacion, setOrigenUbicacion] = useState(null)
  const [situacion, setSituacion] = useState('la_vi_pasar')
  const [mensaje, setMensaje] = useState('')
  const [contacto, setContacto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [errorEnvio, setErrorEnvio] = useState(null)
  const [avisoEnviado, setAvisoEnviado] = useState(false)
  const [avistamientoId, setAvistamientoId] = useState(null)
  const [mostrarCuenta, setMostrarCuenta] = useState(false)
  const [nombreCuenta, setNombreCuenta] = useState('')
  const [emailCuenta, setEmailCuenta] = useState('')
  const [contrasenaCuenta, setContrasenaCuenta] = useState('')
  const [creandoCuenta, setCreandoCuenta] = useState(false)
  const [errorCuenta, setErrorCuenta] = useState(null)
  const [cuentaCreada, setCuentaCreada] = useState(false)
  const [emailYaRegistrado, setEmailYaRegistrado] = useState(false)
  const [aceptaPrivacidad, setAceptaPrivacidad] = useState(false)
  const [notaContactoDemo, setNotaContactoDemo] = useState(false)
  // Se marca en el mismo instante del toque (el estado de React llega tarde): con
  // dos toques seguidos salían dos pedidos y el segundo daba error 409 (hallazgo 14).
  const envioEnCurso = useRef(false)
  // Aviso que no salió por falta de señal y espera a que vuelva (idea del informe: el collar
  // se escanea justo donde a veces no hay cobertura).
  const [enEspera, setEnEspera] = useState(() => (demo ? null : leerEnEspera(codigo)))
  // DAT01 registra cada escaneo; si la primera vez no hubo conexión, se registra al reintentar.
  const escaneoRegistrado = useRef(false)

  const registrarEscaneo = useCallback(async () => {
    if (escaneoRegistrado.current) return
    escaneoRegistrado.current = true
    // DAT01 pide registrar CADA escaneo, no solo los que tienen ubicación:
    // sin permiso concedido de antes, igual queda la fecha y hora.
    const ubicacion = await pedirUbicacionSiYaHayPermiso()
    const { error: errorEscaneo } = await supabase.rpc('registrar_escaneo', {
      p_codigo: codigo,
      p_lat: ubicacion?.lat ?? null,
      p_lng: ubicacion?.lng ?? null,
    })
    if (errorEscaneo) escaneoRegistrado.current = false
  }, [codigo])

  const cargarFicha = useCallback(async () => {
    setCargando(true)
    setError(null)
    try {
      const { data, error: errorFicha } = await supabase.rpc('ficha_publica', { p_codigo: codigo })
      if (errorFicha) setError(errorFicha)
      else {
        setFicha(data)
        registrarEscaneo() // si falló la primera vez, se recupera acá
      }
    } catch (e) {
      setError(e)
    }
    setCargando(false)
  }, [codigo, registrarEscaneo])

  useEffect(() => {
    if (demo) return // el ejemplo no lee ni registra nada
    escaneoRegistrado.current = false
    // La carga también la llama el botón Reintentar, por eso es una función aparte.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargarFicha()
    registrarEscaneo()
  }, [demo, cargarFicha, registrarEscaneo])

  async function abrirFormulario() {
    setMostrarFormulario(true)
    setBuscandoUbicacion(true)
    const resultado = await pedirUbicacion()
    if (resultado) {
      setUbicacion(resultado)
      setCentroMapa(resultado)
      setOrigenUbicacion('gps')
    }
    setBuscandoUbicacion(false)
  }

  function elegirEnMapa(coords) {
    setUbicacion(coords)
    setOrigenUbicacion('manual')
  }

  async function enviarAviso(e) {
    e.preventDefault()
    setErrorEnvio(null)

    // TRA11: el aviso nunca depende del GPS ni del mapa. Sin punto marcado,
    // alcanza con describir el lugar en el texto (la base exige lo mismo).
    if (!ubicacion && !mensaje.trim()) {
      setErrorEnvio('Marcá en el mapa dónde la viste, o contanos el lugar en el texto (calle, esquina, algo que haya cerca).')
      return
    }

    if (demo) {
      // Ejemplo: no se manda nada, solo se muestra lo que vería la persona.
      setAvisoEnviado(true)
      return
    }

    if (envioEnCurso.current) return
    envioEnCurso.current = true
    setEnviando(true)

    const datosAviso = {
      p_codigo: codigo,
      p_lat: ubicacion?.lat ?? null,
      p_lng: ubicacion?.lng ?? null,
      p_origen: origenUbicacion || 'manual',
      p_situacion: situacion,
      p_mensaje: mensaje.trim() || null,
      p_contacto: contacto.trim() || null,
    }
    let respuesta
    try {
      respuesta = await supabase.rpc('registrar_avistamiento', datosAviso)
    } catch (e) {
      respuesta = { data: null, error: e }
    } finally {
      envioEnCurso.current = false
    }
    if (respuesta.error && esErrorDeRed(respuesta.error)) {
      guardarEnEspera(codigo, datosAviso)
      setEnEspera(datosAviso)
      setEnviando(false)
      return
    }
    const { data, error } = respuesta

    setEnviando(false)
    if (error || data?.ok === false) {
      setErrorEnvio(data?.motivo === 'falta_lugar'
        ? 'Marcá en el mapa dónde la viste, o contanos el lugar en el texto.'
        : data?.motivo === 'demasiados_avisos'
          // Tope de 20 avisos por hora (protege al dueño de avisos en bucle).
          ? `${ficha.nombre} recibió muchos avisos en la última hora y no podemos registrar más por ahora. Si está con vos, usá el botón para contactar a su familia.`
          : mensajeDeError(error, 'enviar el aviso'))
      return
    }
    setAvistamientoId(data?.avistamiento_id || null)
    setAvisoEnviado(true)
  }

  // Reintenta el aviso guardado: al volver la señal y al tocar "Reintentar ahora".
  const reintentarEnEspera = useCallback(async () => {
    const datos = leerEnEspera(codigo)
    if (!datos || envioEnCurso.current) return
    envioEnCurso.current = true
    let respuesta
    try {
      respuesta = await supabase.rpc('registrar_avistamiento', datos)
    } catch (e) {
      respuesta = { data: null, error: e }
    }
    envioEnCurso.current = false
    if (respuesta.error && esErrorDeRed(respuesta.error)) return // sigue sin señal
    borrarEnEspera(codigo)
    setEnEspera(null)
    if (!respuesta.error && respuesta.data?.ok !== false) {
      setAvistamientoId(respuesta.data?.avistamiento_id || null)
      setAvisoEnviado(true)
    }
  }, [codigo])

  useEffect(() => {
    if (demo || !enEspera) return
    window.addEventListener('online', reintentarEnEspera)
    const reloj = setInterval(reintentarEnEspera, 20000)
    // Al reabrir la página con un aviso guardado, se intenta enviar enseguida.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reintentarEnEspera()
    return () => { window.removeEventListener('online', reintentarEnEspera); clearInterval(reloj) }
  }, [demo, enEspera, reintentarEnEspera])

  async function crearCuentaYReclamar(e) {
    e.preventDefault()
    setCreandoCuenta(true)
    setErrorCuenta(null)

    const { data, error: errorRegistro } = await supabase.auth.signUp({
      email: emailCuenta,
      password: contrasenaCuenta,
      options: { data: { nombre: nombreCuenta, privacidad_aceptada_en: new Date().toISOString() } },
    })

    if (errorRegistro) {
      const yaTieneCuenta = errorRegistro.message.includes('already registered')
      // Si el email ya tiene cuenta, el aviso se guarda igual para reclamarlo
      // cuando la persona inicie sesión (mismo mecanismo que con la
      // confirmación de email pendiente): Panel.jsx lo reclama al ingresar.
      if (yaTieneCuenta && avistamientoId) localStorage.setItem('avisoPendienteId', avistamientoId)
      setCreandoCuenta(false)
      setErrorCuenta(
        yaTieneCuenta
          ? 'Ese email ya tiene una cuenta. Iniciá sesión desde el panel para vincular tu ayuda.'
          : mensajeDeError(errorRegistro, 'crear tu cuenta')
      )
      return
    }

    if (!data.session) {
      // Falta confirmar el email: todavía no hay sesión para reclamar el aviso.
      // Se guarda el id para reclamarlo cuando la persona vuelva ya logueada.
      if (avistamientoId) localStorage.setItem('avisoPendienteId', avistamientoId)
      // Con la confirmación de email activada, Supabase no devuelve error si el
      // email ya tiene cuenta (para no revelar qué emails existen): responde
      // como si se hubiera creado, pero con la lista de identidades vacía. En
      // ese caso no llega ningún email de confirmación, así que el mensaje es otro.
      setEmailYaRegistrado(data.user?.identities?.length === 0)
      setCreandoCuenta(false)
      setCuentaCreada(true)
      return
    }

    await supabase.from('perfiles').insert({ id: data.user.id, nombre: nombreCuenta, privacidad_aceptada_en: new Date().toISOString() })

    if (avistamientoId) {
      const { data: reclamo, error: errorReclamo } = await supabase.rpc('reclamar_avistamiento', { p_avistamiento_id: avistamientoId })
      // Si falló por la conexión, queda pendiente: Panel.jsx lo reintenta.
      if (errorReclamo || !reclamo?.ok) localStorage.setItem('avisoPendienteId', avistamientoId)
    }

    setCreandoCuenta(false)
    setCuentaCreada(true)
  }

  if (cargando) return <Cargando texto="Buscando la mascota…" />

  if (error) return (
    <ErrorDeConexion
      mensaje={mensajeDeError(error, 'abrir la ficha de esta mascota')}
      onReintentar={cargarFicha}
      codigo={codigo}
    />
  )

  if (!ficha?.encontrada) return (
    <main className="pagina">
      <Encabezado />
      <h1>Placa no reconocida</h1>
      <p>No encontramos ninguna mascota con este código. Puede que la placa se haya dado de baja
        o que el código esté mal escrito.</p>
      <p className="ayuda">Código leído: {codigo}</p>
      <IngresarCodigo />
    </main>
  )

  const perdida = ficha.estado === 'perdida' || ficha.estado === 'posible_perdida'
  const g = genero(ficha.sexo)

  return (
    <main className="pagina pagina-ficha">
      {perdida && (
        <div className={`alerta banda-perdida ${ficha.estado === 'perdida' ? 'confirmada' : 'posible'}`}>
          <span className="punto" aria-hidden="true" />
          <div>
            <strong>
              {ficha.estado === 'perdida'
                ? `${g.Perdido} · Su familia ${g.lo} busca`
                : `¿Se perdió? Su familia todavía no ${g.lo} confirmó`}
            </strong>
            <p>
              {ficha.estado !== 'perdida'
                ? `${ficha.origen === 'aviso' ? `Alguien avisó que ${g.lo} vio.` : 'Se detectó un escaneo lejos de su casa.'} Si ${g.lo} ves, avisá desde acá.`
                : ficha.perdida_automatica
                  // PER03 b: pasó sola a perdida porque nadie respondió la alerta.
                  ? `${ficha.origen === 'aviso' ? `Alguien avisó que ${g.lo} vio` : 'La detectamos lejos de su casa'} y su familia todavía no respondió.`
                  : 'Su familia confirmó que no está en casa.'}
            </p>
          </div>
        </div>
      )}

      <div className="ficha-contenido">
      <Encabezado volver={demo ? '/' : undefined} />
      {demo && (
        <p className="aviso-ejemplo" role="note">
          <strong>Ficha de ejemplo.</strong> Es lo que ve quien escanea la placa de una mascota
          perdida. Podés tocar todo: no se envía nada a nadie.
        </p>
      )}
      {perdida && ficha.mensaje_perdida && (
        <blockquote className="mensaje-familia alerta-mensaje">
          <span>Mensaje de su familia</span>
          {ficha.mensaje_perdida}
        </blockquote>
      )}

      {/* Lo esencial va junto y arriba, sin tener que bajar: foto, nombre, datos y botones. */}
      <section className="ficha-hero">
        <div className={`ficha-hero-foto${ficha.foto_url ? '' : ' sin-foto'}`}>
          {ficha.foto_url
            ? <img className="foto" src={ficha.foto_url} alt={ficha.nombre} />
            : <SinFoto grande />}
        </div>
        <div className="ficha-hero-datos">
          <p className="ficha-hola">¡Hola! Soy</p>
          <h1>{ficha.nombre}</h1>
          <ul className="ficha-chips">
            {[
              [ficha.especie, ''],
              [ficha.sexo === 'macho' ? 'Macho' : ficha.sexo === 'hembra' ? 'Hembra' : null, ficha.sexo === 'macho' ? ' chip-macho' : ' chip-hembra'],
              [ficha.tamano === 'pequeno' ? 'pequeño' : ficha.tamano, ''],
            ]
              .filter(([t]) => t)
              .map(([t, extra]) => <li key={t} className={`ficha-chip${extra}`}>{t.charAt(0).toUpperCase() + t.slice(1)}</li>)}
          </ul>
          {(ficha.raza || ficha.color) && (
            <p className="ficha-color">{[ficha.raza, ficha.color].filter(Boolean).join(' · ')}</p>
          )}
        </div>
      </section>

      {ficha.caracter && infoCaracter(g, ficha.sexo === 'macho')[ficha.caracter] && (
        <details className="caracter caracter-compacto">
          <summary>{infoCaracter(g, ficha.sexo === 'macho')[ficha.caracter].etiqueta}</summary>
          <p>{infoCaracter(g, ficha.sexo === 'macho')[ficha.caracter].recomendacion}</p>
        </details>
      )}
      {ficha.senas && <DatoPlegable titulo="Señas" texto={ficha.senas} />}
      {ficha.salud && <DatoPlegable titulo="Salud" texto={ficha.salud} />}

      {(() => {
        const botonAviso = !mostrarFormulario && !avisoEnviado && !enEspera && (
          <button className="boton boton-contacto boton-vi" type="button" onClick={abrirFormulario}>
            <MapPin size={20} aria-hidden="true" />
            La vi acá
          </button>
        )
        const contactoReal = !demo && perdida && (ficha.contacto_tel || ficha.contacto_whatsapp)
        if (!botonAviso && !(demo && perdida) && !contactoReal) return null
        return (
          <div className="contacto-dueno acciones-ficha">
            {demo && perdida && (
              <>
                <button className="boton boton-contacto" type="button" onClick={() => setNotaContactoDemo(true)}>
                  <IconoWhatsApp />
                  WhatsApp
                </button>
                <button className="boton secundario boton-contacto" type="button" onClick={() => setNotaContactoDemo(true)}>
                  <Phone size={20} />
                  Llamar
                </button>
              </>
            )}
            {contactoReal && ficha.contacto_whatsapp && (
              <a className="boton boton-contacto" href={ficha.contacto_whatsapp} target="_blank" rel="noopener noreferrer">
                <IconoWhatsApp />
                WhatsApp
              </a>
            )}
            {contactoReal && ficha.contacto_tel && (
              <a className="boton secundario boton-contacto" href={ficha.contacto_tel}>
                <Phone size={20} />
                Llamar
              </a>
            )}
            {botonAviso}
          </div>
        )
      })()}
      {demo && perdida && notaContactoDemo && (
        <p className="ayuda" role="status">
          En una ficha real, esto abre WhatsApp o una llamada con su familia, sin mostrar el número en pantalla.
        </p>
      )}

      {perdida && !mostrarFormulario && ficha.ultima_lat != null && ficha.ultima_lng != null && (
        <>
          <p className="subtitulo-mapa">Última ubicación donde se encontraba {ficha.nombre}</p>
          <Suspense fallback={<MapaCargando />}>
            <ZonaUltimaUbicacion lat={ficha.ultima_lat} lng={ficha.ultima_lng} />
          </Suspense>
        </>
      )}

      {enEspera && !avisoEnviado ? (
        <div className="confirmacion" role="status">
          <strong>Sin señal: tu aviso está guardado.</strong>
          <p>
            Se envía solo cuando vuelva la conexión. Dejá esta página abierta o volvé a
            abrirla más tarde; no hace falta que lo escribas de nuevo.
          </p>
          <button className="boton secundario" type="button" onClick={reintentarEnEspera}>
            Reintentar ahora
          </button>
        </div>
      ) : avisoEnviado ? (
        <>
          <div className="confirmacion">
            ¡Gracias! Avisamos al dueño de {ficha.nombre}.
          </div>

          {demo ? (
            <p className="ayuda">
              Esto es un ejemplo: no se envió nada. En una ficha real, el aviso le llega a su familia
              al instante, con el lugar que marcaste.
            </p>
          ) : cuentaCreada ? (
            <p className="ayuda">
              {emailYaRegistrado
                ? 'Tu ayuda quedó registrada. Si ya tenías una cuenta con ese email, iniciá sesión y tu aviso se va a vincular solo.'
                : 'Tu ayuda quedó registrada. Revisá tu email si hace falta confirmar la cuenta.'}
            </p>
          ) : mostrarCuenta ? (
            <form className="formulario-aviso" onSubmit={crearCuentaYReclamar}>
              <p className="ayuda">Creá una cuenta para que tu ayuda quede registrada.</p>
              <input
                className="entrada"
                type="text"
                placeholder="Tu nombre"
                aria-label="Tu nombre"
                value={nombreCuenta}
                onChange={(e) => setNombreCuenta(e.target.value)}
                autoComplete="name"
                required
              />
              <input
                className="entrada"
                type="email"
                placeholder="Email"
                aria-label="Email"
                value={emailCuenta}
                onChange={(e) => setEmailCuenta(e.target.value)}
                autoComplete="email"
                required
              />
              <CampoContrasena
                value={contrasenaCuenta}
                onChange={(e) => setContrasenaCuenta(e.target.value)}
                autoComplete="new-password"
                minLength={6}
                required
              />
              <AceptoPrivacidad aceptado={aceptaPrivacidad} onCambio={setAceptaPrivacidad} />
              {errorCuenta && <p className="ayuda error" role="alert">{errorCuenta}</p>}
              <button className="boton" type="submit" disabled={creandoCuenta}>
                {creandoCuenta ? 'Creando cuenta…' : 'Crear cuenta'}
              </button>
              <button
                className="boton secundario"
                type="button"
                onClick={() => setMostrarCuenta(false)}
                disabled={creandoCuenta}
              >
                No, gracias
              </button>
            </form>
          ) : (
            <button className="boton secundario" onClick={() => setMostrarCuenta(true)}>
              Crear cuenta para que quede registrada mi ayuda
            </button>
          )}
        </>
      ) : !mostrarFormulario ? null : (
        <form className="formulario-aviso" onSubmit={enviarAviso}>
          {buscandoUbicacion ? (
            <p className="ayuda">Obteniendo tu ubicación…</p>
          ) : (
            <>
              <p className="ayuda">
                {ubicacion
                  ? 'Ubicación obtenida. Tocá el mapa si querés corregir el punto exacto.'
                  : 'No pudimos obtener tu ubicación. Tocá el mapa para marcar dónde la viste, o contanos el lugar más abajo.'}
              </p>
              <Suspense fallback={<MapaCargando />}>
                <SelectorLugar centro={centroMapa} ubicacion={ubicacion} onSeleccionar={elegirEnMapa} />
              </Suspense>
            </>
          )}

          <div className="opciones-situacion">
            <label>
              <input
                type="radio"
                name="situacion"
                value="la_vi_pasar"
                checked={situacion === 'la_vi_pasar'}
                onChange={() => setSituacion('la_vi_pasar')}
              />
              La vi pasar
            </label>
            <label>
              <input
                type="radio"
                name="situacion"
                value="conmigo"
                checked={situacion === 'conmigo'}
                onChange={() => setSituacion('conmigo')}
              />
              Está conmigo
            </label>
          </div>

          <textarea
            className="entrada"
            placeholder={ubicacion
              ? 'Contanos más (opcional)'
              : '¿Dónde la viste? Calle, esquina, algo que haya cerca…'}
            aria-label={ubicacion ? 'Contanos más' : 'Dónde la viste'}
            value={mensaje}
            onChange={(e) => setMensaje(e.target.value)}
            rows={3}
          />

          <input
            className="entrada"
            type="text"
            placeholder="Tu teléfono o Instagram, para que te contacten (opcional)"
            aria-label="Tu teléfono o Instagram"
            value={contacto}
            onChange={(e) => setContacto(e.target.value)}
          />
          <p className="ayuda">
            Tu aviso y tu contacto los ve solo su familia.{' '}
            <a href="/privacidad" target="_blank" rel="noopener">Cómo usamos estos datos</a>
          </p>

          {errorEnvio && <p className="ayuda error" role="alert">{errorEnvio}</p>}

          <button className="boton" type="submit" disabled={enviando || buscandoUbicacion}>
            {enviando ? 'Enviando…' : 'Enviar aviso'}
          </button>
        </form>
      )}
      <Link className="enlace-discreto" to="/">¿Qué es Huella Blanca? Ir al inicio</Link>
      </div>
    </main>
  )
}
