// Bloque 1 de la devolución de la entrega final (S1, S2, S3, S4, S7, M6).
//
// Aplica la migración 20261208000001 sobre el esquema y comprueba que la base
// deja de entregar lo que no debe. Corre sin red, con PGlite. La migración es
// repetible: una vez exportado el esquema nuevo, aplicarla otra vez no cambia
// nada y estas pruebas siguen pasando.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { baseReconstruida } from './_base.mjs'

const MIGRACION = '20261208000001_seguridad_privacidad.sql'
const dueno = '11111111-1111-1111-1111-111111111111'
const mascota = '22222222-2222-2222-2222-222222222222'

async function base() {
  const db = await baseReconstruida([MIGRACION])
  await db.exec(`
    alter table escaneos disable trigger escaneos_notificar;
    alter table avistamientos disable trigger avistamientos_notificar;
    insert into auth.users values ('${dueno}', 'dueno@example.com');
    insert into perfiles (id, nombre, telefono) values ('${dueno}', 'Dueño', '+5492974123456');
    insert into mascotas (id, dueno_id, nombre, especie, sexo, domicilio_lat, domicilio_lng, radio_metros)
      values ('${mascota}', '${dueno}', 'Prueba', 'perro', 'hembra', -46.438, -67.528, 100);
    insert into placas (codigo, mascota_id, estado) values ('ABCDEF12', '${mascota}', 'activa');
  `)
  return db
}

const una = async (db, sql) => (await db.query(sql)).rows[0]
const contar = async (db, sql) => Number((await una(db, sql)).c)

test('S1: registrar_escaneo no devuelve nada más que ok', async () => {
  const db = await base()
  const lejos = (await una(db, "select registrar_escaneo('ABCDEF12', -46.50, -67.60) r")).r
  assert.deepEqual(lejos, { ok: true }, 'ni distancia, ni lejos_de_casa, ni caso_id')
  const cerca = (await una(db, "select registrar_escaneo('ABCDEF12', -46.4381, -67.5281) r")).r
  assert.deepEqual(cerca, { ok: true })
  // La distancia sigue guardada, para la notificación del dueño.
  const guardado = await una(db, 'select distancia_m from escaneos order by ocurrido_en limit 1')
  assert.ok(guardado.distancia_m > 1000)
  // Y el escaneo lejano sigue abriendo la posible pérdida.
  assert.equal(await contar(db, "select count(*) c from casos_perdida where estado = 'posible_perdida'"), 1)
  await db.close()
})

test('S2: tope de 30 escaneos por hora y por mascota', async () => {
  const db = await base()
  for (let i = 0; i < 40; i++) await db.query("select registrar_escaneo('ABCDEF12', -46.4381, -67.5281)")
  assert.equal(await contar(db, 'select count(*) c from escaneos'), 30)
  const pasado = (await una(db, "select registrar_escaneo('ABCDEF12', -46.4381, -67.5281) r")).r
  assert.deepEqual(pasado, { ok: true }, 'responde igual, no da pistas')
  await db.close()
})

test('S2: el teléfono viaja solo con la pérdida confirmada', async () => {
  const db = await base()
  await db.query("select registrar_escaneo('ABCDEF12', -46.50, -67.60)")
  let f = (await una(db, "select ficha_publica('ABCDEF12') f")).f
  assert.equal(f.estado, 'posible_perdida')
  assert.equal(f.contacto_tel, null, 'una posible pérdida la abre cualquiera: sin teléfono')
  assert.equal(f.contacto_whatsapp, null)

  await db.exec("update casos_perdida set estado = 'perdida'")
  f = (await una(db, "select ficha_publica('ABCDEF12') f")).f
  assert.equal(f.contacto_tel, 'tel:+5492974123456')
  assert.equal(f.contacto_whatsapp, 'https://wa.me/5492974123456')
  await db.close()
})

test('S3: la última ubicación sale redondeada a ~100 m', async () => {
  const db = await base()
  await db.exec(`insert into casos_perdida (mascota_id, estado, origen, ultima_lat, ultima_lng)
                 values ('${mascota}', 'perdida', 'manual', -46.438472, -67.528917)`)
  const f = (await una(db, "select ficha_publica('ABCDEF12') f")).f
  assert.equal(Number(f.ultima_lat), -46.438)
  assert.equal(Number(f.ultima_lng), -67.529)
  assert.ok(!('domicilio_lat' in f))
  await db.close()
})

test('S4: el bucket de fotos ya no se puede listar', async () => {
  const db = await base()
  const politicas = (await db.query("select policyname from pg_policies where schemaname = 'storage'")).rows.map((r) => r.policyname)
  assert.ok(!politicas.includes('fotos_mascotas_lectura_publica'))
  assert.ok(politicas.includes('fotos_mascotas_lectura_propia'), 'el dueño sigue pudiendo borrar sus fotos')
  assert.ok(politicas.includes('fotos_mascotas_borrado_propio_dueno'))
  await db.close()
})

test('S7: anon no toca tablas y authenticated no puede truncar ni escribir lo que escriben las funciones', async () => {
  const db = await base()
  await db.exec('set role anon')
  await assert.rejects(db.query('select count(*) from mascotas'), /permission denied/)
  await assert.rejects(db.query('select count(*) from placas'), /permission denied/)
  // Lo único que anon usa son las funciones públicas.
  assert.equal((await una(db, "select ficha_publica('ABCDEF12') f")).f.encontrada, true)
  await db.exec('reset role')

  await db.exec(`set role authenticated; set request.jwt.claim.sub = '${dueno}'`)
  await assert.rejects(db.query('truncate mascotas'), /permission denied/)
  await assert.rejects(db.query("insert into escaneos (mascota_id) values ('" + mascota + "')"), /permission denied/)
  await assert.rejects(db.query("update placas set estado = 'baja'"), /permission denied/)
  await assert.rejects(db.query('delete from mascotas'), /permission denied/)
  // Lo que el panel sí hace: leer lo suyo y editar sus mascotas.
  assert.equal(await contar(db, 'select count(*) c from mascotas'), 1)
  await db.query("update mascotas set color = 'negra' where id = '" + mascota + "'")
  await db.exec('reset role')
  await db.close()
})

test('M6: a los 30 días la ubicación se redondea y el contacto se borra; no se pierde ninguna fila', async () => {
  const db = await base()
  await db.exec(`
    insert into escaneos (mascota_id, lat, lng, distancia_m, ocurrido_en)
      values ('${mascota}', -46.438472, -67.528917, 40, now() - interval '40 days'),
             ('${mascota}', -46.438472, -67.528917, 40, now() - interval '2 days');
    insert into casos_perdida (id, mascota_id, estado, origen, cerrado_en)
      values ('33333333-3333-3333-3333-333333333333', '${mascota}', 'cerrada', 'manual', now() - interval '40 days');
    insert into casos_perdida (id, mascota_id, estado, origen)
      values ('44444444-4444-4444-4444-444444444444', '${mascota}', 'perdida', 'manual');
    insert into avistamientos (mascota_id, caso_id, lat, lng, situacion, contacto)
      values ('${mascota}', '33333333-3333-3333-3333-333333333333', -46.4, -67.5, 'la_vi_pasar', '2974000000'),
             ('${mascota}', '44444444-4444-4444-4444-444444444444', -46.4, -67.5, 'la_vi_pasar', '2974111111');
    insert into auth.users values ('55555555-5555-5555-5555-555555555555', 'x@example.com');
    insert into uso_ia (perfil_id, funcion, creado_en)
      values ('55555555-5555-5555-5555-555555555555', 'sugerir-ficha', now() - interval '2 days'),
             ('55555555-5555-5555-5555-555555555555', 'sugerir-ficha', now());
  `)
  const r = (await una(db, 'select minimizar_datos_antiguos() r')).r
  assert.deepEqual(r, { escaneos_redondeados: 1, contactos_borrados: 1, usos_ia_borrados: 1 })

  const e = (await db.query('select lat, lng from escaneos order by ocurrido_en')).rows
  assert.deepEqual([Number(e[0].lat), Number(e[0].lng)], [-46.44, -67.53], 'el viejo, a ~1 km')
  assert.deepEqual([Number(e[1].lat), Number(e[1].lng)], [-46.438472, -67.528917], 'el reciente, intacto')
  assert.equal(await contar(db, 'select count(*) c from escaneos'), 2)

  const a = (await db.query('select contacto from avistamientos order by contacto nulls first')).rows
  assert.deepEqual(a.map((x) => x.contacto), [null, '2974111111'], 'solo se borra el de un caso cerrado hace más de 30 días')
  assert.equal(await contar(db, 'select count(*) c from avistamientos'), 2)
  assert.equal(await contar(db, 'select count(*) c from uso_ia'), 1)

  // Repetida, no cambia nada.
  assert.deepEqual((await una(db, 'select minimizar_datos_antiguos() r')).r, { escaneos_redondeados: 0, contactos_borrados: 0, usos_ia_borrados: 0 })
  assert.equal(await contar(db, "select count(*) c from cron.job where jobname = 'minimizar-datos-antiguos'"), 1)
  await db.close()
})
