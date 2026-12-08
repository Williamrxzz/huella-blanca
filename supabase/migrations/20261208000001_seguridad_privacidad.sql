-- Bloque 1 de la devolución de la entrega final: seguridad y privacidad
-- (2026-12-08). Informe de pruebas: S1, S2, S3, S4, S7 y M6.
--
-- La regla número uno del proyecto es que el domicilio jamás se expone, y la
-- revisión encontró cuatro lugares donde el dato se escondía en la pantalla
-- pero viajaba en la respuesta de la base. Esta migración los cierra donde
-- corresponde: en la base, no en el frontend.
--
--   S1  registrar_escaneo() devolvía la distancia exacta al domicilio. Con
--       tres llamadas desde puntos distintos se triangulaba la casa, y el
--       código de la placa no es secreto (está en el collar y en el afiche).
--       Ahora devuelve solo {ok: true}. La distancia sigue guardada en
--       `escaneos` y la lee el dueño en su notificación.
--   S2  (a) Un tercero podía abrir una posible pérdida y con eso obtener el
--       teléfono. El teléfono ahora viaja solo con un caso `perdida`: el
--       dueño lo confirmó o pasó sola a `perdida` por falta de respuesta
--       (escalar_casos_sin_respuesta). (b) registrar_escaneo no tenía tope:
--       ahora registra hasta 30 escaneos por hora y por mascota.
--   S3  ficha_publica() devolvía la última ubicación exacta aunque la ficha
--       la dibuje como una zona de 100 m. Ahora la redondea a 3 decimales
--       (unos 100 m).
--   S4  La política de lectura abierta del bucket permitía listar su
--       contenido. El bucket es público: ver una foto por su URL no necesita
--       ninguna política. Se reemplaza por una de lectura solo de la propia
--       carpeta, que además necesita el borrado de fotos del dueño.
--   S7  `anon` y `authenticated` conservaban los permisos de tabla amplios
--       que Supabase da por defecto. RLS los neutraliza para leer y escribir,
--       pero no para TRUNCATE, REFERENCES, TRIGGER ni MAINTAIN. Se retiran
--       los que no se usan.
--   M6  La ubicación exacta de quien escanea y el contacto de quien avisa se
--       guardaban sin plazo. A los 30 días la ubicación se redondea a ~1 km y
--       el contacto de un caso cerrado se borra. No se borra ninguna fila:
--       sigue valiendo la regla de que el historial no se elimina.

-- ---------------------------------------------------------------------------
-- S1 + S2(b): registrar_escaneo
-- ---------------------------------------------------------------------------
create or replace function public.registrar_escaneo(
  p_codigo text,
  p_lat double precision default null,
  p_lng double precision default null
)
returns json
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_mascota   mascotas%rowtype;
  v_placa     placas%rowtype;
  v_dist      double precision;
  v_lejos     boolean := false;
  v_caso_id   uuid;
begin
  select * into v_placa
  from placas
  where codigo = p_codigo and estado = 'activa';

  if not found then
    return json_build_object('ok', false, 'motivo', 'placa_inexistente');
  end if;

  select * into v_mascota
  from mascotas
  where id = v_placa.mascota_id and activa = true;

  if not found then
    return json_build_object('ok', false, 'motivo', 'placa_sin_mascota');
  end if;

  -- El dueño mirando la ficha de su propia mascota no es "alguien que la
  -- encontró": ni cuenta como escaneo ni dispara la detección automática.
  if auth.uid() is not null and auth.uid() = v_mascota.dueno_id then
    return json_build_object('ok', true, 'propio', true);
  end if;

  -- S2(b): tope de escaneos. Un uso real (varias personas mirando la ficha
  -- durante una búsqueda) queda muy lejos de 30 por hora; solo frena a quien
  -- manda coordenadas en bucle para abrir casos o sondear el radio. Responde
  -- igual que un escaneo normal, para no dar pistas.
  if (select count(*) from escaneos
       where mascota_id = v_mascota.id
         and ocurrido_en > now() - interval '1 hour') >= 30 then
    return json_build_object('ok', true);
  end if;

  if p_lat is not null and v_mascota.domicilio_lat is not null then
    v_dist := distancia_metros(p_lat, p_lng,
                v_mascota.domicilio_lat, v_mascota.domicilio_lng);
    -- El modo paseo (DUE11) suspende la detección automática
    v_lejos := v_dist > v_mascota.radio_metros
               and (v_mascota.pausado_hasta is null
                    or v_mascota.pausado_hasta < now());
  end if;

  insert into escaneos (placa_id, mascota_id, lat, lng, distancia_m)
  values (v_placa.id, v_mascota.id, p_lat, p_lng, round(v_dist)::int);

  select id into v_caso_id
  from casos_perdida
  where mascota_id = v_mascota.id
    and estado in ('posible_perdida','perdida')
  limit 1;

  if v_caso_id is null and v_lejos then
    insert into casos_perdida (mascota_id, estado, origen, ultima_lat, ultima_lng)
    values (v_mascota.id, 'posible_perdida', 'automatico', p_lat, p_lng);
  end if;

  -- S1: nada más que "ok". Ni la distancia, ni si abrió un caso, ni el id.
  return json_build_object('ok', true);
end;
$$;
revoke all on function public.registrar_escaneo(text, double precision, double precision) from public, anon, authenticated;
grant execute on function public.registrar_escaneo(text, double precision, double precision) to public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- S2(a) + S3: ficha_publica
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

  select estado, mensaje, ultima_lat, ultima_lng, escalado_en
    into v_estado, v_mensaje, v_ultima_lat, v_ultima_lng, v_escalado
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
-- S4: lectura de fotos
-- ---------------------------------------------------------------------------
drop policy if exists fotos_mascotas_lectura_publica on storage.objects;
drop policy if exists fotos_mascotas_lectura_propia on storage.objects;
create policy fotos_mascotas_lectura_propia on storage.objects
  as permissive for select to authenticated
  using (bucket_id = 'fotos-mascotas' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------------
-- S7: permisos de tabla mínimos
-- ---------------------------------------------------------------------------
-- `anon` solo usa funciones (ficha_publica, registrar_escaneo,
-- registrar_avistamiento): ninguna tabla.
revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;

-- `authenticated` nunca necesita estos cuatro privilegios, que RLS no cubre.
revoke truncate, references, trigger, maintain on all tables in schema public from authenticated;

-- Y estas tablas las escriben solo las funciones (security definer) y las
-- Edge Functions (service_role): el dueño solo lee.
revoke insert, update on public.avistamientos, public.escaneos, public.notificaciones, public.placas from authenticated;

-- ---------------------------------------------------------------------------
-- M6: minimización de datos
-- ---------------------------------------------------------------------------
create or replace function public.minimizar_datos_antiguos()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_escaneos  int;
  v_contactos int;
  v_uso       int;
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

  return jsonb_build_object('escaneos_redondeados', v_escaneos,
                            'contactos_borrados', v_contactos,
                            'usos_ia_borrados', v_uso);
end;
$$;
revoke all on function public.minimizar_datos_antiguos() from public, anon, authenticated;
grant execute on function public.minimizar_datos_antiguos() to service_role;

select cron.schedule('minimizar-datos-antiguos', '17 6 * * *', $$select public.minimizar_datos_antiguos()$$);
