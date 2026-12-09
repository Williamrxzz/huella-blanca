// Límite de clasificaciones con la IA por cuenta y por hora (tabla `uso_ia`).
// Lo comparten `sugerir-ficha` y `subir-foto`: el límite es uno solo, cuente
// por donde cuente. Un uso normal (cargar y corregir las fotos de un par de
// mascotas) queda muy lejos; solo frena a quien llama la función en bucle.
//
// Si la tabla no responde, deja pasar: un problema del contador nunca debe
// trabar a un dueño real.
import { createClient } from 'npm:@supabase/supabase-js@2'

// Bajó de 30 a 15 (2026-12-09): sigue sobrando para cargar y corregir las fotos de un par
// de mascotas, y reduce el gasto si una sola cuenta abusa.
export const LIMITE_POR_HORA = 15

export async function registrarUsoIa(uid: string, funcion: 'sugerir-ficha' | 'subir-foto') {
  const servicio = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  })
  const haceUnaHora = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  const { count, error } = await servicio
    .from('uso_ia')
    .select('id', { count: 'exact', head: true })
    .eq('perfil_id', uid)
    .gte('creado_en', haceUnaHora)
  if (error) return true
  if ((count ?? 0) >= LIMITE_POR_HORA) return false
  await servicio.from('uso_ia').insert({ perfil_id: uid, funcion })
  return true
}

// Deja constancia de que la IA no respondió (créditos agotados, API caída, imagen que no
// pudo leer). Nunca lanza: registrar el fallo no puede trabar la carga de una mascota.
export async function registrarFalloIa(uid: string, funcion: 'sugerir-ficha' | 'subir-foto', motivo: string | null) {
  try {
    const servicio = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false },
    })
    await servicio.from('ia_fallos').insert({ perfil_id: uid, funcion, motivo: motivo ? motivo.slice(0, 200) : null })
  } catch { /* sin registro, pero la app sigue */ }
}

export const MOTIVO_LIMITE = 'Subiste muchas fotos en poco tiempo. Esperá un rato y probá de nuevo.'
