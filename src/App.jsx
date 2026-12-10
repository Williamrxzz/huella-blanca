import { lazy, Suspense, useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Link, Navigate, useLocation } from 'react-router-dom'
import IngresarCodigo from './components/IngresarCodigo'
import BotonAccesibilidad from './components/BotonAccesibilidad'
import LimiteDeErrores from './components/LimiteDeErrores'
import NoEncontrada from './pages/NoEncontrada'
import { ScanLine } from 'lucide-react'
import { supabase } from './lib/supabase'
import { registrarServiceWorkerSiCorresponde } from './lib/serviceWorker'

// Cada pantalla se descarga recién cuando se abre (code splitting): quien
// escanea un collar baja solo la ficha pública, no el panel, los formularios
// ni los gráficos de administración.
const FichaPublica = lazy(() => import('./pages/FichaPublica'))
const GeneradorQR = lazy(() => import('./pages/GeneradorQR'))
const Login = lazy(() => import('./pages/Login'))
const Registro = lazy(() => import('./pages/Registro'))
const Recuperar = lazy(() => import('./pages/Recuperar'))
const Restablecer = lazy(() => import('./pages/Restablecer'))
const Panel = lazy(() => import('./pages/Panel'))
const Perfil = lazy(() => import('./pages/Perfil'))
const AltaMascota = lazy(() => import('./pages/AltaMascota'))
const MapaAvistamientos = lazy(() => import('./pages/MapaAvistamientos'))
const Escanear = lazy(() => import('./pages/Escanear'))
const AdminCuentas = lazy(() => import('./pages/AdminCuentas'))
const AdminEstadisticas = lazy(() => import('./pages/AdminEstadisticas'))
const HistorialColaboracion = lazy(() => import('./pages/HistorialColaboracion'))
const Privacidad = lazy(() => import('./pages/Privacidad'))

function Inicio() {
  const { state } = useLocation()
  const [verificando, setVerificando] = useState(true)
  const [haySesion, setHaySesion] = useState(false)

  useEffect(() => {
    async function verificar() {
      const { data: { session } } = await supabase.auth.getSession()
      setHaySesion(Boolean(session))
      setVerificando(false)
    }
    verificar()
  }, [])

  if (verificando) return null
  if (haySesion) return <Navigate to="/panel" replace />

  return (
    <main className="pagina inicio">
      {state?.cuentaEliminada && (
        <p className="confirmacion" role="status">Tu cuenta y todos sus datos se eliminaron.</p>
      )}
      <div className="hero">
        <img className="logo" src="/pwa-192.png" alt="Huella Blanca" width="88" height="88" decoding="async" />
        <h1>Huella Blanca</h1>
        <p className="subtitulo subtitulo-principal">
          Ayudamos a que las mascotas perdidas vuelvan a casa.
        </p>
        <p className="subtitulo">
          Cada mascota lleva una placa con un código QR. Quien la encuentra lo escanea con el
          celular y avisa al dueño al instante, sin instalar nada.
        </p>
      </div>

      {/* Dos personas distintas llegan acá: quien encontró una mascota y quien la busca. */}
      <section className="camino" aria-labelledby="camino-encontre">
        <h2 id="camino-encontre">Encontré una mascota</h2>
        <p className="ayuda">Escaneá el código QR de su placa y avisá a su familia. No hace falta registrarse.</p>
        <Link className="boton boton-con-icono" to="/escanear"><ScanLine size={20} aria-hidden="true" /> Escanear la placa</Link>
        <IngresarCodigo />
      </section>

      <section className="camino" aria-labelledby="camino-tengo">
        <h2 id="camino-tengo">Tengo una mascota</h2>
        <p className="ayuda">Cargá su ficha y recibí un aviso apenas alguien la encuentre.</p>
        <Link className="boton secundario" to="/login">Ingresar</Link>
        <Link className="enlace-accion" to="/registro">Crear cuenta</Link>
      </section>

      <p className="pie-inicio">
        <Link to="/ejemplo">Ver una ficha de ejemplo</Link> · <Link to="/privacidad">Privacidad</Link>
      </p>
    </main>
  )
}

// Una pantalla caída no arrastra a la siguiente: al cambiar de ruta se vuelve a intentar.
function PantallasConLimite({ children }) {
  const { pathname } = useLocation()
  return <LimiteDeErrores key={pathname}>{children}</LimiteDeErrores>
}

function ServiceWorker() {
  const { pathname } = useLocation()
  useEffect(() => { registrarServiceWorkerSiCorresponde(pathname) }, [pathname])
  return null
}

export default function App() {
  return (
    <BrowserRouter>
      <ServiceWorker />
      <PantallasConLimite>
      <Suspense fallback={<main className="pagina" aria-busy="true" />}>
      <Routes>
        <Route path="/" element={<Inicio />} />
        <Route path="/placas" element={<GeneradorQR />} />
        <Route path="/login" element={<Login />} />
        <Route path="/registro" element={<Registro />} />
        <Route path="/recuperar" element={<Recuperar />} />
        <Route path="/restablecer" element={<Restablecer />} />
        <Route path="/panel" element={<Panel />} />
        <Route path="/perfil" element={<Perfil />} />
        <Route path="/mascotas/nueva" element={<AltaMascota />} />
        <Route path="/mascotas/:id/editar" element={<AltaMascota />} />
        <Route path="/mascotas/:id/mapa" element={<MapaAvistamientos />} />
        <Route path="/escanear" element={<Escanear />} />
        <Route path="/admin/cuentas" element={<AdminCuentas />} />
        <Route path="/admin/estadisticas" element={<AdminEstadisticas />} />
        <Route path="/mi-historial" element={<HistorialColaboracion />} />
        <Route path="/privacidad" element={<Privacidad />} />
        <Route path="/m/:codigo" element={<FichaPublica />} />
        <Route path="/ejemplo" element={<FichaPublica demo />} />
        <Route path="*" element={<NoEncontrada />} />
      </Routes>
      </Suspense>
      </PantallasConLimite>
      <BotonAccesibilidad />
    </BrowserRouter>
  )
}
