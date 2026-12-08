-- Bloque 2 de la devolución de la entrega final: integridad de los datos
-- (2026-12-08). Informe de pruebas: D1, D2, D3, D4, M2, M3, M4, M5, M7 y el
-- "tiempo de recuperación" que DAT02/DAT03 guardaban y nadie calculaba.
--
-- Parte de la migración 20261208000001 (bloque 1). Todo es repetible.
--
--   D1/M2  `cerrada` significaba "volvió a casa" y también "la mascota se dio
--          de baja", y las estadísticas contaban los dos como reencuentro. Se
--          agrega `motivo_cierre` (reencuentro / falsa_alarma / baja) y
--          "Reencuentros" cuenta solo los reales.
--   D2     El dueño podía escribir estado = 'cerrada' directo, salteándose
--          cerrar_caso() (que valida al rescatista y guarda el agradecimiento).
--          Ahora la política de RLS lo impide: solo cierra la función.
--   D3     Al dar de baja la mascota su placa quedaba activa, y
--          registrar_avistamiento() no miraba mascotas.activa.
--   D4/M3  Un aviso abría el caso con origen 'automatico'. Ahora 'aviso'; la
--          ficha lo cuenta bien y el panel ofrece "Está conmigo" también ahí.
--   M4     Se quitan las columnas que nadie usa (mostrar_salud, escaneo_id) y
--          el estado de placa 'sin_asignar'; avistamientos.foto_url queda para
--          TRA07 (foto en el aviso), anotado.
--   M5     Validaciones que solo hacía la pantalla, ahora también la base. Van
--          NOT VALID: rigen para lo nuevo y no frenan la migración si hubiera
--          una fila vieja fuera de rango (se pueden validar después).
--   M7     Índice duplicado de placas.codigo.
--
-- M8 (uso_ia.perfil_id apunta a auth.users y no a perfiles) NO se cambia:
-- sugerir-ficha exige sesión, no perfil, y un dueño recién registrado con el
-- email sin confirmar todavía no tiene fila en `perfiles` (la crea el panel en
-- su primer ingreso). Con la clave a perfiles, su primera foto fallaría.

-- ---------------------------------------------------------------------------
-- D1 / M2: motivo de cierre
-- ---------------------------------------------------------------------------
alter table public.casos_perdida add column if not exists motivo_cierre text;
alter table public.casos_perdida drop constraint if exists casos_perdida_motivo_cierre_check;
alter table public.casos_perdida add constraint casos_perdida_motivo_cierre_check
  check (motivo_cierre is null or motivo_cierre in ('reencuentro', 'falsa_alarma', 'baja'));

-- Los casos que ya estaban cerrados. Los dados de baja con el caso abierto no
-- tienen agradecimiento ni rescatista y su mascota está inactiva; el resto,
-- si se cerró con cerrar_caso(), fue un reencuentro.
update public.casos_perdida c
   set motivo_cierre = case
         when c.estado = 'descartada' then 'falsa_alarma'
         when c.rescatista_id is not null
           or c.mensaje_agradecimiento is not null
           or c.foto_reencuentro_url is not null then 'reencuentro'
         when exists (select 1 from public.mascotas m where m.id = c.mascota_id and not m.activa) then 'baja'
         else 'reencuentro'
       end
 where c.estado in ('cerrada', 'descartada') and c.motivo_cierre is null;

create or replace function public.cerrar_caso(
  p_caso_id uuid,
  p_rescatista_id uuid default null,
  p_mensaje text default null,
  p_foto_url text default null
)
returns json
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_dueno  uuid;
  v_estado text;
begin
  select m.dueno_id, c.estado into v_dueno, v_estado
    from casos_perdida c join mascotas m on m.id = c.mascota_id
   where c.id = p_caso_id
   for update of c;
  if v_dueno is null or v_dueno is distinct from auth.uid() then
    return json_build_object('ok', false, 'motivo', 'no_autorizado');
  end if;
  if v_estado not in ('posible_perdida', 'perdida') then
    return json_build_object('ok', false, 'motivo', 'caso_cerrado');
  end if;
  if p_rescatista_id is not null and not exists (
       select 1 from avistamientos
        where caso_id = p_caso_id and reportado_por = p_rescatista_id and reportado_por <> v_dueno) then
    return json_build_object('ok', false, 'motivo', 'rescatista_invalido');
  end if;

  update casos_perdida
     set estado = 'cerrada',
         motivo_cierre = 'reencuentro',
         cerrado_en = now(),
         rescatista_id = p_rescatista_id,
         mensaje_agradecimiento = nullif(btrim(p_mensaje), ''),
         foto_reencuentro_url = p_foto_url
   where id = p_caso_id;

  return json_build_object('ok', true);
end;
$$;
revoke all on function public.cerrar_caso(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.cerrar_caso(uuid, uuid, text, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- D2: solo cerrar_caso() cierra un caso; "no era nada" queda como falsa alarma
-- ---------------------------------------------------------------------------
-- Con las políticas de RLS: el dueño puede crear casos abiertos, editar los
-- abiertos y descartarlos, pero ya no escribir `cerrada` (ni reabrir un caso
-- cerrado). cerrar_caso() y el trigger de baja corren como el dueño de la
-- tabla y no pasan por RLS, así que siguen cerrando.
drop policy if exists "dueños crean casos de sus mascotas" on public.casos_perdida;
create policy "dueños crean casos de sus mascotas" on public.casos_perdida
  as permissive for insert to authenticated
  with check (estado in ('posible_perdida', 'perdida')
          and exists (select 1 from mascotas m
                       where m.id = casos_perdida.mascota_id and m.dueno_id = auth.uid()));

drop policy if exists "dueños actualizan casos de sus mascotas" on public.casos_perdida;
create policy "dueños actualizan casos de sus mascotas" on public.casos_perdida
  as permissive for update to authenticated
  using (estado in ('posible_perdida', 'perdida')
         and exists (select 1 from mascotas m
                      where m.id = casos_perdida.mascota_id and m.dueno_id = auth.uid()))
  with check (estado in ('posible_perdida', 'perdida', 'descartada')
          and exists (select 1 from mascotas m
                       where m.id = casos_perdida.mascota_id and m.dueno_id = auth.uid()));

create or replace function public.completar_motivo_cierre()
returns trigger
language plpgsql
as $$
begin
  if new.estado = 'descartada' and old.estado is distinct from 'descartada'
     and new.motivo_cierre is null then
    new.motivo_cierre := 'falsa_alarma';
  end if;
  return new;
end;
$$;
drop trigger if exists casos_validar_cierre on public.casos_perdida;
drop function if exists public.validar_cierre_caso();
drop trigger if exists casos_completar_motivo on public.casos_perdida;
create trigger casos_completar_motivo
  before update on public.casos_perdida
  for each row execute function public.completar_motivo_cierre();

-- ---------------------------------------------------------------------------
-- D1 + D3: la baja de la mascota cierra el caso como "baja" y da de baja la placa
-- ---------------------------------------------------------------------------
create or replace function public.cerrar_casos_de_mascota_dada_de_baja()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  update casos_perdida
     set estado = 'cerrada', motivo_cierre = 'baja', cerrado_en = now()
   where mascota_id = new.id
     and estado in ('posible_perdida', 'perdida');

  -- La placa conserva mascota_id (el historial) pero deja de funcionar.
  update placas set estado = 'baja'
   where mascota_id = new.id and estado = 'activa';
  return new;
end;
$$;
revoke all on function public.cerrar_casos_de_mascota_dada_de_baja() from public, anon, authenticated;
grant execute on function public.cerrar_casos_de_mascota_dada_de_baja() to service_role;

-- Las placas que ya habían quedado activas de mascotas dadas de baja.
update public.placas set estado = 'baja'
 where estado = 'activa'
   and mascota_id in (select id from public.mascotas where not activa);

-- ---------------------------------------------------------------------------
-- D3 + D4/M3: registrar_avistamiento
-- ---------------------------------------------------------------------------
alter table public.casos_perdida drop constraint if exists casos_perdida_origen_check;
alter table public.casos_perdida add constraint casos_perdida_origen_check
  check (origen in ('manual', 'automatico', 'aviso'));

create or replace function public.registrar_avistamiento(
  p_codigo text,
  p_lat double precision,
  p_lng double precision,
  p_origen text default 'gps',
  p_situacion text default null,
  p_mensaje text default null,
  p_contacto text default null
)
returns json
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_mascota  mascotas%rowtype;
  v_caso_id  uuid;
  v_avist_id uuid;
  v_con_ubicacion boolean := p_lat is not null and p_lng is not null;
begin
  -- D3: la mascota tiene que seguir activa (registrar_escaneo ya lo pedía).
  select m.* into v_mascota
  from placas p join mascotas m on m.id = p.mascota_id
  where p.codigo = p_codigo and p.estado = 'activa' and m.activa = true;
  if not found then
    return json_build_object('ok', false, 'motivo', 'placa_inexistente');
  end if;

  if not v_con_ubicacion and coalesce(btrim(p_mensaje), '') = '' then
    return json_build_object('ok', false, 'motivo', 'falta_lugar');
  end if;

  -- Un uso real (varias personas que la ven durante una búsqueda) queda muy
  -- lejos; solo frena a quien manda avisos en bucle.
  if (select count(*) from avistamientos
       where mascota_id = v_mascota.id
         and creado_en > now() - interval '1 hour') >= 20 then
    return json_build_object('ok', false, 'motivo', 'demasiados_avisos');
  end if;

  select id into v_caso_id
  from casos_perdida
  where mascota_id = v_mascota.id
    and estado in ('posible_perdida','perdida')
  limit 1;

  -- Un aviso deliberado abre caso aunque la mascota esté cerca de casa. D4:
  -- con origen 'aviso', para no confundirlo con la detección automática.
  if v_caso_id is null then
    insert into casos_perdida (mascota_id, estado, origen, ultima_lat, ultima_lng)
    values (v_mascota.id, 'posible_perdida', 'aviso',
            case when v_con_ubicacion then p_lat end,
            case when v_con_ubicacion then p_lng end)
    returning id into v_caso_id;
  end if;

  insert into avistamientos
    (mascota_id, caso_id, lat, lng, origen, situacion, mensaje, contacto, reportado_por)
  values
    (v_mascota.id, v_caso_id,
     case when v_con_ubicacion then p_lat end,
     case when v_con_ubicacion then p_lng end,
     case when v_con_ubicacion then p_origen else 'manual' end,
     coalesce(p_situacion, 'la_vi_pasar'),
     nullif(btrim(p_mensaje), ''), nullif(btrim(p_contacto), ''), auth.uid())
  returning id into v_avist_id;

  if v_con_ubicacion then
    update casos_perdida
       set ultima_lat = p_lat, ultima_lng = p_lng
     where id = v_caso_id;
  end if;

  return json_build_object('ok', true, 'avistamiento_id', v_avist_id, 'caso_id', v_caso_id);
end;
$$;
revoke all on function public.registrar_avistamiento(text, double precision, double precision, text, text, text, text) from public, anon, authenticated;
grant execute on function public.registrar_avistamiento(text, double precision, double precision, text, text, text, text) to public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- D4: la ficha dice qué abrió el caso
-- ---------------------------------------------------------------------------
create or replace function public.ficha_publica(p_codigo text)
returns json
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_placa placas%rowtype;
  v_mascota mascotas%rowtype;
  v_estado  text;
  v_origen  text;
  v_mensaje text;
  v_escalado timestamptz;
  v_ultima_lat double precision;
  v_ultima_lng double precision;
  v_telefono text;
  v_telefono_digitos text;
begin
  select * into v_placa from placas where codigo = p_codigo;

  if not found then
    return json_build_object('encontrada', false);
  end if;

  -- Placa sin mascota (dada de baja, o de una cuenta eliminada): no se
  -- reconoce. Antes respondía "sin activar" e invitaba a activarla, lo que
  -- permitía quedarse con la placa de un collar ajeno.
  if v_placa.mascota_id is null then
    return json_build_object('encontrada', false);
  end if;

  select m.* into v_mascota
  from mascotas m
  where m.id = v_placa.mascota_id and m.activa = true and v_placa.estado = 'activa';

  if not found then
    return json_build_object('encontrada', false);
  end if;

  select estado, origen, mensaje, ultima_lat, ultima_lng, escalado_en
    into v_estado, v_origen, v_mensaje, v_ultima_lat, v_ultima_lng, v_escalado
  from casos_perdida
  where mascota_id = v_mascota.id
    and estado in ('posible_perdida','perdida')
  limit 1;

  -- S2(a): el teléfono solo con la pérdida confirmada. Una posible pérdida la
  -- puede abrir cualquiera que tenga el código; `perdida` la confirma el
  -- dueño o la alcanza el plazo sin respuesta.
  if v_estado = 'perdida' then
    select telefono into v_telefono
    from perfiles
    where id = v_mascota.dueno_id;
  end if;

  v_telefono_digitos := regexp_replace(coalesce(v_telefono, ''), '\D', '', 'g');

  return json_build_object(
    'encontrada', true,
    'mascota_id', v_mascota.id,
    'nombre',     v_mascota.nombre,
    'especie',    v_mascota.especie,
    'sexo',       v_mascota.sexo,
    'raza',       v_mascota.raza,
    'tamano',     v_mascota.tamano,
    'color',      v_mascota.color,
    'senas',      case when v_mascota.visibilidad_senas = 'publico'
                    or (v_mascota.visibilidad_senas = 'perdida' and v_estado is not null)
               then v_mascota.senas else null end,
    'caracter',   v_mascota.caracter,
    'foto_url',   v_mascota.foto_url,
    'salud',      case when v_mascota.visibilidad_salud = 'publico'
                    or (v_mascota.visibilidad_salud = 'perdida' and v_estado is not null)
               then v_mascota.salud else null end,
    'estado',     coalesce(v_estado, 'en_casa'),
    -- Qué abrió el caso: 'automatico' (un escaneo fuera del radio), 'aviso'
    -- (alguien avisó que la vio) o 'manual' (el dueño). La ficha cuenta cada
    -- cosa con su texto; antes decía "se detectó un escaneo lejos" también
    -- cuando en realidad había avisado una persona (D4).
    'origen',     v_origen,
    'perdida_automatica', v_estado = 'perdida' and v_escalado is not null,
    'mensaje_perdida',   v_mensaje,
    -- S3: 3 decimales ≈ 100 m, la misma zona que la ficha dibuja.
    'ultima_lat',        round(v_ultima_lat::numeric, 3),
    'ultima_lng',        round(v_ultima_lng::numeric, 3),
    'contacto_tel',      case when v_telefono_digitos <> '' then 'tel:+' || v_telefono_digitos else null end,
    'contacto_whatsapp', case when v_telefono_digitos <> '' then 'https://wa.me/' || v_telefono_digitos else null end
  );
end;
$$;
revoke all on function public.ficha_publica(text) from public, anon, authenticated;
grant execute on function public.ficha_publica(text) to public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- D1 + DAT02/DAT03: estadísticas
-- ---------------------------------------------------------------------------
-- "Reencuentros" cuenta solo los casos cerrados con cerrar_caso(); los dados
-- de baja y las falsas alarmas tienen su propia barra. Se suman el tiempo de
-- recuperación (mediana, en horas) y los avisos por caso: los datos ya se
-- guardaban (inicio y cierre de cada caso, avistamientos.caso_id) y ninguna
-- consulta los usaba.
create or replace function public.admin_estadisticas()
returns json
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_dias constant int := 30;
  v_hoy constant date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  if not exists (
    select 1 from public.perfiles where id = auth.uid() and rol = 'admin'
  ) then
    raise exception 'no_autorizado';
  end if;

  return json_build_object(
    'totales', json_build_object(
      'cuentas', (select count(*) from public.perfiles),
      'mascotas_activas', (select count(*) from public.mascotas where activa),
      'placas_activas', (select count(*) from public.placas where estado = 'activa'),
      'escaneos', (select count(*) from public.escaneos),
      'avisos', (select count(*) from public.avistamientos),
      'casos_abiertos', (select count(*) from public.casos_perdida
                          where estado in ('perdida', 'posible_perdida')),
      'reencuentros', (select count(*) from public.casos_perdida
                        where estado = 'cerrada' and motivo_cierre = 'reencuentro'),
      'tiempo_recuperacion_horas', (
        select round((percentile_cont(0.5) within group (
                 order by extract(epoch from (cerrado_en - iniciado_en)) / 3600))::numeric, 1)
          from public.casos_perdida
         where estado = 'cerrada' and motivo_cierre = 'reencuentro' and cerrado_en is not null),
      'avisos_por_caso', (
        select round(avg(n)::numeric, 1)
          from (select count(*) as n from public.avistamientos
                 where caso_id is not null group by caso_id) x)
    ),
    'escaneos_por_dia', (
      select json_agg(json_build_object('dia', d.dia, 'total', coalesce(e.total, 0)) order by d.dia)
      from (select generate_series(v_hoy - (v_dias - 1), v_hoy, '1 day')::date as dia) d
      left join (
        select (ocurrido_en at time zone 'America/Argentina/Buenos_Aires')::date as dia, count(*) as total
        from public.escaneos group by 1
      ) e on e.dia = d.dia
    ),
    'avisos_por_dia', (
      select json_agg(json_build_object('dia', d.dia, 'total', coalesce(a.total, 0)) order by d.dia)
      from (select generate_series(v_hoy - (v_dias - 1), v_hoy, '1 day')::date as dia) d
      left join (
        select (creado_en at time zone 'America/Argentina/Buenos_Aires')::date as dia, count(*) as total
        from public.avistamientos group by 1
      ) a on a.dia = d.dia
    ),
    'casos_por_estado', (
      select json_agg(json_build_object('estado', s.estado, 'total', coalesce(c.total, 0)) order by s.orden)
      from (values ('perdida', 1), ('posible_perdida', 2), ('reencuentro', 3),
                   ('falsa_alarma', 4), ('baja', 5)) as s(estado, orden)
      left join (
        select case
                 when estado = 'cerrada' then coalesce(motivo_cierre, 'reencuentro')
                 when estado = 'descartada' then 'falsa_alarma'
                 else estado
               end as estado,
               count(*) as total
          from public.casos_perdida group by 1
      ) c on c.estado = s.estado
    )
  );
end;
$$;
revoke all on function public.admin_estadisticas() from public, anon, authenticated;
grant execute on function public.admin_estadisticas() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- M5: validaciones también en la base (NOT VALID: rigen para lo nuevo)
-- ---------------------------------------------------------------------------
alter table public.mascotas drop constraint if exists mascotas_radio_minimo;
alter table public.mascotas add constraint mascotas_radio_minimo check (radio_metros >= 100) not valid;

alter table public.mascotas drop constraint if exists mascotas_domicilio_rango;
alter table public.mascotas add constraint mascotas_domicilio_rango
  check ((domicilio_lat is null or domicilio_lat between -90 and 90)
     and (domicilio_lng is null or domicilio_lng between -180 and 180)) not valid;

alter table public.escaneos drop constraint if exists escaneos_coordenadas_rango;
alter table public.escaneos add constraint escaneos_coordenadas_rango
  check ((lat is null or lat between -90 and 90) and (lng is null or lng between -180 and 180)) not valid;

alter table public.avistamientos drop constraint if exists avistamientos_coordenadas_rango;
alter table public.avistamientos add constraint avistamientos_coordenadas_rango
  check ((lat is null or lat between -90 and 90) and (lng is null or lng between -180 and 180)) not valid;

alter table public.casos_perdida drop constraint if exists casos_ultima_ubicacion_rango;
alter table public.casos_perdida add constraint casos_ultima_ubicacion_rango
  check ((ultima_lat is null or ultima_lat between -90 and 90)
     and (ultima_lng is null or ultima_lng between -180 and 180)) not valid;

alter table public.avistamientos drop constraint if exists avistamientos_situacion_obligatoria;
alter table public.avistamientos add constraint avistamientos_situacion_obligatoria
  check (situacion is not null) not valid;

-- ---------------------------------------------------------------------------
-- M4 + M7: lo que sobra
-- ---------------------------------------------------------------------------
alter table public.mascotas drop column if exists mostrar_salud;
alter table public.avistamientos drop column if exists escaneo_id;

alter table public.placas drop constraint if exists placas_estado_check;
alter table public.placas add constraint placas_estado_check
  check (estado in ('activa', 'baja')) not valid;

comment on column public.avistamientos.foto_url is
  'Reservada para TRA07 (foto en el aviso), historia opcional todavía sin construir.';

-- placas_codigo_key (UNIQUE) ya crea su propio índice.
drop index if exists public.idx_placas_codigo;
