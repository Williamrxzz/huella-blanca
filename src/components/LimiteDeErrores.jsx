import { Component } from 'react'
import { Link } from 'react-router-dom'
import { RotateCw, TriangleAlert } from 'lucide-react'
import Encabezado from './Encabezado'

// Última red de seguridad (informe de pruebas, hallazgo 5): si una pantalla se
// rompe al dibujarse o falla al descargarse ("Failed to fetch dynamically
// imported module", habitual con señal mala), React desmonta todo y queda una
// pantalla en blanco. Esto la reemplaza por un mensaje con salida.
export default class LimiteDeErrores extends Component {
  state = { fallo: false }

  static getDerivedStateFromError() {
    return { fallo: true }
  }

  componentDidCatch(error) {
    console.error('Pantalla caída:', error)
  }

  render() {
    if (!this.state.fallo) return this.props.children
    return (
      <main className="pagina error-conexion">
        <Encabezado />
        <TriangleAlert size={40} strokeWidth={1.6} aria-hidden="true" />
        <h1>Algo salió mal</h1>
        <p className="ayuda" role="alert">
          No pudimos mostrar esta pantalla. Puede ser la señal: probá de nuevo.
        </p>
        <button className="boton" type="button" onClick={() => window.location.reload()}>
          <RotateCw size={18} aria-hidden="true" /> Reintentar
        </button>
        <Link className="boton secundario" to="/" reloadDocument>Ir al inicio</Link>
      </main>
    )
  }
}
