// Bloque 2 de la devolución de la entrega final (D1, D2, D3, D4, M2, M3, M4, M5,
// M7). Aplica las migraciones 20261208000001 y 20261208000002 sobre el esquema
// y comprueba que los datos no se contradicen. Sin red, con PGlite.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { baseReconstruida } from './_base.mjs'

const MIGRACIONES = ['20261208000001_seguridad_privacidad.sql', '20261208000002_integridad_datos.sql']
const dueno = '11111111-1111-1111-1111-111111111111'
const otro = '66666666-6666-6666-6666-666666666666'
const mascota = '22222222-2222-2222-2222-222222222222'

async function base() {
  const db = await baseReconstruida(MIGRACIONES)
  await db.exec(`
    alter table escaneos disable trigger escaneos_notificar;
    alter table avistamientos disable trigger avistamientos_notificar;
    insert into auth.users values ('${dueno}', 'dueno@example.com'), ('${otro}', 'otro@example.com');
    insert into perfiles (id, nombre, telefono, rol) values ('${dueno}', 'Dueño', '+5492974123456', 'admin'), ('${otro}', 'Otro', null, 'usuario');
    insert into mascotas (id, dueno_id, nombre, especie, sexo, domicilio_lat, domicilio_lng, radio_metros)
      values ('${mascota}', '${dueno}', 'Prueba', 'perro', 'hembra', -46.438, -67.528, 100);
    insert into placas (codigo, mascota_id, estado) values ('ABCDEF12', '${mascota}', 'activa');
  `)
  return db
}

const una = async (db, sql) => (await db.query(sql)).rows[0]
const comoDueno = (db) => db.exec(`set role authenticated; set request.jwt.claim.sub = '${dueno}'`)
const soltar = (db) => db.exec('reset role; reset request.jwt.claim.sub')

test('D4/M3: un aviso abre el caso con origen "aviso" y la ficha lo dice', async () => {
  const db = await base()
  const r = (await una(db, "select registrar_avistamiento('ABCDEF12', -46.44, -67.52, 'gps', 'la_vi_pasar', null, null) r")).r
  assert.equal(r.ok, true)
  assert.equal((await una(db, 'select origen from casos_perdida')).origen, 'aviso')
  assert.equal((await una(db, "select ficha_publica('ABCDEF12') f")).f.origen, 'aviso')

  // Un escaneo lejos, en otra mascota sin caso, sigue siendo "automatico".
  await db.exec("update casos_perdida set estado = 'descartada'")
  await db.query("select registrar_escaneo('ABCDEF12', -46.50, -67.60)")
  assert.equal((await una(db, "select ficha_publica('ABCDEF12') f")).f.origen, 'automatico')
  await db.close()
})

test('D1/M2: "Reencuentros" cuenta solo los reales; la baja y la falsa alarma, aparte', async () => {
  const db = await base()
  const conSesion = async (sql) => {
    await db.exec(`set request.jwt.claim.sub = '${dueno}'`)
    const r = await una(db, sql)
    await db.exec('reset request.jwt.claim.sub')
    return r
  }
  const estadisticas = async () => (await conSesion('select admin_estadisticas() e')).e

  // 1) Un reencuentro de verdad, cerrado con cerrar_caso().
  await db.query("select registrar_avistamiento('ABCDEF12', -46.44, -67.52, 'gps', 'conmigo', 'la tengo', null)")
  await db.exec("update casos_perdida set iniciado_en = now() - interval '5 hours'")
  const caso = (await una(db, 'select id from casos_perdida')).id
  assert.deepEqual((await conSesion(`select cerrar_caso('${caso}') r`)).r, { ok: true })
  assert.equal((await una(db, 'select motivo_cierre from casos_perdida')).motivo_cierre, 'reencuentro')

  // 2) Una falsa alarma.
  await db.query("select registrar_escaneo('ABCDEF12', -46.50, -67.60)")
  await db.exec("update casos_perdida set estado = 'descartada', cerrado_en = now() where estado = 'posible_perdida'")
  assert.equal((await una(db, "select motivo_cierre from casos_perdida where estado = 'descartada'")).motivo_cierre, 'falsa_alarma')

  // 3) Una baja con el caso abierto.
  await db.exec("insert into casos_perdida (mascota_id, estado, origen) values ('" + mascota + "', 'perdida', 'manual')")
  await db.exec("update mascotas set activa = false where id = '" + mascota + "'")
  const baja = await una(db, "select estado, motivo_cierre from casos_perdida where origen = 'manual'")
  assert.deepEqual(baja, { estado: 'cerrada', motivo_cierre: 'baja' })

  const e = await estadisticas()
  assert.equal(Number(e.totales.reencuentros), 1, 'la baja no es un reencuentro')
  assert.equal(Number(e.totales.tiempo_recuperacion_horas), 5)
  assert.equal(Number(e.totales.avisos_por_caso), 1)
  const porEstado = Object.fromEntries(e.casos_por_estado.map((x) => [x.estado, Number(x.total)]))
  assert.deepEqual(porEstado, { perdida: 0, posible_perdida: 0, reencuentro: 1, falsa_alarma: 1, baja: 1 })
  await db.close()
})

test('D2: el dueño no puede cerrar ni reabrir un caso escribiendo el estado; descartar sí (falsa alarma)', async () => {
  const db = await base()
  await db.exec("insert into casos_perdida (mascota_id, estado, origen) values ('" + mascota + "', 'perdida', 'manual')")
  await comoDueno(db)
  await assert.rejects(db.query("update casos_perdida set estado = 'cerrada', cerrado_en = now()"), /row-level security/)
  await assert.rejects(db.query("insert into casos_perdida (mascota_id, estado, origen) values ('" + mascota + "', 'cerrada', 'manual')"), /row-level security/)
  await db.query("update casos_perdida set estado = 'descartada', cerrado_en = now()")
  // Un caso ya cerrado no se reabre ni se edita desde el navegador.
  await db.query("update casos_perdida set estado = 'perdida'")
  assert.equal((await una(db, 'select estado from casos_perdida')).estado, 'descartada')
  await soltar(db)
  assert.equal((await una(db, 'select motivo_cierre from casos_perdida')).motivo_cierre, 'falsa_alarma')
  await db.close()
})

test('D3: dar de baja la mascota da de baja su placa y la ficha y los avisos dejan de responder', async () => {
  const db = await base()
  await db.exec("update mascotas set activa = false where id = '" + mascota + "'")
  assert.equal((await una(db, 'select estado from placas')).estado, 'baja')
  assert.equal((await una(db, "select ficha_publica('ABCDEF12') f")).f.encontrada, false)
  const r = (await una(db, "select registrar_avistamiento('ABCDEF12', -46.44, -67.52, 'gps', 'la_vi_pasar', null, null) r")).r
  assert.deepEqual(r, { ok: false, motivo: 'placa_inexistente' })
  // Aunque alguien deje la placa activa a mano, la mascota inactiva no recibe avisos.
  await db.exec("update placas set estado = 'activa'")
  const r2 = (await una(db, "select registrar_avistamiento('ABCDEF12', -46.44, -67.52, 'gps', 'la_vi_pasar', null, null) r")).r
  assert.equal(r2.ok, false)
  assert.equal(Number((await una(db, 'select count(*) c from avistamientos')).c), 0)
  await db.close()
})

test('M5: la base rechaza lo que antes solo frenaba la pantalla', async () => {
  const db = await base()
  const mascotaNueva = (extra) => `insert into mascotas (dueno_id, nombre, especie, ${extra.col}) values ('${dueno}', 'X', 'perro', ${extra.val})`
  await assert.rejects(db.query(mascotaNueva({ col: 'radio_metros', val: '50' })), /mascotas_radio_minimo/)
  await assert.rejects(db.query(mascotaNueva({ col: 'domicilio_lat', val: '200' })), /mascotas_domicilio_rango/)
  await assert.rejects(db.query(`insert into escaneos (mascota_id, lat, lng) values ('${mascota}', 10, 500)`), /escaneos_coordenadas_rango/)
  await assert.rejects(db.query(`insert into avistamientos (mascota_id, lat, lng, situacion) values ('${mascota}', -95, 0, 'conmigo')`), /avistamientos_coordenadas_rango/)
  await assert.rejects(db.query(`insert into avistamientos (mascota_id, mensaje) values ('${mascota}', 'x')`), /avistamientos_situacion_obligatoria/)
  // Sin tope de radio: el barrio entero o más sigue valiendo (decisión de diseño).
  await db.query(mascotaNueva({ col: 'radio_metros', val: '100000' }))
  // Un aviso sin situación desde la función se guarda como "la vi pasar".
  await db.query("select registrar_avistamiento('ABCDEF12', -46.44, -67.52, 'gps', null, null, null)")
  assert.equal((await una(db, 'select situacion from avistamientos')).situacion, 'la_vi_pasar')
  await db.close()
})

test('M4/M7: ya no están las columnas, el estado ni el índice que sobraban', async () => {
  const db = await base()
  const col = (t, c) => db.query(`select 1 from information_schema.columns where table_name = '${t}' and column_name = '${c}'`)
  assert.equal((await col('mascotas', 'mostrar_salud')).rows.length, 0)
  assert.equal((await col('avistamientos', 'escaneo_id')).rows.length, 0)
  assert.equal((await col('avistamientos', 'foto_url')).rows.length, 1, 'foto_url queda para TRA07')
  await assert.rejects(db.query(`insert into placas (codigo, estado) values ('ZZZZZZZZ', 'sin_asignar')`), /placas_estado_check/)
  assert.equal((await db.query("select 1 from pg_indexes where indexname = 'idx_placas_codigo'")).rows.length, 0)
  assert.equal((await db.query("select 1 from pg_indexes where indexname = 'placas_codigo_key'")).rows.length, 1)
  await db.close()
})

test('las migraciones se pueden aplicar dos veces sin romper nada', async () => {
  const db = await baseReconstruida([...MIGRACIONES, ...MIGRACIONES])
  assert.equal(Number((await una(db, "select count(*) c from pg_proc where proname = 'registrar_avistamiento'")).c), 1)
  await db.close()
})
