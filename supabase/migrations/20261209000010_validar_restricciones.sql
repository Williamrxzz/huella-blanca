-- Validar las restricciones que la migración de integridad dejó como NOT VALID.
-- Se comprobó antes que ninguna fila existente las incumple (0 filas en las 7),
-- así que pasan a estar validadas también para los datos viejos.
alter table public.avistamientos validate constraint avistamientos_coordenadas_rango;
alter table public.avistamientos validate constraint avistamientos_situacion_obligatoria;
alter table public.casos_perdida validate constraint casos_ultima_ubicacion_rango;
alter table public.escaneos validate constraint escaneos_coordenadas_rango;
alter table public.mascotas validate constraint mascotas_domicilio_rango;
alter table public.mascotas validate constraint mascotas_radio_minimo;
alter table public.placas validate constraint placas_estado_check;
