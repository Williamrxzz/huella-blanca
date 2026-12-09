-- Las notificaciones al dueño concuerdan con el sexo de la mascota (informe: femenino fijo).
-- Sin sexo cargado (mascotas viejas) se mantiene el femenino.

CREATE OR REPLACE FUNCTION public.escalar_casos_sin_respuesta()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_caso    record;
  v_total   int := 0;
begin
  for v_caso in
    select c.id, c.mascota_id, m.dueno_id, m.nombre, m.sexo, m.horas_confirmacion
    from casos_perdida c
    join mascotas m on m.id = c.mascota_id
    where c.estado = 'posible_perdida'
      and c.iniciado_en < now() - make_interval(hours => m.horas_confirmacion)
  loop
    update casos_perdida
       set estado = 'perdida', escalado_en = now()
     where id = v_caso.id and estado = 'posible_perdida';
    perform encolar_notificacion(
      v_caso.dueno_id, v_caso.mascota_id, 'perdida_automatica',
      v_caso.nombre || ' pasó a ' || case when v_caso.sexo = 'macho' then 'perdido' else 'perdida' end,
      'Pasaron ' || v_caso.horas_confirmacion || ' h sin respuesta a la posible pérdida. Si está con vos, cerrá el caso desde el panel.',
      '/panel');
    v_total := v_total + 1;
  end loop;
  return v_total;
end;
$function$;
revoke all on function public.escalar_casos_sin_respuesta() from public, anon, authenticated;
grant execute on function public.escalar_casos_sin_respuesta() to service_role;

CREATE OR REPLACE FUNCTION public.notificar_escaneo()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_mascota mascotas%rowtype;
  v_caso    casos_perdida%rowtype;
  v_dist    text;
  v_url     text;
begin
  if new.mascota_id is null then return new; end if;

  select * into v_mascota from mascotas where id = new.mascota_id;
  if not found then return new; end if;

  -- El caso lo abre registrar_escaneo DESPUÉS de insertar el escaneo, así que
  -- acá todavía no existe. Se decide igual que allá: fuera del radio y sin
  -- modo paseo, y sin caso abierto previo → posible pérdida nueva.
  select * into v_caso from casos_perdida
   where mascota_id = v_mascota.id and estado in ('posible_perdida', 'perdida')
   limit 1;

  v_dist := distancia_legible(new.distancia_m);
  v_url  := '/panel';

  if v_caso.id is null then
    if new.distancia_m is not null
       and new.distancia_m > v_mascota.radio_metros
       and (v_mascota.pausado_hasta is null or v_mascota.pausado_hasta < now()) then
      perform encolar_notificacion(
        v_mascota.dueno_id, v_mascota.id, 'posible_perdida',
        '¿' || v_mascota.nombre || ' está ' || case when v_mascota.sexo = 'macho' then 'perdido' else 'perdida' end || '?',
        'Escanearon su placa a ' || v_dist || ' de tu casa. Confirmá o descartá la pérdida.',
        v_url);
    end if;
  else
    perform encolar_notificacion(
      v_mascota.dueno_id, v_mascota.id, 'escaneo',
      'Escanearon la placa de ' || v_mascota.nombre,
      case when v_dist is null then 'Alguien acaba de escanear su placa.'
           else 'Alguien acaba de escanear su placa a ' || v_dist || ' de tu casa.' end,
      '/mascotas/' || v_mascota.id || '/mapa');
  end if;

  return new;
end;
$function$;
revoke all on function public.notificar_escaneo() from public, anon, authenticated;
grant execute on function public.notificar_escaneo() to service_role;
