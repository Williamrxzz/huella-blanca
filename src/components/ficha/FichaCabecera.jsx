import SinFoto from '../SinFoto'

// Foto a la izquierda; a la derecha el saludo, el nombre y los datos básicos.
export default function FichaCabecera({ ficha }) {
  const etiquetas = [
    [ficha.especie, ''],
    [ficha.sexo === 'macho' ? 'Macho' : ficha.sexo === 'hembra' ? 'Hembra' : null, ficha.sexo === 'macho' ? ' chip-macho' : ' chip-hembra'],
    [ficha.tamano === 'pequeno' ? 'pequeño' : ficha.tamano, ''],
  ].filter(([t]) => t)
  return (
    <section className="ficha-hero">
      <div className={`ficha-hero-foto${ficha.foto_url ? '' : ' sin-foto'}`}>
        {ficha.foto_url
          ? <img className="foto" src={ficha.foto_url} alt={ficha.nombre} fetchPriority="high" decoding="async" />
          : <SinFoto grande />}
      </div>
      <div className="ficha-hero-datos">
        <p className="ficha-hola">¡Hola! Soy</p>
        <h1>{ficha.nombre}</h1>
        <ul className="ficha-chips">
          {etiquetas.map(([t, extra]) => (
            <li key={t} className={`ficha-chip${extra}`}>{t.charAt(0).toUpperCase() + t.slice(1)}</li>
          ))}
        </ul>
        {(ficha.raza || ficha.color) && (
          <p className="ficha-color">{[ficha.raza, ficha.color].filter(Boolean).join(' · ')}</p>
        )}
      </div>
    </section>
  )
}
