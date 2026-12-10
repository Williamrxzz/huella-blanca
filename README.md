# Huella Blanca

PWA de identificación y recuperación de mascotas perdidas, mediante un
código QR en el collar. Proyecto académico de la UNPA, Caleta Olivia,
Argentina.

Quien encuentra a la mascota escanea el QR con la cámara del teléfono,
ve su ficha y puede avisar dónde la vio — sin instalar nada y sin
registrarse. El dueño usa la app instalable para gestionar la búsqueda.

**Producción**: https://huella-blanca.vercel.app ·
**Ficha de ejemplo** (sin tocar datos reales): https://huella-blanca.vercel.app/ejemplo

## Versión publicada

**En Vercel está publicada la versión `v1.1.6`** (tag `v1.1.6`): la entrega final corregida según
la devolución de la docente (INFORME.pdf y documento de recomendaciones del 08 y 09/12/2026).
**La versión que debe evaluarse es la `v1.1.6`.** Existe un tag nuevo, y no se movió ninguno anterior,
porque `entrega-final` ya fue evaluado y no se reescribe: conserva, sin moverse, la versión
entregada originalmente. `entrega-final-v2` y `v1.1.0` a `v1.1.5` son tandas intermedias, también sin
moverse. La `v1.1.6` suma, sobre la `v1.1.4`, la revisión visual contra las maquetas del informe (inicio, ficha
pública, panel, avistamientos, errores y alta), el sistema visual aplicado a toda la app, la reparación de
los íconos de 192 px y de Apple, la actualización de la app instalada al volver al frente y la validación en
la base de las restricciones pendientes. La `v1.1.5` queda como tanda intermedia, sin moverse. Las correcciones, con lo aplicado, las ideas elegidas y lo que no
se aplicó, están en [`docs/Informe_Final_v1.1.md`](docs/Informe_Final_v1.1.md).

**Documentación:** el código de la `v1.1.6` no cambió después del tag; en `master` se actualizaron
solo los PDFs de `docs/` (el Informe Final con su sección de correcciones y los anexos G y J), que son los
últimos. Índice en [`docs/LEEME.md`](docs/LEEME.md).

**Sobre los tags de los sprints:** `sprint-1-entrega` a `sprint-4-entrega` marcan el cierre
documental de cada sprint, no el momento en que se escribió el código: casi todo el código de los
sprints 1 a 4 se escribió entre el 07/09 y el 21/09 y los tags se pusieron al entregar cada
documento (el Backlog v5 lo reconoce). `sprint-5-entrega` es el cierre del backlog (18/11/2026).

## Estado de la entrega original (tag `entrega-final`)

Sprints 1 a 5 completos y backlog cerrado: de las 63 historias, **39
terminadas**, **2 opcionales** (TRA07 y ADM03, para seguir si hay
tiempo) y **22 descartadas o retiradas con justificación**. El detalle de
cada decisión, con su commit y cómo se probó, está en
[`TRAZABILIDAD.md`](TRAZABILIDAD.md).

Lo principal:

- **Quien encuentra la mascota:** ficha pública por QR sin instalar ni
  registrarse; aviso "La vi acá" con GPS, punto en el mapa o descripción
  del lugar; botones de llamar y WhatsApp que no muestran el número y solo
  aparecen si la mascota está perdida.
- **Dueño:** alta de mascota con foto (la IA verifica la foto y sugiere los
  datos), QR automático, marcar como perdida, notificaciones push, mapa de
  avisos, "Compartir la búsqueda" con afiche, modo paseo, reemplazar el
  código QR, agradecer a quien ayudó, recuperar la contraseña, ingresar con Google y eliminar la
  propia cuenta.
- **Detección automática:** un escaneo lejos de casa abre una posible
  pérdida y avisa al dueño; si no responde en el plazo que eligió, pasa
  sola a perdida.
- **Administración:** cuentas y estadísticas (Recharts).
- **Privacidad y seguridad:** el domicilio se guarda solo como coordenada
  y nunca se expone; permisos controlados por la base (RLS y privilegios
  por columna); bajas lógicas garantizadas por la base; política de
  privacidad (Ley 25.326) y consentimiento; encabezados de seguridad (CSP).

## Arquitectura

```
Celular (PWA React + Vite)  ──►  Supabase
   │  ficha pública sin cuenta        ├─ PostgreSQL: 9 tablas, RLS, funciones y triggers
   │  panel del dueño                 ├─ Auth: cuentas de dueño y administrador
   │  panel de administración         ├─ Storage: fotos de mascotas
   │                                  └─ Edge Functions: verificación de fotos (IA), avisos push
   └─► Vercel: hosting, vista previa para redes (api/og.js) y tarea diaria anti-pausa
```

Las reglas importantes viven en la base y no en la pantalla: la ficha pública
solo se sirve por la función `ficha_publica()`, el domicilio nunca se expone,
el rol de una cuenta no lo elige el navegador y las bajas son lógicas (ningún
rol del navegador puede borrar casos, avisos ni escaneos).

## Estructura del repositorio

| Carpeta | Contenido |
|---|---|
| `src/` | La aplicación: `pages/` (pantallas), `components/` y `lib/` |
| `api/` | Funciones de Vercel (vista previa en redes, tarea anti-pausa) |
| `supabase/` | `esquema/` (foto completa de la base), `migrations/` y `functions/` (Edge Functions) |
| `tests/` | `unit/` y `e2e/` (ver `tests/README.md`) |
| `docs/` | Documentos de la entrega; el índice es `docs/LEEME.md` |

## Limitaciones conocidas

- `Panel.jsx` (653 líneas), `AltaMascota.jsx` (619) y `index.css` (1.595) son
  archivos grandes que convendría dividir en componentes y hojas de estilo más chicos.
  En `Panel.jsx` y `MapaAvistamientos.jsx` la carga inicial de datos usa una función que
  también llaman las acciones de la pantalla; por eso la regla de lint `set-state-in-effect`
  se desactiva en esa línea, con su comentario (`npm run lint` pasa sin errores).
- Las notificaciones push se probaron en un solo teléfono; falta probarlas en la
  otra plataforma (Android o iPhone).
- Los correos de la app (confirmación de cuenta y recuperación de contraseña) salen
  de un Gmail propio configurado como SMTP en Supabase y con las plantillas traducidas
  al español (2026-12-09). Gmail tiene su propio tope diario de envíos; además se puede
  ingresar con Google, que no usa correo.
- Integración continua: GitHub Actions corre `npm run lint` y `npm test` en cada
  push y pull request (`.github/workflows/ci.yml`). Las pruebas de punta a punta
  (`npm run test:e2e`) se siguen corriendo a mano porque usan la base real.
- Historias opcionales sin hacer: TRA07 (foto en el aviso) y ADM03 (moderar fichas).

## Stack

React + Vite (PWA con vite-plugin-pwa), Supabase (PostgreSQL, Auth,
Storage, Edge Functions, pg_cron), Leaflet + OpenStreetMap, Web Push,
Claude (Haiku) para verificar fotos, Vercel.

## Costos

Hosting, base de datos, correo y notificaciones usan planes gratuitos. **La
excepción es la IA**: la API de Anthropic se paga por uso, con crédito cargado
por adelantado, y el README ya no dice "sin servicios pagos".

- **Costo por foto:** aproximadamente US$ 0,003 a 0,006 con Haiku 4.5.
- **Tope de gasto:** en la consola de Anthropic hay un límite mensual de
  **US$ 5, sin recarga automática**. No existe un tope total en el código: se
  controla ahí.
- **Límite por cuenta:** hasta **15 clasificaciones por hora** y por cuenta
  (tabla `uso_ia`, compartida por `sugerir-ficha` y `subir-foto`). Era 30 hasta el
  2026-12-09; 15 alcanza de sobra para cargar y corregir las fotos de un par de
  mascotas y reduce el daño si una sola cuenta abusa. Pasado el límite, las dos
  funciones responden 429 con un mensaje para la persona.
- **Qué pasa cuando se corta el crédito o falla la API:** la verificación se
  apaga sin romper la app. Si falla `sugerir-ficha`, la persona sigue sin
  sugerencias; si falla `subir-foto` por timeout, error 5xx, falta de crédito o
  límite de la API, **la foto se guarda igual como `sin_verificar`** (la regla del
  proyecto es que la app siga funcionando si la IA no responde). La excepción
  (S5, desde 2026-12-09): si la API contesta 400 por la imagen en sí (rota o armada
  para saltear la verificación) y no por crédito, la foto **no se guarda**.
- **Cómo se entera el administrador (desde el 2026-12-09):** cada fallo de la IA
  queda registrado en la tabla `ia_fallos` (se limpia a los 90 días) y
  `/admin/estadisticas` muestra dos contadores: *Fotos sin verificar por la IA
  (30 días)* y *Fallos de la IA (7 días)*. Si el segundo sube y no hay uso real,
  la IA dejó de responder: revisar el crédito en la consola de Anthropic.

## Instalación

```bash
npm install
npm run dev
```

Para el build de producción:

```bash
npm run build
npm run preview
```

## Variables de entorno

Van en un archivo `.env.local` en la raíz (nunca se commitea; `.env.example` es la plantilla):

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

La clave de la API de Claude (`ANTHROPIC_API_KEY`) **no** es una
variable de este archivo: vive únicamente como secreto de Supabase,
porque la usa una Edge Function, nunca el frontend.

## Pruebas

```bash
npm test                                   # 56 unitarias, sin red, ~6 s
PRUEBAS_EN_PRODUCCION=si npm run test:e2e  # 21 de punta a punta (~30 min)
```

Las de punta a punta corren contra la base real con cuentas temporales que
se borran solas; por eso piden la variable. Detalle en
[`tests/README.md`](tests/README.md).

## Base de datos

El esquema completo (tablas, funciones, triggers, políticas, permisos) está
en [`supabase/esquema/esquema.sql`](supabase/esquema/esquema.sql) y se
regenera con `npm run esquema:exportar`; los cambios, en
`supabase/migrations/`.

## Documentación

Los documentos de la entrega (Historias de Usuario, Diseño de Base de
Datos, Modelo de Datos, Product Backlog / Sprint Board y User Story
Mapping, más el Plan de Pruebas y la entrega del Sprint 5) están en
[`docs/`](docs/); las versiones vigentes se listan en
[`docs/LEEME.md`](docs/LEEME.md). El detalle de decisiones, qué se
construyó y qué se descartó y por qué está en `TRAZABILIDAD.md`; el
contexto completo del proyecto y el estado de cada sprint, en
`CLAUDE.md`.
