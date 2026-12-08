import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react'
import { supabase } from '../lib/supabase'
import { Printer } from 'lucide-react'
import Encabezado from '../components/Encabezado'
import Cargando from '../components/Cargando'

export default function GeneradorQR() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const codigoParam = (searchParams.get('codigo') || '').trim().toUpperCase()
  const esMascotaNueva = searchParams.get('nueva') === '1'
  const esReemplazo = searchParams.get('reemplazo') === '1'
  const contenedorRef = useRef(null)

  const [verificando, setVerificando] = useState(true)
  const [placa, setPlaca] = useState(null)
  const [sinAcceso, setSinAcceso] = useState(false)
  const [linkCopiado, setLinkCopiado] = useState(false)

  useEffect(() => {
    async function verificar() {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) {
        navigate('/login')
        return
      }

      if (!codigoParam) {
        setVerificando(false)
        return
      }

      // La RLS de "placas" ya solo deja ver las propias (unidas a una
      // mascota del dueño autenticado): si no aparece, no es suya.
      const { data } = await supabase
        .from('placas')
        .select('codigo, mascotas(nombre)')
        .eq('codigo', codigoParam)
        .maybeSingle()

      if (!data) setSinAcceso(true)
      else setPlaca(data)
      setVerificando(false)
    }
    verificar()
  }, [codigoParam, navigate])

  const url = placa ? `${window.location.origin}/m/${placa.codigo}` : ''

  function obtenerBlob() {
    const canvas = contenedorRef.current?.querySelector('canvas')
    if (!canvas) return Promise.resolve(null)
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
  }

  function descargar(blob) {
    const enlace = document.createElement('a')
    enlace.download = `placa-${placa.codigo}.png`
    enlace.href = URL.createObjectURL(blob)
    enlace.click()
    URL.revokeObjectURL(enlace.href)
  }

  async function compartirQR() {
    const blob = await obtenerBlob()
    if (!blob) return

    const archivo = new File([blob], `placa-${placa.codigo}.png`, { type: 'image/png' })
    const puedeCompartirArchivo = navigator.canShare?.({ files: [archivo] })

    if (puedeCompartirArchivo) {
      try {
        await navigator.share({
          files: [archivo],
          title: `Código QR de ${placa.mascotas?.nombre || 'tu mascota'}`,
        })
        return
      } catch (err) {
        // Si la persona cancela el panel de compartir, no hacemos nada más.
        // Cualquier otro error cae en la descarga, igual que si no soportara compartir.
        if (err?.name === 'AbortError') return
      }
    }

    descargar(blob)
  }

  async function copiarLink() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url)
      } else {
        const textarea = document.createElement('textarea')
        textarea.value = url
        textarea.style.position = 'fixed'
        textarea.style.opacity = '0'
        document.body.appendChild(textarea)
        textarea.select()
        document.execCommand('copy')
        document.body.removeChild(textarea)
      }
      setLinkCopiado(true)
      setTimeout(() => setLinkCopiado(false), 2000)
    } catch {
      // Si ni siquiera se puede copiar, no hay más nada que intentar.
    }
  }

  async function compartirFicha() {
    if (navigator.share) {
      try {
        await navigator.share({
          url,
          title: placa.mascotas?.nombre || 'Huella Blanca',
        })
        return
      } catch (err) {
        // Si la persona cancela el panel de compartir, no hacemos nada más.
        // Cualquier otro error cae en copiar el link, igual que si no soportara compartir.
        if (err?.name === 'AbortError') return
      }
    }

    await copiarLink()
  }

  if (verificando) return <Cargando texto="Cargando el código…" />

  return (
    <main className="pagina">
      <Encabezado volver="/panel" />
      <h1>{esMascotaNueva ? '¡Mascota cargada!' : esReemplazo ? 'Código QR nuevo' : 'Código QR'}</h1>

      {sinAcceso && (
        <p className="ayuda error" role="alert">No tenés acceso a esa placa.</p>
      )}

      {!codigoParam && !sinAcceso && (
        <p className="ayuda">Entrá desde el panel de tu mascota para ver su código QR.</p>
      )}

      {placa && (
        <>
          <p className="ayuda">
            {esMascotaNueva
              ? 'Descargá este QR e imprimilo (podés pegarlo en el collar mientras conseguís una chapita resistente).'
              : esReemplazo
                ? `El código anterior de ${placa.mascotas?.nombre || 'tu mascota'} ya no funciona. Descargá este y ponelo en el collar.`
                : `Código de ${placa.mascotas?.nombre || 'tu mascota'}.`}
          </p>
          <div className="qr" ref={contenedorRef}>
            <QRCodeCanvas value={url} size={240} level="H" includeMargin />
          </div>
          <p className="ayuda">{url}</p>

          <div className="acciones-tarjeta">
            <button className="boton" onClick={compartirQR}>Compartir QR</button>
            <button className="boton secundario" onClick={compartirFicha}>Compartir ficha</button>
            <button className="boton secundario" onClick={() => window.print()}>
              <Printer size={18} aria-hidden="true" /> Imprimir placa
            </button>
          </div>

          {/* Solo se ve al imprimir: una chapita de unos 3,5 cm lista para recortar y plastificar. */}
          <div className="placa-impresa" aria-hidden="true">
            <div className="placa-recorte">
              <QRCodeSVG value={url} size={150} level="H" includeMargin />
              <strong>{placa.mascotas?.nombre}</strong>
              <span>Si me encontraste, escaneá el QR</span>
              <span className="placa-codigo">{codigoParam}</span>
            </div>
          </div>

          {linkCopiado && <p className="confirmacion">Link copiado</p>}
        </>
      )}

    </main>
  )
}
