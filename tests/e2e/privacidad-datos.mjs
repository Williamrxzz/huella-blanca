// Seguridad y privacidad de los datos (2026-12-08, devolución de la entrega
// final: S1, S2, S3, S4, S7, M6). Contra la base real, con una cuenta
// temporal que se borra sola.
//
// Antes de la migración 20261208000001, tres llamadas a registrar_escaneo()
// desde puntos distintos alcanzaban para calcular dónde vive el dueño, y una
// posible pérdida abierta por un tercero entregaba su teléfono. Si alguna vez
// esta prueba falla, ese agujero volvió.
import { randomBytes } from 'node:crypto'
import { ANON, api, borrarCuenta, check, db, rpc, tokenDe } from './comun.mjs'

const email = `prueba-datos-${randomBytes(3).toString('hex')}@example.com`
const clave = randomBytes(12).toString('hex') + 'Aa1!'
const codigo = 'PD' + randomBytes(3).toString('hex').toUpperCase()
const representacion = { Prefer: 'return=representation' }
const instantanea = () => db('select (select count(*) from perfiles)::int perfiles, (select count(*) from auth.users)::int usuarios, (select count(*) from placas)::int placas, (select count(*) from escaneos)::int escaneos, (select count(*) from casos_perdida)::int casos')[0]
const base0 = instantanea()
let id
try {
  id = (await api('POST', '/auth/v1/admin/users', { email, password: clave, email_confirm: true })).j.id
  await api('POST', '/rest/v1/perfiles', { id, nombre: 'Prueba datos', telefono: '+5492974123456' })
  const m = await api('POST', '/rest/v1/mascotas', { dueno_id: id, nombre: 'Datos', especie: 'perro', domicilio_lat: -46.438, domicilio_lng: -67.528, radio_metros: 100 }, representacion)
  const M = m.j[0].id
  await api('POST', '/rest/v1/placas', { codigo, mascota_id: M, estado: 'activa' })
  const caso = () => db(`select id, estado from casos_perdida where mascota_id = '${M}' and estado in ('posible_perdida','perdida')`)[0]

  // ---- S1: el escaneo no devuelve nada que sirva para ubicar la casa ----
  let r = await rpc('registrar_escaneo', { p_codigo: codigo, p_lat: -46.50, p_lng: -67.60 })
  check('S1: un escaneo lejos responde solo {"ok":true}', r.s === 200 && JSON.stringify(r.j) === '{"ok":true}', JSON.stringify(r.j))
  r = await rpc('registrar_escaneo', { p_codigo: codigo, p_lat: -46.4381, p_lng: -67.5281 })
  check('S1: uno cerca de casa responde exactamente lo mismo', JSON.stringify(r.j) === '{"ok":true}', JSON.stringify(r.j))
  check('...y la distancia quedó guardada para el dueño', Number(db(`select count(*) from escaneos where mascota_id = '${M}' and distancia_m is not null`)[0].count) === 2)
  check('...y el escaneo lejos igual abrió la posible pérdida', caso()?.estado === 'posible_perdida', JSON.stringify(caso()))

  // ---- S2: el teléfono solo con la pérdida confirmada ----
  r = await rpc('ficha_publica', { p_codigo: codigo })
  check('S2: con una posible pérdida (la abre cualquiera) no viaja el teléfono', r.j?.estado === 'posible_perdida' && r.j.contacto_tel === null && r.j.contacto_whatsapp === null, JSON.stringify([r.j?.estado, r.j?.contacto_tel]))

  // ---- S3: la última ubicación sale redondeada ----
  await api('PATCH', `/rest/v1/casos_perdida?id=eq.${caso().id}`, { estado: 'perdida', ultima_lat: -46.438472, ultima_lng: -67.528917 })
  r = await rpc('ficha_publica', { p_codigo: codigo })
  check('S3: la última ubicación llega a 3 decimales (~100 m)', r.j?.ultima_lat === -46.438 && r.j.ultima_lng === -67.529, JSON.stringify([r.j?.ultima_lat, r.j?.ultima_lng]))
  check('S2: confirmada la pérdida, el teléfono sí viaja', r.j?.contacto_tel === 'tel:+5492974123456' && /^https:\/\/wa\.me\/5492974123456$/.test(r.j.contacto_whatsapp), r.j?.contacto_tel)
  check('la ficha nunca devuelve el domicilio', !('domicilio_lat' in r.j) && !('domicilio_lng' in r.j))

  // ---- S2: tope de escaneos por hora ----
  for (let i = 0; i < 34; i++) await rpc('registrar_escaneo', { p_codigo: codigo, p_lat: -46.4381, p_lng: -67.5281 })
  const total = Number(db(`select count(*) from escaneos where mascota_id = '${M}'`)[0].count)
  check('S2: pasados 30 escaneos en una hora no se registran más', total === 30, total)

  // ---- S4: el bucket de fotos no se puede listar ----
  const lista = await api('POST', '/storage/v1/object/list/fotos-mascotas', { prefix: '', limit: 100 }, {}, ANON)
  check('S4: anon no puede listar el bucket de fotos', lista.s >= 400 || (Array.isArray(lista.j) && lista.j.length === 0), `${lista.s} ${JSON.stringify(lista.j).slice(0, 60)}`)
  const token = await tokenDe(email, clave)
  const ajena = await api('POST', '/storage/v1/object/list/fotos-mascotas', { prefix: '', limit: 100 }, {}, token)
  const carpetas = Array.isArray(ajena.j) ? ajena.j.filter((o) => o.name !== id) : []
  check('S4: un dueño no ve las carpetas de otras cuentas', carpetas.length === 0, JSON.stringify(carpetas.slice(0, 2)))

  // ---- S7: permisos de tabla ----
  let a = await api('GET', '/rest/v1/mascotas?select=id', null, {}, ANON)
  check('S7: anon no lee la tabla mascotas (ni vacía: sin permiso)', a.s === 401 || a.s === 403, a.s)
  a = await api('POST', '/rest/v1/escaneos', { mascota_id: M }, {}, token)
  check('S7: el dueño no inserta escaneos directo (los registra la función)', a.s === 401 || a.s === 403, a.s)
  a = await api('PATCH', `/rest/v1/placas?mascota_id=eq.${M}`, { estado: 'baja' }, {}, token)
  check('S7: ni cambia el estado de sus placas directo', a.s === 401 || a.s === 403, a.s)
  a = await api('GET', '/rest/v1/escaneos?select=distancia_m', null, {}, token)
  check('S7: pero sí lee sus escaneos (el panel los necesita)', a.s === 200 && Array.isArray(a.j) && a.j.length === 30, `${a.s} ${a.j?.length}`)

  // ---- M6: la limpieza no la puede llamar cualquiera ----
  a = await rpc('minimizar_datos_antiguos', {})
  check('M6: anon no puede ejecutar la minimización de datos', a.s >= 400, a.s)
  a = await rpc('minimizar_datos_antiguos', {}, token)
  check('M6: ni un dueño', a.s >= 400, a.s)
  check('M6: está programada una vez por día', Number(db("select count(*) from cron.job where jobname = 'minimizar-datos-antiguos'")[0].count) === 1)
} catch (e) {
  check('la prueba terminó sin excepciones', false, e.message)
} finally {
  await borrarCuenta(id)
  // purgar_cuenta deja la placa sin mascota (historial): esta es de la prueba, se borra.
  db(`delete from placas where codigo = '${codigo}'`)
  const fin = instantanea()
  check('la base quedó como estaba', JSON.stringify(fin) === JSON.stringify(base0), JSON.stringify({ antes: base0, despues: fin }))
}
