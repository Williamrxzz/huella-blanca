// supabase/esquema/esquema.sql reconstruye la base en un PostgreSQL vacío.
//
// Corre sin red: PGlite (PostgreSQL 17 compilado a WebAssembly) en memoria,
// con las piezas que un proyecto de Supabase ya trae simuladas en versión
// mínima (roles, auth.uid(), storage, net.http_post, vault, cron). Si alguien
// cambia la base y exporta un esquema inválido, esto falla.
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { baseReconstruida } from './_base.mjs'

const contar = async (db, sql) => Number((await db.query(sql)).rows[0].c)

test('el esquema se ejecuta completo y crea todo', async () => {
  const db = await baseReconstruida()
  const tablas = await contar(db, "select count(*) c from pg_tables where schemaname = 'public'")
  const conRls = await contar(db, "select count(*) c from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity")
  assert.ok(tablas >= 9, `tablas: ${tablas}`)
  assert.equal(conRls, tablas, 'RLS activo en todas las tablas públicas')
  assert.ok(await contar(db, "select count(*) c from pg_policies where schemaname in ('public', 'storage')") > 0)
  for (const f of ['ficha_publica', 'registrar_escaneo', 'registrar_avistamiento', 'generar_placa']) {
    assert.equal(await contar(db, `select count(*) c from pg_proc where proname = '${f}'`), 1, f)
  }
  assert.equal(await contar(db, 'select count(*) c from storage.buckets'), 1)
  assert.equal(await contar(db, 'select count(*) c from cron.job'), 2, 'escalar casos sin respuesta y minimizar datos antiguos')
  await db.close()
})

test('bajas lógicas: el navegador no puede borrar el historial', async () => {
  const db = await baseReconstruida()
  for (const tabla of ['perfiles', 'mascotas', 'placas', 'casos_perdida', 'escaneos', 'avistamientos', 'notificaciones']) {
    for (const rol of ['anon', 'authenticated']) {
      const p = (await db.query(`select has_table_privilege('${rol}', 'public.${tabla}', 'DELETE') p`)).rows[0].p
      assert.equal(p, false, `${rol} puede borrar ${tabla}`)
    }
  }
  await db.close()
})

test('el navegador no puede escribir perfiles.rol', async () => {
  const db = await baseReconstruida()
  const r = (await db.query("select has_column_privilege('authenticated', 'public.perfiles', 'rol', 'INSERT') i, has_column_privilege('authenticated', 'public.perfiles', 'rol', 'UPDATE') u")).rows[0]
  assert.equal(r.i, false)
  assert.equal(r.u, false)
  await db.close()
})

test('recorrido de humo: alta, ficha pública, escaneo lejos de casa', async () => {
  const db = await baseReconstruida()
  const dueno = '11111111-1111-1111-1111-111111111111'
  const mascota = '22222222-2222-2222-2222-222222222222'
  await db.exec(`
    insert into auth.users values ('${dueno}', 'dueno@example.com');
    insert into perfiles (id, nombre, telefono) values ('${dueno}', 'Dueño', '+5492974123456');
    insert into mascotas (id, dueno_id, nombre, especie, sexo, domicilio_lat, domicilio_lng, radio_metros)
      values ('${mascota}', '${dueno}', 'Prueba', 'perro', 'hembra', -46.438, -67.528, 100);
    insert into placas (codigo, mascota_id, estado) values ('ABCDEF12', '${mascota}', 'activa');
  `)
  assert.equal((await db.query(`select rol from perfiles where id = '${dueno}'`)).rows[0].rol, 'usuario')

  const ficha = (await db.query("select ficha_publica('ABCDEF12') f")).rows[0].f
  assert.equal(ficha.encontrada, true)
  assert.ok(!('domicilio_lat' in ficha) && !('domicilio_lng' in ficha), 'nunca devuelve el domicilio')
  assert.equal(ficha.contacto_tel, null, 'sin caso abierto no viaja el teléfono')

  const escaneo = (await db.query("select registrar_escaneo('ABCDEF12', -46.50, -67.60) r")).rows[0].r
  assert.ok(escaneo.ok)
  assert.equal(await contar(db, "select count(*) c from casos_perdida where estado = 'posible_perdida'"), 1, 'un escaneo lejos abre la posible pérdida')
  const notis = (await db.query('select tipo from notificaciones')).rows
  assert.deepEqual(notis.map((n) => n.tipo), ['posible_perdida'], 'el trigger encoló el aviso al dueño')

  const ficha2 = (await db.query("select ficha_publica('ABCDEF12') f")).rows[0].f
  assert.equal(ficha2.estado, 'posible_perdida')

  await assert.rejects(db.query("insert into perfiles (id, nombre, telefono) values (gen_random_uuid(), 'x', '2974123456')"), /perfiles_telefono_e164/)
  await db.close()
})
