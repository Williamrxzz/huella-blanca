-- Costo de la IA (hallazgo 37 del informe de evaluación): cuando la IA no responde,
-- la foto se guardaba "sin verificar" y nadie se enteraba. Ahora cada fallo queda
-- registrado y el administrador lo ve en Estadísticas.

create table if not exists public.ia_fallos (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid references auth.users(id) on delete cascade,
  funcion text not null check (funcion in ('sugerir-ficha', 'subir-foto')),
  motivo text,
  creado_en timestamptz not null default now()
);
create index if not exists ia_fallos_creado_en_idx on public.ia_fallos (creado_en);
alter table public.ia_fallos enable row level security;
-- Sin políticas: solo las funciones (clave de servicio) la escriben y la leen.
revoke all on public.ia_fallos from anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_estadisticas()
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
                 where caso_id is not null group by caso_id) x),
      -- Fotos que se guardaron sin pasar por la IA porque no respondió (créditos
      -- agotados, API caída, imagen que no pudo leer). Para darse cuenta de que
      -- la verificación se apagó.
      'fotos_sin_verificar_30d', (select count(*) from public.ia_fallos
                                   where funcion = 'subir-foto'
                                     and creado_en > now() - interval '30 days'),
      'fallos_ia_7d', (select count(*) from public.ia_fallos
                        where creado_en > now() - interval '7 days')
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
$function$;
revoke all on function public.admin_estadisticas() from public, anon, authenticated;
grant execute on function public.admin_estadisticas() to service_role, authenticated;

CREATE OR REPLACE FUNCTION public.minimizar_datos_antiguos()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_escaneos  int;
  v_contactos int;
  v_uso       int;
  v_fallos    int;
begin
  -- Ubicación de quien escanea: a los 30 días, solo la zona (~1 km). La
  -- distancia a la casa y la fecha, que alimentan las estadísticas, quedan.
  update escaneos
     set lat = round(lat::numeric, 2), lng = round(lng::numeric, 2)
   where ocurrido_en < now() - interval '30 days'
     and ((lat is not null and lat::numeric <> round(lat::numeric, 2))
       or (lng is not null and lng::numeric <> round(lng::numeric, 2)));
  get diagnostics v_escaneos = row_count;

  -- Contacto de quien avisó: se borra a los 30 días de cerrado el caso. El
  -- aviso, su lugar y su hora quedan (REC01 los muestra en el historial).
  update avistamientos a
     set contacto = null
   where a.contacto is not null
     and exists (select 1 from casos_perdida c
                  where c.id = a.caso_id
                    and c.estado in ('cerrada', 'descartada')
                    and c.cerrado_en < now() - interval '30 days');
  get diagnostics v_contactos = row_count;

  -- El límite de la IA mira la última hora: un día de registro sobra.
  delete from uso_ia where creado_en < now() - interval '1 day';
  get diagnostics v_uso = row_count;

  -- Los fallos de la IA sirven para ver tendencias: 90 días alcanzan.
  delete from ia_fallos where creado_en < now() - interval '90 days';
  get diagnostics v_fallos = row_count;

  return jsonb_build_object('escaneos_redondeados', v_escaneos,
                            'contactos_borrados', v_contactos,
                            'usos_ia_borrados', v_uso,
                            'fallos_ia_borrados', v_fallos);
end;
$function$;
revoke all on function public.minimizar_datos_antiguos() from public, anon, authenticated;
grant execute on function public.minimizar_datos_antiguos() to service_role;
