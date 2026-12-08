// Base reconstruida para las pruebas de la base de datos: PGlite en memoria con
// las piezas de Supabase simuladas, el esquema.sql cargado y, si se piden, las
// migraciones aplicadas encima (para probar un cambio antes de tocar producción).
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { uuid_ossp } from '@electric-sql/pglite/contrib/uuid_ossp'

const ESQUEMA = fileURLToPath(new URL('../../supabase/esquema/esquema.sql', import.meta.url))

const PIEZAS_DE_SUPABASE = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema extensions; create schema auth; create schema storage; create schema net; create schema vault; create schema cron;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid default gen_random_uuid() primary key, bucket_id text, name text, owner uuid, created_at timestamptz default now());
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  create table net.pedidos (url text, body jsonb);
  create function net.http_post(url text, headers jsonb default '{}', body jsonb default '{}', timeout_milliseconds int default 1000) returns bigint language sql as $$ insert into net.pedidos values (url, body); select 1::bigint $$;
  create table vault.secretos (name text, decrypted_secret text);
  create view vault.decrypted_secrets as select * from vault.secretos;
  create function vault.create_secret(v text, n text) returns uuid language sql as $$ insert into vault.secretos values (n, v); select gen_random_uuid() $$;
  create table cron.job (jobname text, schedule text, command text);
  -- Como pg_cron de verdad: programar dos veces el mismo nombre reemplaza la tarea.
  create function cron.schedule(n text, s text, c text) returns bigint language plpgsql as $$ begin delete from cron.job where jobname = n; insert into cron.job values (n, s, c); return 1; end $$;
`

// Extensiones propias de Supabase (o no incluidas en PGlite) que ya están
// simuladas arriba; el esquema no usa funciones de pgcrypto.
const SIMULADAS = /^create extension if not exists (pg_cron|pg_net|pg_stat_statements|supabase_vault|pgcrypto) /

export async function baseReconstruida(migraciones = []) {
  const db = new PGlite({ extensions: { uuid_ossp } })
  await db.exec(PIEZAS_DE_SUPABASE)
  const sql = readFileSync(ESQUEMA, 'utf8').split('\n').filter((l) => !SIMULADAS.test(l)).join('\n')
  await db.exec(sql)
  for (const m of migraciones) {
    await db.exec(readFileSync(fileURLToPath(new URL(`../../supabase/migrations/${m}`, import.meta.url)), 'utf8'))
  }
  return db
}

