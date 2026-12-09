// Hallazgo 37 (costo de la IA): cuando la IA no responde, la foto se guarda sin
// verificar y el administrador tiene que poder verlo en Estadísticas. Sin red, con PGlite.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { baseReconstruida } from './_base.mjs'

const admin = '11111111-1111-1111-1111-111111111111'
const dueno = '66666666-6666-6666-6666-666666666666'

async function base() {
  const db = await baseReconstruida()
  await db.exec(`
    insert into auth.users values ('${admin}', 'admin@example.com'), ('${dueno}', 'dueno@example.com');
    insert into perfiles (id, nombre, rol) values ('${admin}', 'Admin', 'admin'), ('${dueno}', 'Dueño', 'usuario');
  `)
  return db
}
const una = async (db, sql) => (await db.query(sql)).rows[0]
const comoAdmin = async (db, sql) => {
  await db.exec(`set request.jwt.claim.sub = '${admin}'`)
  const r = await una(db, sql)
  await db.exec('reset request.jwt.claim.sub')
  return r
}

test('las estadísticas cuentan las fotos sin verificar (30 días) y los fallos de la IA (7 días)', async () => {
  const db = await base()
  await db.exec(`
    insert into ia_fallos (perfil_id, funcion, motivo, creado_en) values
      ('${dueno}', 'subir-foto',    'error_api_claude', now() - interval '1 day'),
      ('${dueno}', 'subir-foto',    'error_api_claude', now() - interval '40 days'),
      ('${dueno}', 'sugerir-ficha', 'error_api_claude', now() - interval '3 days'),
      ('${dueno}', 'sugerir-ficha', 'error_api_claude', now() - interval '10 days');`)
  const t = (await comoAdmin(db, 'select admin_estadisticas() e')).e.totales
  assert.equal(Number(t.fotos_sin_verificar_30d), 1, 'solo la foto guardada sin verificar de los últimos 30 días')
  assert.equal(Number(t.fallos_ia_7d), 2, 'los dos fallos de la última semana, de cualquiera de las dos funciones')
  await db.close()
})

test('el navegador no puede leer ni escribir ia_fallos', async () => {
  const db = await base()
  await db.exec(`set role authenticated; set request.jwt.claim.sub = '${dueno}'`)
  await assert.rejects(db.query('select * from ia_fallos'), /permission denied/)
  await assert.rejects(db.query(`insert into ia_fallos (funcion) values ('subir-foto')`), /permission denied/)
  await db.close()
})

test('la limpieza diaria borra los fallos de más de 90 días', async () => {
  const db = await base()
  await db.exec(`
    insert into ia_fallos (perfil_id, funcion, creado_en) values
      ('${dueno}', 'subir-foto', now() - interval '100 days'),
      ('${dueno}', 'subir-foto', now() - interval '2 days');`)
  const r = (await una(db, 'select minimizar_datos_antiguos() r')).r
  assert.equal(r.fallos_ia_borrados, 1)
  assert.equal(Number((await una(db, 'select count(*) c from ia_fallos')).c), 1)
  await db.close()
})
