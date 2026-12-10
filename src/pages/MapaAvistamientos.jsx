import { useEffect, useRef, useState } from 'react'
import { textoDistancia } from '../lib/distancia'
import { useNavigate, useParams } from 'react-router-dom'
import { iconoEvento, iconoCasa } from '../lib/leaflet-iconos'
import { MapContainer, TileLayer, Marker, Circle, Popup, useMap } from 'react-leaflet'
import GestoMapa from '../components/GestoMapa'
import { supabase } from '../lib/supabase'
import { borrarFoto, fotoAJpegBase64, subirFoto, verificarFoto } from '../lib/fotos'
import Encabezado from '../components/Encabezado'
import CompartirBusqueda from '../components/CompartirBusqueda'
import { MapPin, Megaphone } from 'lucide-react'
import Cargando from '../components/Cargando'
import EstadoVacio from '../components/EstadoVacio'
import SelectorFoto from '../components/SelectorFoto'
import { mensajeDeError } from '../lib/errores'

const ETIQUETA_SITUACION = {
  conmigo: 'Está con esta persona',
  la_vi_pasar: 'La vieron pasar',
}

function formatearFecha(fechaIso) {
  return new Date(fechaIso).toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// PER08 / REC02: al cerrar el caso, el dueño elige a quién agradecer entre
// quienes avisaron con cuenta (antes se asignaba solo al último que avisó).
// "Está conmigo" va preseleccionado; siempre se puede elegir "Nadie de la
// lista". El mensaje y la foto son para esa persona (los ve en su historial),
// así que solo se piden si se eligió a alguien.
const NADIE = 'nadie'

function FormularioReencuentro({ mascota, casoId, onCancelar, onConfirmar, enviando }) {
  const [colaboradores, setColaboradores] = useState(null) // null = cargando
  const [errorColaboradores, setErrorColaboradores] = useState(false)
  const [elegido, setElegido] = useState(NADIE)
  const [mensaje, setMensaje] = useState('')
  // Foto preparada ({ base64, pase }) y estado de su verificación (IA02): la
  // misma regla que la foto de perfil de la mascota.
  const [foto, setFoto] = useState(null)
  const [analizando, setAnalizando] = useState(false)
  const [avisoFoto, setAvisoFoto] = useState(null)
  const eleccionActual = useRef(0)

  useEffect(() => {
    let vigente = true
    supabase.rpc('colaboradores_del_caso', { p_caso_id: casoId }).then(({ data, error }) => {
      if (!vigente) return
      const lista = !error && Array.isArray(data) ? data : []
      setErrorColaboradores(Boolean(error))
      setColaboradores(lista)
      const conmigo = lista.find((c) => c.hubo_conmigo)
      if (conmigo) setElegido(conmigo.perfil_id)
    })
    return () => { vigente = false }
  }, [casoId])

  const rescatista = colaboradores?.find((c) => c.perfil_id === elegido) || null

  async function elegirFoto(e) {
    const archivo = e.target.files?.[0] || null
    if (!archivo) return
    const numero = ++eleccionActual.current
    setAvisoFoto(null)
    setFoto(null)
    setAnalizando(true)
    try {
      const base64 = await fotoAJpegBase64(archivo)
      if (numero !== eleccionActual.current) return
      setFoto({ base64, pase: null })
      const data = await verificarFoto(base64)
      if (numero !== eleccionActual.current) return
      if (!data) {
        setAvisoFoto({ tipo: 'sin_verificar' })
        return
      }
      if (data.categoria === 'sin_animal' || data.categoria === 'inapropiada') {
        setFoto(null)
        e.target.value = ''
        setAvisoFoto({ tipo: 'rechazada', categoria: data.categoria, motivo: data.motivo })
        return
      }
      setFoto({ base64, pase: data.pase || null })
      if (data.categoria === 'incorrecta') setAvisoFoto({ tipo: 'advertencia', motivo: data.motivo })
    } catch {
      if (numero === eleccionActual.current) setAvisoFoto({ tipo: 'sin_verificar' })
    } finally {
      if (numero === eleccionActual.current) setAnalizando(false)
    }
  }

  return (
    <div className="superposicion">
      <div className="tarjeta-confirmacion">
        <h2>{mascota.nombre} volvió a casa</h2>

        {colaboradores === null ? (
          <p className="ayuda">Buscando quién avisó…</p>
        ) : colaboradores.length > 0 ? (
          <fieldset className="opciones-rescatista">
            <legend>¿Quién te ayudó?</legend>
            {colaboradores.map((c) => (
              <label key={c.perfil_id}>
                <input
                  type="radio"
                  name="rescatista"
                  value={c.perfil_id}
                  checked={elegido === c.perfil_id}
                  onChange={() => setElegido(c.perfil_id)}
                />
                <span>
                  <strong>{c.nombre}</strong>
                  <small>
                    {c.hubo_conmigo
                      ? `Avisó que tenía a ${mascota.nombre}`
                      : c.avisos === 1 ? 'Dio 1 aviso' : `Dio ${c.avisos} avisos`}
                    {' · '}{formatearFecha(c.ultimo_aviso_en)}
                  </small>
                </span>
              </label>
            ))}
            <label>
              <input type="radio" name="rescatista" value={NADIE} checked={elegido === NADIE} onChange={() => setElegido(NADIE)} />
              <span><strong>Nadie de la lista</strong></span>
            </label>
          </fieldset>
        ) : (
          <p className="ayuda">
            {errorColaboradores
              ? 'No pudimos cargar quién avisó. Podés cerrar el caso igual.'
              : 'Nadie avisó con una cuenta, así que no hay a quién dejarle un agradecimiento en la app. Si alguien dejó su contacto en un aviso, podés escribirle.'}
          </p>
        )}

        {rescatista && (
          <>
            <p className="ayuda">
              Si querés, dejale a {rescatista.nombre} un mensaje o una foto del reencuentro (opcional): lo va a
              ver en su historial de colaboración.
            </p>
        <textarea
          className="entrada"
          placeholder="Un mensaje para quien ayudó (opcional)"
          aria-label="Mensaje de agradecimiento"
          value={mensaje}
          onChange={(e) => setMensaje(e.target.value)}
          rows={3}
        />

        <SelectorFoto
          etiqueta="Foto del reencuentro (opcional)"
          vistaPrevia={foto ? `data:image/jpeg;base64,${foto.base64}` : null}
          onChange={elegirFoto}
          alt="Foto del reencuentro"
        />

        {analizando && <p className="ayuda">Analizando la foto…</p>}
        {avisoFoto?.tipo === 'rechazada' && (
          <p className="ayuda error" role="alert">
            {avisoFoto.categoria === 'sin_animal'
              ? 'Esta foto no parece ser de un animal. Elegí una foto del reencuentro con tu mascota, o seguí sin foto.'
              : `Esa foto no se puede usar (${avisoFoto.motivo || 'contenido no permitido'}). Elegí otra o seguí sin foto.`}
          </p>
        )}
        {avisoFoto?.tipo === 'advertencia' && (
          <p className="ayuda error" role="alert">
            {avisoFoto.motivo || 'La foto no se ve del todo clara.'} Podés seguir igual, o elegir otra.
          </p>
        )}
        {avisoFoto?.tipo === 'sin_verificar' && (
          <p className="ayuda">No pudimos verificar la foto en este momento. Podés seguir igual.</p>
        )}
          </>
        )}

        <div className="acciones-tarjeta">
          <button className="boton terciario" type="button" onClick={onCancelar} disabled={enviando}>
            Cancelar
          </button>
          <button
            className="boton"
            type="button"
            onClick={() => onConfirmar(rescatista
              ? { rescatistaId: rescatista.perfil_id, mensaje: mensaje.trim() || null, foto }
              : { rescatistaId: null, mensaje: null, foto: null })}
            disabled={enviando || analizando || colaboradores === null}
          >
            {enviando ? 'Guardando…' : analizando ? 'Verificando la foto…' : 'Cerrar el caso'}
          </button>
        </div>
      </div>
    </div>
  )
}

// Ajusta el mapa para que se vean a la vez el domicilio y todos los avisos con
// ubicación, en vez de quedar fijo sobre el domicilio con avisos fuera de la
// vista. Solo vuelve a ajustar cuando cambian los puntos, no en cada dibujo.
// Texto de la lista: escaneos y avisos de una búsqueda, numerados en orden.
function ListaEventos({ eventos }) {
  const textoCasa = (m) => `a ${textoDistancia(m ?? 0)} de casa`
  return (
    <ul className="lista-avistamientos">
      {eventos.map((ev) => (
        <li key={ev.id}>
          <div className="fila-principal-avistamiento">
            <span className="situacion-avistamiento">
              <span className={`numero-evento${ev.tipo === 'aviso' ? ' aviso' : ''}`}>{ev.numero}</span>
              {ev.tipo === 'aviso'
                ? `Aviso: ${ETIQUETA_SITUACION[ev.dato.situacion] || ev.dato.situacion}`
                : 'Escanearon la placa'}
            </span>
            <span className="hora-avistamiento">{formatearFecha(ev.cuando)}</span>
          </div>
          {ev.tipo === 'escaneo' && (
            <div className="detalle-avistamiento">
              <span>{ev.dato.lat != null ? textoCasa(ev.dato.distancia_m) : 'Sin ubicación'}</span>
            </div>
          )}
          {ev.tipo === 'aviso' && (ev.dato.mensaje || ev.dato.contacto) && (
            <div className="detalle-avistamiento">
              {ev.dato.mensaje && <span>{ev.dato.mensaje}</span>}
              {ev.dato.contacto && <span>Contacto: {ev.dato.contacto}</span>}
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}

// Escaneos de la placa sin ubicación: se juntan en una línea que se despliega.
function EscaneosSinUbicacion({ escaneos }) {
  const ultimo = escaneos.reduce((a, e) => (new Date(e.ocurrido_en) > new Date(a.ocurrido_en) ? e : a))
  return (
    <details className="escaneos-sin-ubicacion">
      <summary>
        <span>
          <strong>{escaneos.length} {escaneos.length === 1 ? 'escaneo' : 'escaneos'} sin ubicación</strong>
          <small>El último: {formatearFecha(ultimo.ocurrido_en)}. No sabemos dónde fue, porque la persona no dio permiso de ubicación.</small>
        </span>
      </summary>
      <ul className="lista-avistamientos">
        {[...escaneos].sort((x, y) => new Date(y.ocurrido_en) - new Date(x.ocurrido_en)).map((e) => (
          <li key={e.id}><div className="fila-principal-avistamiento"><span className="situacion-avistamiento">Escanearon la placa</span><span className="hora-avistamiento">{formatearFecha(e.ocurrido_en)}</span></div></li>
        ))}
      </ul>
    </details>
  )
}

// Cómo terminó una búsqueda, en palabras del dueño.
function resultadoDeBusqueda(c) {
  if (c.estado === 'descartada') return 'Falsa alarma'
  if (c.motivo_cierre === 'baja') return 'Dada de baja'
  if (c.motivo_cierre === 'falsa_alarma') return 'Falsa alarma'
  return 'Volvió a casa'
}

function AjustarVista({ puntos }) {
  const map = useMap()
  const clave = JSON.stringify(puntos)
  useEffect(() => {
    if (puntos.length < 2) return
    map.fitBounds(puntos, { padding: [40, 40], maxZoom: 16 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, clave])
  return null
}

export default function MapaAvistamientos() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [cargando, setCargando] = useState(true)
  const [mascota, setMascota] = useState(null)
  const [avistamientos, setAvistamientos] = useState([])
  const [escaneos, setEscaneos] = useState([])
  const [casosAnteriores, setCasosAnteriores] = useState([])
  const [casoVisto, setCasoVisto] = useState(null) // la búsqueda actual o, si no hay, la última
  const [descartando, setDescartando] = useState(false)
  const [caso, setCaso] = useState(null)
  const [cerrando, setCerrando] = useState(false)
  const [errorCierre, setErrorCierre] = useState(null)
  const [error, setError] = useState(null)
  const [mostrarFormularioVolvio, setMostrarFormularioVolvio] = useState(false)
  const [compartiendo, setCompartiendo] = useState(false)

  async function descartarSospecha() {
    setDescartando(true)
    setErrorCierre(null)
    const { error: errorDescarte } = await supabase
      .from('casos_perdida')
      .update({ estado: 'descartada', cerrado_en: new Date().toISOString() })
      .eq('id', caso.id)
    setDescartando(false)
    if (errorDescarte) setErrorCierre(mensajeDeError(errorDescarte, 'descartar la alarma'))
    else await cargar()
  }

  async function cargar() {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) {
      navigate('/login')
      return
    }

    const { data: datosMascota, error: errorMascota } = await supabase
      .from('mascotas')
      .select('*, placas(codigo, estado)')
      .eq('id', id)
      .single()

    if (errorMascota || !datosMascota) {
      setError('No pudimos encontrar esa mascota.')
      setCargando(false)
      return
    }

    const { data: datosAvistamientos } = await supabase
      .from('avistamientos')
      .select('*')
      .eq('mascota_id', id)
      .order('creado_en', { ascending: false })

    // Los escaneos también son pistas: dónde y cuándo alguien leyó la placa (hallazgo 9).
    const { data: datosEscaneos } = await supabase
      .from('escaneos')
      .select('id, lat, lng, distancia_m, ocurrido_en')
      .eq('mascota_id', id)
      .order('ocurrido_en', { ascending: false })
      .limit(200)

    const { data: ultimoCaso } = await supabase
      .from('casos_perdida')
      .select('id, estado, motivo_cierre, iniciado_en, cerrado_en')
      .eq('mascota_id', id)
      .order('iniciado_en', { ascending: false })
      .limit(1)
      .maybeSingle()

    const { data: todosLosCasos } = await supabase
      .from('casos_perdida')
      .select('id, estado, motivo_cierre, iniciado_en, cerrado_en')
      .eq('mascota_id', id)
      .order('iniciado_en', { ascending: false })

    const { data: casoAbierto } = await supabase
      .from('casos_perdida')
      .select('id, estado, origen, ultima_lat, ultima_lng, iniciado_en')
      .eq('mascota_id', id)
      .in('estado', ['perdida', 'posible_perdida'])
      .maybeSingle()

    setMascota(datosMascota)
    setAvistamientos(datosAvistamientos || [])
    setEscaneos(datosEscaneos || [])
    setCasoVisto(ultimoCaso || null)
    setCasosAnteriores((todosLosCasos || []).filter((c) => c.id !== ultimoCaso?.id))
    setCaso(casoAbierto || null)
    setCargando(false)
  }

  // Carga inicial desde Supabase: el estado se actualiza cuando responde la base,
  // no de forma sincrónica. `cargar` también la llaman las acciones de la pantalla.
  useEffect(() => {
    cargar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, navigate])

  async function volvioACasa({ rescatistaId, mensaje, foto }) {
    setCerrando(true)
    setErrorCierre(null)

    let fotoUrl = null
    let fotoNueva = null
    if (foto) {
      try {
        fotoNueva = await subirFoto({ ...foto, tipo: 'reencuentro' })
      } catch (errorSubida) {
        setCerrando(false)
        setErrorCierre(errorSubida.codigo === 'foto_rechazada'
          ? 'Esa foto no se puede usar: elegí otra o cerrá el caso sin foto.'
          : mensajeDeError(errorSubida, 'subir la foto'))
        return
      }
      fotoUrl = fotoNueva.url
    }

    // La base verifica que el rescatista haya avisado en este caso.
    const { data: cierre, error: errorRpc } = await supabase.rpc('cerrar_caso', {
      p_caso_id: caso.id,
      p_rescatista_id: rescatistaId,
      p_mensaje: mensaje,
      p_foto_url: fotoUrl,
    })
    const errorCierreCaso = errorRpc || (cierre?.ok ? null : { message: cierre?.motivo || 'error' })

    // El caso no se cerró: la foto del reencuentro no tiene a qué pertenecer.
    if (errorCierreCaso && fotoNueva) await borrarFoto(fotoNueva.ruta)

    setCerrando(false)
    setMostrarFormularioVolvio(false)
    if (errorCierreCaso) setErrorCierre(mensajeDeError(errorCierreCaso, 'cerrar el caso'))
    else cargar()
  }

  if (cargando) return <Cargando texto="Cargando los avisos…" />

  if (error) return (
    <main className="pagina">
      <h1>Ocurrió un problema</h1>
      <p className="ayuda">{error}</p>
    </main>
  )

  // Solo lo de la búsqueda que se está mirando (la actual, o la última si ya cerró):
  // los avisos de un caso viejo no se mezclan con los de hoy (D6, hallazgo 36).
  const avisos = casoVisto ? avistamientos.filter((a) => a.caso_id === casoVisto.id) : []
  const conUbicacion = avisos.filter((a) => a.lat != null && a.lng != null)
  const sinUbicacion = avisos.length - conUbicacion.length
  // Escaneos y avisos de una búsqueda en una sola línea de tiempo, del primero al último,
  // numerada. Es lo más útil durante una búsqueda: el recorrido.
  const construirEventos = (c) => {
    const d = new Date(c.iniciado_en).getTime()
    const h = c.cerrado_en ? new Date(c.cerrado_en).getTime() : Infinity
    return [
      ...avistamientos.filter((a) => a.caso_id === c.id).map((a) => ({ tipo: 'aviso', id: `a${a.id}`, cuando: a.creado_en, dato: a })),
      ...escaneos
        .filter((e) => e.lat != null && e.lng != null)
        .filter((e) => { const t = new Date(e.ocurrido_en).getTime(); return t >= d && t <= h })
        .map((e) => ({ tipo: 'escaneo', id: `e${e.id}`, cuando: e.ocurrido_en, dato: e })),
    ]
      .sort((x, y) => new Date(x.cuando) - new Date(y.cuando))
      .map((ev, i) => ({ ...ev, numero: i + 1 }))
  }
  const eventos = casoVisto ? construirEventos(casoVisto) : []
  // Un escaneo sin ubicación solo dice que alguien leyó la placa a esa hora (la persona no dio permiso de
  // ubicación): no aporta al recorrido, así que va en una sola línea, sin número.
  const escaneosSinUbicacion = (c) => {
    const d = new Date(c.iniciado_en).getTime()
    const h = c.cerrado_en ? new Date(c.cerrado_en).getTime() : Infinity
    return escaneos.filter((e) => e.lat == null && new Date(e.ocurrido_en).getTime() >= d && new Date(e.ocurrido_en).getTime() <= h)
  }
  const sinUbicacionActual = casoVisto ? escaneosSinUbicacion(casoVisto) : []
  const conPunto = eventos.filter((ev) => ev.dato.lat != null && ev.dato.lng != null)
  const ultimoConUbicacion = conPunto[conPunto.length - 1]?.id
  const textoCasa = (m) => `a ${textoDistancia(m ?? 0)} de casa`

  return (
    <main className="pagina">
      <Encabezado volver="/panel" />
      <h1>Avistamientos de {mascota.nombre}</h1>

      {caso && (
        <div className={`alerta ${caso.estado === 'perdida' ? 'confirmada' : 'posible'}`}>
          <span className="punto" aria-hidden="true" />
          <div>
            <strong>
              {caso.estado === 'perdida' ? 'Perdida — buscando' : 'Podría estar perdida'}
            </strong>
            <p>Cuando {mascota.nombre} vuelva a casa, cerrá el caso acá.</p>
          </div>
        </div>
      )}

      {caso?.estado === 'posible_perdida' && (
        <button className="boton terciario" type="button" onClick={descartarSospecha} disabled={descartando}>
          {descartando ? 'Descartando…' : `Falsa alarma: ${mascota.nombre} está conmigo`}
        </button>
      )}

      {caso?.estado === 'perdida' && (
        <button className="boton" type="button" onClick={() => setCompartiendo(true)}>
          <Megaphone size={18} aria-hidden="true" />
          Compartir la búsqueda
        </button>
      )}
      {caso && (
        <button
          className={caso.estado === 'perdida' ? 'boton secundario' : 'boton'}
          type="button"
          onClick={() => setMostrarFormularioVolvio(true)}
          disabled={cerrando}
        >
          {cerrando ? 'Cerrando…' : `${mascota.nombre} volvió a casa`}
        </button>
      )}
      {caso?.estado === 'perdida' && (
        <button
          className="boton terciario"
          type="button"
          onClick={() => { if (window.confirm(`¿Fue una falsa alarma? ${mascota.nombre} está en casa y se cierra la búsqueda.`)) descartarSospecha() }}
          disabled={descartando}
        >
          {descartando ? 'Cerrando…' : 'Fue una falsa alarma'}
        </button>
      )}

      {compartiendo && (
        <CompartirBusqueda mascota={mascota} caso={caso} onCerrar={() => setCompartiendo(false)} />
      )}

      {errorCierre && <p className="ayuda error" role="alert">{errorCierre}</p>}

      {mostrarFormularioVolvio && (
        <FormularioReencuentro
          mascota={mascota}
          casoId={caso.id}
          onCancelar={() => setMostrarFormularioVolvio(false)}
          onConfirmar={volvioACasa}
          enviando={cerrando}
        />
      )}

      {casoVisto && (
        <p className="ayuda">
          {caso
            ? 'Mostramos lo de esta búsqueda.'
            : `Mostramos lo de la última búsqueda (${casoVisto.estado === 'descartada' ? 'falsa alarma' : casoVisto.motivo_cierre === 'baja' ? 'dada de baja' : 'terminó en reencuentro'}).`}
        </p>
      )}

      {avisos.length === 0 && (
        <EstadoVacio icono={MapPin} titulo={`Todavía nadie avisó que vio a ${mascota.nombre}`}>
          {caso
            ? 'Cuando alguien escanee su placa y avise, el aviso aparece acá con el lugar y la hora, y te llega una notificación. Compartir la búsqueda hace que más gente la vea.'
            : 'Si alguna vez se pierde y alguien la ve, el aviso aparece acá con el lugar y la hora.'}
        </EstadoVacio>
      )}

      {sinUbicacion > 0 && (
        <p className="ayuda">
          {sinUbicacion === 1
            ? 'Hay 1 aviso sin ubicación exacta (ver lista abajo).'
            : `Hay ${sinUbicacion} avisos sin ubicación exacta (ver lista abajo).`}
        </p>
      )}

      <p className="ayuda">
        El círculo marca el radio de aviso configurado ({mascota.radio_metros} m):
        fuera de esa zona, un escaneo dispara la detección automática de pérdida.
      </p>

      <MapContainer
        center={[mascota.domicilio_lat, mascota.domicilio_lng]}
        zoom={14}
        className="mapa-domicilio"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <GestoMapa />

        <AjustarVista
          puntos={[
            [mascota.domicilio_lat, mascota.domicilio_lng],
            ...conPunto.map((ev) => [ev.dato.lat, ev.dato.lng]),
          ]}
        />

        <Marker position={[mascota.domicilio_lat, mascota.domicilio_lng]} icon={iconoCasa} title="Domicilio" alt="Domicilio">
          <Popup>Domicilio de {mascota.nombre}</Popup>
        </Marker>
        <Circle
          center={[mascota.domicilio_lat, mascota.domicilio_lng]}
          radius={mascota.radio_metros}
          pathOptions={{ color: '#2e5c8a', weight: 1, fillOpacity: 0.08 }}
        >
          <Popup>Radio de aviso: {mascota.radio_metros} m</Popup>
        </Circle>

        {conPunto.map((ev) => (
          <Marker
            key={ev.id}
            position={[ev.dato.lat, ev.dato.lng]}
            icon={iconoEvento(ev.numero, ev.tipo, ev.id === ultimoConUbicacion)}
            title={`${ev.numero}. ${ev.tipo === 'aviso' ? 'Aviso' : 'Escanearon la placa'}`}
          >
            <Popup>
              {ev.tipo === 'aviso' ? (
                <>
                  <strong>{ev.numero}. Aviso: {ETIQUETA_SITUACION[ev.dato.situacion] || ev.dato.situacion}</strong>
                  <br />
                  {formatearFecha(ev.dato.creado_en)}
                  {ev.dato.mensaje && <><br />{ev.dato.mensaje}</>}
                  {ev.dato.contacto && <><br />Contacto: {ev.dato.contacto}</>}
                </>
              ) : (
                <>
                  <strong>{ev.numero}. Escanearon la placa</strong>
                  <br />
                  {formatearFecha(ev.dato.ocurrido_en)}
                  {ev.dato.distancia_m != null && <><br />{textoCasa(ev.dato.distancia_m)}</>}
                </>
              )}
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      {eventos.length > 0 && (
        <>
          <h2>Qué pasó, en orden</h2>
          <p className="leyenda-eventos">
            <span><span className="numero-evento" />Escanearon la placa</span>
            <span><span className="numero-evento aviso" />Avisó alguien</span>
          </p>
          <ListaEventos eventos={eventos} />
        </>
      )}

      {sinUbicacionActual.length > 0 && <EscaneosSinUbicacion escaneos={sinUbicacionActual} />}

      {casosAnteriores.length > 0 && (
        <section className="busquedas-anteriores">
          <h2>Búsquedas anteriores</h2>
          {casosAnteriores.map((c) => {
            const evs = construirEventos(c)
            return (
              <details key={c.id} className="busqueda-anterior">
                <summary>
                  <div className="busqueda-anterior-texto">
                    <span><strong>{resultadoDeBusqueda(c)}</strong> · {formatearFecha(c.iniciado_en)}</span>
                    <small>{evs.length === 0 ? 'Sin avisos ni escaneos' : `${evs.length} ${evs.length === 1 ? 'registro' : 'registros'}`}</small>
                  </div>
                </summary>
                {evs.length > 0 && <ListaEventos eventos={evs} />}
              </details>
            )
          })}
        </section>
      )}

    </main>
  )
}
