# Huella Blanca — Contexto completo del proyecto

Trabajá siempre en español: nombres de variables, textos de la interfaz,
comentarios y mensajes de commit.

---

## 1. Qué es el proyecto

PWA (aplicación web instalable) de identificación y recuperación de
mascotas. Es un proyecto académico de la UNPA, Caleta Olivia, Argentina.

Funcionamiento: la mascota lleva en el collar una placa con un código QR.
Quien la encuentra escanea el QR con la cámara del teléfono, ve la ficha
del animal y puede avisar dónde lo vio, **sin instalar nada y sin
registrarse**. La aplicación instalable es para el dueño, que recibe los
avisos y gestiona la búsqueda.

El nombre viene de la perra del autor del proyecto.

---

## 2. Decisiones de diseño que NO se cambian

Estas decisiones están documentadas y defendidas ante la cátedra. Si una
propuesta las contradice, hay que descartarla:

- **Quien encuentra la mascota nunca instala ni se registra.** Esta es la
  razón de que sea una PWA y no una app nativa. Cualquier función que
  obligue a registrarse antes de avisar está mal.
- **El domicilio se guarda solo como coordenada y jamás se expone.** La
  ficha pública se sirve exclusivamente por la función `ficha_publica()`;
  nunca con un SELECT directo a `mascotas` desde el navegador.
  Única excepción: el administrador (`rol = 'admin'`) ve la coordenada y el
  teléfono en `/admin/cuentas`, mediante funciones que verifican el rol dentro
  de la base. Ver `TRAZABILIDAD.md`, entrada del 2026-11-11.
- **La ficha pública no muestra teléfono ni dirección del dueño.** El
  contacto se hace mediante un botón (`tel:`/`wa.me:`) que nunca
  renderiza el número como texto en pantalla. Ese número sí viaja
  dentro del `href` del botón — es inevitable, esos esquemas necesitan
  el dato real para que el teléfono pueda llamar o abrir WhatsApp — pero
  `ficha_publica()` solo lo incluye en el JSON cuando el caso está en
  `perdida` (confirmado por el dueño o pasado solo a `perdida` por falta de
  respuesta), nunca en un escaneo normal ni con una `posible_perdida`: esa la
  puede abrir cualquiera que tenga el código de la placa (desde el
  2026-12-08; antes alcanzaba con un caso abierto de cualquiera de los dos
  tipos). Ver `TRAZABILIDAD.md`, entradas del 2026-09-19 y 2026-12-08.
- **Detección automática de pérdida:** si un escaneo ocurre fuera del
  `radio_metros` configurado para el domicilio, y el modo paseo no está
  activo, se abre un caso en estado `posible_perdida` y se avisa al dueño
  para que confirme o descarte. El collar **no tiene GPS**: la detección
  sucede únicamente cuando alguien escanea.
- **No hay dinero ni recompensas publicadas.** El modelo es de
  *reconocimiento*: queda registrado quién ayudó y el dueño puede
  agradecerle (mensaje y foto al cerrar el caso). El sistema no maneja
  dinero y quien ayuda no paga ni cobra. Nunca mostrar montos ni
  recompensas económicas en la ficha. (El circuito de comercios
  adheridos y placas grabadas que existió durante el Sprint 4 se
  retiró del alcance — ver `TRAZABILIDAD.md`, entrada del
  2026-09-18 — por depender de acuerdos con terceros declarados fuera
  del proyecto desde el documento de Historias de Usuario.)
- **Las bajas en este sistema son lógicas, nunca físicas.** Las
  mascotas se desactivan (columna `activa`), no se borran; los avisos,
  casos y escaneos nunca se eliminan, porque son el historial que
  necesita el módulo de analítica (DAT).
  Única excepción: una cuenta eliminada desde `/admin/cuentas` se borra al
  instante y por completo, con sus mascotas, fotos, casos y escaneos, sin dejar
  ningún dato (la persona lo pidió o incumplió las normas). No hay papelera ni
  forma de deshacerlo; la pantalla pide confirmación. Ver `TRAZABILIDAD.md`,
  entrada del 2026-11-16.
- **Los códigos de placa son aleatorios, no correlativos**, para que las
  fichas no puedan enumerarse probando valores consecutivos.
- **Si el GPS falla o el permiso es denegado, se puede marcar el lugar a
  mano** sobre el mapa o escribir una referencia (historia TRA11). El
  aviso nunca debe depender de un permiso concedido.
- **La IA sugiere, la persona confirma.** Ninguna sugerencia se guarda de
  forma automática. La app debe seguir funcionando si el servicio de IA
  no responde.
- **El sistema contempla perros y gatos** (campo `especie`), no solo
  perros.

---

## 3. Stack tecnológico

Ya instalado y funcionando:
- React + Vite
- react-router-dom
- @supabase/supabase-js
- qrcode.react
- Leaflet + react-leaflet + OpenStreetMap (mapas; **no** Google Maps,
  que exige tarjeta). Sin `StrictMode` en `main.jsx`: el doble montaje
  de React en desarrollo choca con la inicialización de Leaflet.
- vite-plugin-pwa — la app es instalable (manifest + service worker
  autogenerados). El service worker solo se activa en el build de
  producción (`npm run build && npm run preview`), no en `npm run dev`.
  Después de cambiar algo en `public/` (íconos, favicon) hay que
  reconstruir para verlo: `dist/` copia esos archivos al momento del
  build, no los sirve en vivo desde `public/`. **Desde el 2026-11-18 el
  service worker lo registra la app** (`src/lib/serviceWorker.js`,
  `injectRegister: false`) y no en la ficha pública (`/m/…`, `/ejemplo`):
  al registrarse descarga la app entera en segundo plano, y quien solo
  escanea un collar no la necesita. Se registra en cualquier otra pantalla.
- **Carga por partes** (desde el 2026-11-18): cada pantalla se descarga
  recién al abrirla (`lazy` en `App.jsx`), y los mapas de la ficha pública
  (`src/components/MapasFicha.jsx`) solo cuando se muestran. Leaflet no está
  en la carga inicial: lo importa cada pantalla con mapa a través de
  `src/lib/leaflet-iconos.js` (que trae también su CSS). La ficha pasó de
  376 KB a 153 KB hasta verse, y de ~2,5 s a ~1,5 s en 4G lento.
- **Encabezados de seguridad** en `vercel.json` (desde el 2026-11-18):
  Content-Security-Policy (solo la app, Supabase y los mosaicos de
  OpenStreetMap), X-Content-Type-Options, Referrer-Policy (los sitios
  externos reciben el origen, no la ruta con el código de la placa),
  X-Frame-Options y Permissions-Policy (cámara y ubicación solo para la app).
  `vite preview` usa los mismos (los lee `vite.config.js`). **Si la app
  empieza a cargar algo de otro dominio, hay que sumarlo a la CSP**; la
  prueba `tests/e2e/encabezados.mjs` lo detecta.
- **Política de privacidad** (Ley 25.326, desde el 2026-11-18): `/privacidad`
  (`Privacidad.jsx`), enlazada desde el inicio, el login, el perfil y el
  formulario para avisar. Crear una cuenta exige aceptarla
  (`AceptoPrivacidad.jsx`, en `/registro` y en la cuenta opcional después
  de avisar); la fecha queda en `perfiles.privacidad_aceptada_en` (nula en
  las cuentas anteriores). Avisar nunca pide nada. **Si cambia lo que se
  guarda, quién lo ve o con qué servicio se comparte, hay que actualizar la
  política.**
- **Supabase no se pausa** (desde el 2026-11-18): el plan gratuito pausa el
  proyecto tras 7 días sin actividad. El cron gratuito de Vercel (`crons` en
  `vercel.json`) llama una vez por día a `api/mantener-activo.js`, que hace
  una lectura liviana (`ficha_publica` con un código inexistente).
- **Sin servicios pagos por ahora**: el dueño del proyecto decidió no pagar
  dominio, plan de Supabase ni SMTP (2026-11-18); la app es para mostrar el
  proyecto. El correo gratuito de Supabase tiene un tope bajo por hora: en
  una demo, no crear muchas cuentas seguidas.
- **Ingreso con Google** (desde el 2026-12-09): botón "Continuar con Google" en
  `/login` y `/registro` (`src/components/BotonGoogle.jsx`, `signInWithOAuth`). Es
  gratis y evita el límite de correos por hora. Solo para el dueño: quien encuentra
  una mascota sigue sin registrarse. Google informa nombre y email, nada más; el
  perfil se crea en `Panel.jsx` al primer ingreso y el consentimiento queda
  registrado (la política lo dice). Mientras la pantalla de consentimiento de Google
  esté en modo Prueba, solo entran los usuarios de prueba cargados ahí. El Client
  Secret vive solo en Supabase, nunca en el repositorio.
- jsqr — lectura de códigos QR desde la cámara dentro de la propia app
  (`/escanear`), pensado para hacer la demo sin depender del lector de
  QR nativo del celular.
- API de Claude, modelo Haiku (`claude-haiku-4-5-20251001`), llamada
  desde la Edge Function `sugerir-ficha` (IA01+IA02, ver sección 7).
  Nunca se llama a la API desde el navegador: la clave vive como
  secreto de Supabase (`ANTHROPIC_API_KEY`), nunca en `.env.local` ni
  en el código del frontend.
- Supabase CLI, instalada como devDependency del proyecto (`npm
  install supabase --save-dev`, se invoca con `npx supabase ...`) en
  vez de por Homebrew: evita depender de las Command Line Tools de
  Xcode para desplegar Edge Functions. No hace falta Docker para
  `supabase functions deploy` — solo para `supabase functions serve`
  en local, que no se usó.

- Recharts — gráficos de `/admin/estadisticas` (DAT05).
- Web Push (API estándar del navegador, firmado con VAPID desde la Edge
  Function `notificar` con `jsr:@negrel/webpush`). Sin servicio de
  terceros: el push lo entrega el navegador de cada dueño. Las claves
  VAPID viven en el secreto `VAPID_CLAVES`; la pública está en
  `src/lib/push.js`. El manejo en el service worker está en
  `public/sw-push.js`, sumado al SW generado con `importScripts`.
- pg_cron + pg_net + Vault (extensiones de Supabase): el trigger de
  `notificaciones` llama a la Edge Function con `pg_net` usando un secreto
  guardado en Vault (`notificar_secret`); `pg_cron` corre
  `escalar_casos_sin_respuesta()` cada 15 minutos y, una vez por día,
  `minimizar_datos_antiguos()`: a los 30 días la ubicación de los escaneos se
  redondea a ~1 km y el contacto de quien avisó en un caso ya cerrado se borra
  (no se elimina ninguna fila, sigue valiendo la baja lógica).

Pendiente de incorporar: nada por ahora.

Infraestructura:
- Supabase (PostgreSQL + Auth + Storage + Edge Functions)
- Vercel: publicado en https://huella-blanca.vercel.app, conectado al
  repositorio de GitHub (deploy automático en cada push a `master`)
- GitHub: `Williamrxzz/huella-blanca` (privado)

Sin librerías de UI por ahora: los estilos son CSS propio en
`src/index.css`. No agregar Tailwind ni shadcn/ui sin consultar.

**Interfaz que se explica sola (desde el 2026-11-18):** componentes
compartidos en `src/components/`: `Cargando` (indicador y una frase que dice
qué se busca), `EstadoVacio` (qué significa que no haya nada y qué hacer),
`SinFoto` (huella en vez del texto) y `SelectorFoto` (botón "Elegir foto" /
"Cambiar foto" con vista previa, en vez del control del navegador). En el
formulario de mascota la foto va primero (la IA completa el resto), cada
campo tiene etiqueta visible y las opciones son cortas; el radio de aviso se
elige entre opciones con significado ("Una cuadra (100 m)"…).

**Sistema de botones (desde el 2026-11-17, ver `TRAZABILIDAD.md`):** tres
niveles de énfasis, como Material 3. `.boton` primario (relleno, uno por
pantalla), `.boton.secundario` tonal (fondo suave) y `.boton.terciario` solo
texto (cancelar, cerrar sesión). Dentro de una tarjeta, `.boton-accion` en
grilla de 2 columnas con ícono de `lucide-react`; `.alerta` para la acción
destacada (marcar como perdida) y `.peligro` para lo destructivo, que va
como texto a lo ancho y nunca compite. Mínimo táctil 44 px en todo. El
"volver" va en la cabecera (`<Encabezado volver="/ruta" />`), no como botón
al pie. Íconos: `lucide-react`, nunca emojis.

---

## 4. Entorno de trabajo

- MacBook Air con chip Apple M3, macOS.
- Carpeta del proyecto: `/Users/williamr/huella-blanca`
- Node y npm instalados vía Homebrew. Git 2.39.3 (el de Apple).
- El servidor de desarrollo se levanta con `npm run dev` y queda
  corriendo en `http://localhost:5173`.
- Las credenciales están en `.env.local`, en la raíz del proyecto, con
  las variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`. Ese
  archivo está en `.gitignore` y **no debe subirse ni imprimirse en
  pantalla**. Después de modificarlo hay que reiniciar Vite.

Estructura actual (resumida):

```
huella-blanca/
├── index.html, package.json, vite.config.js, vercel.json, eslint.config.js
├── .env.local            (credenciales, ignorado por git)
├── README.md             (entrada al proyecto)
├── CLAUDE.md             (este documento)
├── TRAZABILIDAD.md       (registro de decisiones, con commit y prueba)
├── api/                  (funciones de Vercel: og.js, mantener-activo.js)
├── docs/                 (documentos de la entrega; índice en docs/LEEME.md)
├── public/               (íconos, favicon, sw-push.js)
├── src/
│   ├── main.jsx, App.jsx (rutas con carga por partes), index.css
│   ├── pages/            (15 pantallas: ficha pública, panel, alta de mascota,
│   │                      mapa de avisos, perfil, administración, login, etc.)
│   ├── components/       (Cargando, EstadoVacio, SelectorFoto, MapasFicha, etc.)
│   └── lib/              (supabase, teléfono, fotos, push, afiche, ubicación, etc.)
├── supabase/
│   ├── esquema/          (esquema.sql: foto completa de la base; exportar.mjs)
│   ├── migrations/       (cambios de la base, en orden)
│   └── functions/        (Edge Functions: sugerir-ficha, subir-foto, notificar,
│                          eliminar-cuenta; _shared con la lógica común)
└── tests/
    ├── unit/             (22 pruebas sin red)
    └── e2e/              (21 pruebas de punta a punta contra producción)
```

---

## 5. Base de datos (Supabase)

El proyecto en Supabase **ya está creado y poblado**. No hace falta
volver a ejecutar los scripts de esquema. La URL del proyecto es
`https://pgnxanjiswmytdocdhuw.supabase.co`.

### Tablas

`perfiles` — extiende `auth.users`. Campos: id (PK, referencia a
auth.users), nombre, telefono, rol ('usuario' | 'admin'), creado_en.
`telefono` va siempre en formato internacional E.164 (`+5492974123456`):
lo normaliza `src/lib/telefono.js` al guardar (saca el 0 y el 15, agrega
`+54 9`) y el check `perfiles_telefono_e164` rechaza cualquier otro
formato. Desde el 2026-11-17; antes se guardaba el texto tal cual y el
botón de contacto de la ficha llamaba a un número inexistente.

`mascotas` — id, dueno_id (FK a perfiles), nombre, especie ('perro' |
'gato' | 'otro'), sexo ('macho' | 'hembra', nullable — las mascotas
cargadas antes de este campo no lo tienen), raza, tamano ('pequeno' |
'mediano' | 'grande'), color, senas, caracter ('amigable' |
'temerosa' | 'no_acercarse'), foto_url, domicilio_lat, domicilio_lng,
radio_metros (por defecto 100; configurable por mascota en el alta y la
edición, campo "Radio de aviso (metros)", mínimo 100 y de a 100, sin tope
en la base), pausado_hasta (modo paseo: suspende
la detección automática mientras esté en el futuro; lo leen
`registrar_escaneo()` y `notificar_escaneo()`, y desde el 2026-11-18 el
dueño lo activa desde el panel con "Modo paseo", por 2 h a 1 semana: DUE11),
salud, visibilidad_senas y visibilidad_salud ('publico' |
'perdida' | 'privado', por defecto 'publico' y 'privado'; DUE05),
activa, creado_en.

`placas` — id, codigo (único, aleatorio), mascota_id (FK, puede ser
nulo), estado ('activa' | 'baja'; 'sin_asignar' se quitó del check el
2026-12-08), creado_en. Dar de baja la mascota da de baja su placa
(conserva `mascota_id` para el historial). Al cargar una mascota se genera y
vincula el código al instante (`generar_placa`, sin costo ni espera — la
fricción en el registro es el mayor riesgo del producto). Si eso falló,
el panel ofrece "Crear su código QR". Las placas por lote (generadas en
blanco por el administrador y activadas al escanearlas) se retiraron el
2026-11-17 (ADM01, ver sección 7): las 45 que había pasaron a `baja`.

`casos_perdida` — id, mascota_id, estado ('posible_perdida' | 'perdida'
| 'cerrada' | 'descartada'), origen ('manual' | 'automatico' | 'aviso': lo
abrió el dueño, un escaneo fuera del radio o el aviso de alguien),
motivo_cierre ('reencuentro' | 'falsa_alarma' | 'baja', desde 2026-12-08:
"Reencuentros" cuenta solo los primeros; el navegador no puede escribir
`estado = 'cerrada'`, solo `cerrar_caso()` y la baja de la mascota cierran), mensaje,
ultima_lat, ultima_lng, iniciado_en, cerrado_en, rescatista_id,
mensaje_agradecimiento, foto_reencuentro_url (estas dos últimas, para
REC02: el agradecimiento que el dueño deja al cerrar el caso).
Hay un índice único que impide dos casos abiertos para la misma mascota.

`escaneos` — id, placa_id, mascota_id, lat, lng, distancia_m,
ocurrido_en. Registra **todos** los escaneos, para las estadísticas.

`avistamientos` — id, mascota_id, caso_id, lat, lng, origen
('gps' | 'manual'), situacion ('conmigo' | 'la_vi_pasar'), mensaje,
foto_url, contacto, reportado_por (nulo si avisó alguien sin cuenta),
creado_en. Registra solo los avisos deliberados.

**Distinción importante:** `escaneos` guarda todos los escaneos de placa;
`avistamientos` guarda solo cuando la persona apretó el botón para
avisar. No mezclarlas.

`suscripciones_push` — id, perfil_id, endpoint (único), p256dh, auth,
navegador, creado_en, ultimo_envio_en. Un dispositivo del dueño que
aceptó recibir avisos. RLS: cada dueño maneja solo las suyas.

`notificaciones` — id, perfil_id, mascota_id, tipo ('posible_perdida' |
'escaneo' | 'avistamiento' | 'perdida_automatica'), titulo, cuerpo, url,
creado_en, enviada_en, resultado (jsonb). Historial y cola de los avisos
al dueño: las insertan solo los triggers de la base, la Edge Function
`notificar` las marca enviadas. Nunca se borran. El dueño lee las suyas.

`mascotas.horas_confirmacion` (1 a 168, por defecto 24): plazo para que
el dueño confirme o descarte una posible pérdida antes de que pase sola
a `perdida` (PER03). Se elige en el formulario de mascota.

### Seguridad

RLS está activo en las nueve tablas (las seis del circuito principal más
`suscripciones_push`, `notificaciones` y `uso_ia`). Las políticas hacen que cada dueño
acceda únicamente a sus mascotas, casos, escaneos y avistamientos.
Política agregada para el registro: `perfiles` permite `insert` a
`authenticated` cuando `auth.uid() = id`, para que un dueño recién
registrado pueda crear su propia fila. **El rol no lo elige nunca el
navegador** (desde el 2026-11-17, ver `TRAZABILIDAD.md`): `authenticated`
solo tiene privilegio de columna para escribir `id`, `nombre` y
`telefono` (insert) y `nombre`, `telefono` (update); `rol` toma el
default `'usuario'`, y el trigger `proteger_rol_perfil` lo vuelve a fijar
como respaldo. Un administrador se nombra solo desde el SQL Editor. El
frontend no manda `rol` en ningún insert. Políticas agregadas para PER01
y PER08: `casos_perdida` permite `insert` y `update` a `authenticated`
cuando la mascota del caso pertenece al dueño autenticado.

**Bajas lógicas garantizadas por la base** (desde el 2026-11-17, migración
`20261117000009_limpieza_permisos.sql`): el navegador (`anon`,
`authenticated`) no tiene `DELETE` sobre `perfiles`, `mascotas`, `placas`,
`casos_perdida`, `escaneos`, `avistamientos` ni `notificaciones`, y las
políticas del dueño en `mascotas` y `casos_perdida` son de leer, crear y
actualizar (antes eran `for all` y permitían borrar). Solo
`suscripciones_push` conserva `DELETE` (desactivar los avisos del
dispositivo). El borrado de cuentas del administrador usa la clave de
servicio desde la Edge Function `eliminar-cuenta`.

### Funciones (todas `security definer`)

Las públicas (`ficha_publica`, `registrar_escaneo`,
`registrar_avistamiento`, `distancia_metros`) las ejecuta `anon`; las que
necesitan cuenta, solo `authenticated` (verificado en la base desde el
2026-11-17; antes `anon` también podía llamarlas, aunque todas verifican la
sesión o el rol adentro). El detalle exacto está en
`supabase/esquema/esquema.sql`.

- `ficha_publica(p_codigo text)` → JSON con los datos visibles de la
  mascota. Nunca devuelve domicilio. Devuelve `contacto_tel`
  (`tel:+...`) y `contacto_whatsapp` (`https://wa.me/...`)
  **únicamente** cuando la mascota tiene un caso `perdida` y el dueño tiene
  teléfono cargado; en cualquier otro caso esos dos campos vienen en `null` —
  así el número no viaja al navegador en un escaneo normal ni con una
  sospecha sin confirmar (TRA05, S2). La última ubicación sale redondeada a
  3 decimales (~100 m, S3). Si el código no
  existe o la placa no tiene mascota (dada de baja, o de una cuenta
  eliminada), devuelve `{"encontrada": false}` sin más. Hasta el
  2026-11-17 una placa sin mascota respondía `sin_activar` e invitaba a
  "activarla", lo que permitía quedarse con la placa de un collar ajeno.
- `registrar_escaneo(p_codigo, p_lat, p_lng)` → **devuelve solo `{"ok": true}`**
  (desde el 2026-12-08: con la distancia exacta al domicilio, tres llamadas
  desde puntos distintos triangulaban la casa; la distancia queda guardada en
  `escaneos` y la lee el dueño en su notificación). Registra hasta 30
  escaneos por hora y por mascota. Registra el escaneo,
  con o sin ubicación. Si hay ubicación, calcula la distancia al
  domicilio y, si supera `radio_metros` y el modo paseo no está activo
  (`pausado_hasta` nulo o vencido), abre un caso en estado
  `posible_perdida`. Fuente verificada con `pg_get_functiondef` el
  2026-09-21. Desde el 2026-11-17, si quien escanea es el dueño con
  sesión iniciada, no registra nada ni abre caso (devuelve
  `{"ok": true, "propio": true}`): el dueño mirando su ficha no es alguien
  que la encontró.
- `registrar_avistamiento(p_codigo, p_lat, p_lng, p_origen, p_situacion,
  p_mensaje, p_contacto)` → registra el aviso; funciona con o sin cuenta.
  Acepta el aviso sin coordenadas (TRA11) siempre que traiga un texto que
  describa el lugar (si no, `{"ok": false, "motivo": "falta_lugar"}`); en
  ese caso no toca la última ubicación del caso (antes la pisaba con
  NULL). Desde el 2026-11-17.
- `distancia_metros(lat1, lng1, lat2, lng2)` → fórmula de Haversine.
- `generar_placa(p_mascota_id uuid)` → genera un código aleatorio de 8
  caracteres, crea la placa en estado `activa` vinculada a esa mascota y
  devuelve el código. Valida que la mascota sea del dueño autenticado y,
  desde el 2026-11-18, que no tenga ya una placa activa (`ya_tiene_placa`).
  Solo ejecutable por `authenticated` (no por `anon`).
- `reemplazar_placa(p_mascota_id uuid)` → DUE08 (2026-11-18): en una
  transacción da de baja la placa activa (conserva `mascota_id` para el
  historial; deja de mostrar la ficha) y crea una nueva. Devuelve
  `{"ok": true, "codigo", "anterior"}`. Solo `authenticated`. Una sola placa
  activa por mascota está garantizada por el índice único parcial
  `placas_una_activa_por_mascota`. Los códigos salen de
  `nuevo_codigo_placa()` (interna, con `gen_random_bytes`).
- `vincular_placa()` y `generar_lote_placas()`: **eliminadas** el
  2026-11-17 junto con el circuito de placas por lote (ADM01 retirada).
- `historial_colaboracion()` → JSON con los avisos dados y los
  reencuentros (con el mensaje/foto de agradecimiento del dueño, si
  los dejó) de la persona autenticada. Nunca devuelve domicilio ni
  coordenadas de la mascota. Solo `authenticated`.
- `colaboradores_del_caso(p_caso_id uuid)` → solo para el dueño del
  caso: quienes avisaron con cuenta (primer nombre, cuántos avisos, si
  dijeron "Está conmigo"). Solo `authenticated`.
- `cerrar_caso(p_caso_id, p_rescatista_id, p_mensaje, p_foto_url)` →
  cierra el caso con el agradecimiento; el rescatista tiene que haber
  avisado en ese caso. El navegador ya no puede escribir `rescatista_id`
  (solo tiene permiso sobre las columnas que usa el panel). Solo
  `authenticated`.
- `reclamar_avistamiento(p_avistamiento_id uuid)` → asocia a la cuenta
  recién creada un aviso que se había hecho sin sesión (TRA09/REC09),
  dentro de una ventana de 7 días (era 1 hora hasta el 2026-11-17: quien
  confirmaba el email al día siguiente perdía el reconocimiento). Devuelve
  el nombre de la mascota. Se llama desde `Panel.jsx` al primer ingreso
  logueado, leyendo el id guardado en `localStorage`, y el panel confirma
  "Tu aviso sobre {nombre} quedó registrado"; si falla la conexión, el id
  queda para el próximo ingreso. Solo `authenticated`.

Desde el frontend se llaman con `supabase.rpc('nombre', { parametros })`.

### Datos de prueba cargados

- Cuenta del dueño del proyecto (administradora), creada el 2026-12-09 con
  "Continuar con Google". Reemplazó a la cuenta de pruebas original (UID
  `8fbf2316-…`, borrada ese día después de pasar a la nueva sus mascotas, avisos,
  notificaciones y dispositivos push; las fotos siguen en la carpeta de Storage de
  la cuenta vieja). Ver `TRAZABILIDAD.md`, entrada del 2026-12-09.
- Mascota "Blanca": perro, hembra, mestiza, mediano, negra con pecho
  blanco, temerosa, domicilio en Caleta Olivia, radio de 100 metros y 24 h
  para confirmar una posible pérdida (verificado contra la base el
  2026-11-18; antes este documento decía "amigable" y "1000 metros"). La
  coordenada del domicilio no se escribe acá: el repositorio es público y el
  domicilio nunca se expone (sección 2).
- Placa `C30A45A9` vinculada a esa mascota y en estado activa.
- Mascota "Doggie" (perro, placa `B3B07800`), la única otra mascota
  que queda cargada. Desde la limpieza del 2026-11-04 son las dos
  únicas mascotas en producción. Las 45 placas `sin_asignar` del
  inventario por lote pasaron a `baja` el 2026-11-17.

Para probar: `http://localhost:5173/m/C30A45A9` (ojo: es la ficha real
de Blanca y cada visita sin sesión cuenta como escaneo). Para mostrar la
app sin tocar datos reales está `/ejemplo` ("Ver un ejemplo de ficha" en
el inicio): la misma pantalla con datos fijos de `src/lib/fichaEjemplo.js`,
sin pedidos a la base, sin teléfono y con el aviso simulado. Hasta el
2026-11-17 ese enlace llevaba a la ficha real de Blanca.

---

## 6. Contexto académico

La cátedra ofrecía dos propuestas (Stand para Evento, Exploradores del
Museo). Este proyecto es una propuesta alternativa aprobada, presentada
con el mismo formato y nivel de detalle.

El sistema cubre los cinco componentes que exige la cátedra:
1. App móvil → la PWA en React
2. Panel web de administración → la misma app, con acceso por rol
3. API/backend → Supabase (API REST automática + Edge Functions)
4. Base de datos → PostgreSQL
5. Módulo de analítica → función SQL `admin_estadisticas()` mostrada con Recharts en `/admin/estadisticas` (primera versión hecha el 2026-11-16, ver `TRAZABILIDAD.md`)

### Documentos ya entregados

Los archivos de la entrega viven en `docs/`. Desde el 2026-11-20 están las
**versiones vigentes**, actualizadas al cierre del backlog (índice en
`docs/LEEME.md`):
`Historias_de_Usuario_HuellaBlanca_v5.pdf`,
`User_Story_Mapping_HuellaBlanca_v4.pdf`,
`Product_Backlog_Sprint_Board_v5.pdf`,
`Plan_de_Pruebas_HuellaBlanca_v3.pdf`,
`Diseno_Base_Datos_HuellaBlanca_v4.pdf`,
`Modelo_datos_HuellaBlanca_v3.pdf` y
`Sprint5_Entrega_HuellaBlanca_final.pdf`.
Las versiones de septiembre (Historias v4, Mapping v3, Backlog v3, Diseño de
base v3, Modelo v2 y el plan de pruebas en Markdown) se quitaron de la carpeta
para que no se confundan; siguen en el historial de git (por ejemplo,
`git show ae275b2:docs/Historias_de_Usuario_Huella_Blanca_v4.pdf`).

1. **Historias de Usuario** — 63 historias en siete bloques, con
   prioridad Alta, Media o Baja. Prefijos: DUE (dueño), PER (pérdida y
   reencuentro), TRA (transeúnte o rescatista), REC (reconocimiento),
   ADM (administración), COM (comercio adherido), IA (inteligencia
   artificial), DAT (datos y analítica).
2. **Resumen de tecnología a utilizar** — con la plantilla de la cátedra.
3. **Tecnologías del proyecto** — referencia extendida, con la
   justificación de cada herramienta y las alternativas descartadas.
4. **User Story Mapping** — método de Jeff Patton: ocho actividades como
   columna vertebral, tres versiones y cinco sprints de dos semanas.

### MVP (Versión 1) — 14 historias

DUE01, DUE02, DUE03, DUE04, TRA01, TRA02, TRA04, TRA11, PER01, PER04,
PER05, PER08, ADM01, DAT01.

Criterio: el recorrido mínimo completo para que una mascota perdida
vuelva a su casa. Quedan deliberadamente **fuera** del MVP la detección
automática, los agradecimientos y las funciones de IA, aunque sean lo
más llamativo del proyecto.

### Sprints

- **Sprint 1** — Base y ficha pública: DUE01, DUE02, DUE03, DUE04,
  TRA01, TRA02, ADM01, DAT01.
- **Sprint 2** — Aviso y seguimiento: TRA04, TRA11, PER01, PER04, PER05,
  PER08.
- **Sprint 3** — Detección automática y contacto.
- **Sprint 4** — Reconocimiento, comercios e IA.
- **Sprint 5** — Mejoras y analítica.

Gestión de tareas en Trello: tablero "Huella Blanca – Historias de
Usuario", con siete listas, una por bloque.

---

## 7. Estado actual

### Terminado

- Esquema, políticas de seguridad y funciones ejecutados en Supabase.
- Datos de prueba cargados y verificados.
- `src/lib/supabase.js` — cliente configurado.
- `src/App.jsx` — rutas `/`, `/placas`, `/login`, `/registro`,
  `/panel`, `/mascotas/nueva`, `/mascotas/:id/editar`,
  `/mascotas/:id/mapa`, `/escanear`, `/m/:codigo`. El inicio (`Inicio`)
  revisa si hay sesión de dueño activa y, si la hay, redirige directo
  a `/panel` en vez de mostrar la pantalla de bienvenida — esa
  pantalla es solo para quien todavía no inició sesión.
- `src/pages/Escanear.jsx` (`/escanear`) — lector de QR por cámara
  (`jsqr`) pensado solo para la demo en vivo: si el código leído
  apunta a esta misma app navega con el router. Si es un link `http(s)`
  de otro sitio, lo muestra y pide confirmación ("Abrir de todos
  modos"); cualquier otro esquema (`javascript:`, `data:`...) se
  rechaza. La decisión está en `src/lib/codigoQR.js` (desde el
  2026-11-17; antes navegaba a cualquier cosa que dijera el QR).
- `src/pages/FichaPublica.jsx` — muestra la ficha al escanear, con un
  saludo que usa el nombre de la mascota ("¡Hola! Soy {nombre}") para
  que quien la encuentra la llame así y se acerque con más confianza.
  Si hay un caso abierto, muestra una alerta corta distinta según el
  estado: roja y con un indicador que pulsa si el dueño ya confirmó la
  pérdida, ámbar si es una sospecha automática todavía sin confirmar
  (el título de esa alerta se mantiene deliberadamente breve para no
  restarle atención al resto de la ficha). Si el caso pasó solo a
  `perdida` por falta de respuesta (`casos_perdida.escalado_en`,
  `perdida_automatica` en `ficha_publica()`), la alerta roja dice que la
  familia todavía no respondió, no que confirmó (desde el 2026-11-17).
  Al cargar, llama **siempre**
  a `registrar_escaneo` (TRA04, DAT01), tenga o no ubicación: si el
  navegador ya tenía el permiso concedido de antes, la manda; si no,
  la manda en `null` y queda igual el registro de fecha y hora. Nunca
  se le pide permiso a quien solo está mirando la ficha, eso sería
  fricción innecesaria — la corrección del 2026-09-19 solo cambió que
  la ausencia de permiso ya no significa "no registrar nada".
  Muestra también (**TRA08**) una recomendación de trato según el
  campo `caracter` (amigable / temerosa / no acercarse), y (**TRA05**)
  un botón de contacto al dueño (llamada o WhatsApp armados con
  `tel:`/`wa.me:`) que **nunca muestra el número en pantalla** y que
  solo aparece si la mascota está efectivamente perdida o con sospecha
  de pérdida — no en cada escaneo normal, por privacidad. Si hay
  `ultima_lat`/`ultima_lng` cargados (**PER07**), muestra un subtítulo
  ("Última ubicación donde se encontraba {nombre}") y un mapa con una
  zona aproximada de 100 m en lugar de un punto exacto, para no revelar
  el domicilio del dueño. El mensaje que el dueño deja al reportar la
  pérdida (`mensaje_perdida`) se muestra dentro de la alerta como
  "Mensaje de su familia" (hasta el 2026-11-17 se pedía y no se mostraba
  en ningún lado). Además muestra el botón "La vi acá" (TRA11):
  pide ubicación con `navigator.geolocation` (con límite propio de 8 s,
  porque algunos navegadores no respetan el timeout de la API si el
  permiso de Localización del sistema operativo está desactivado) y,
  la tenga o no, siempre muestra un mapa de Leaflet para marcar o
  corregir el punto exacto tocándolo — si no hay ubicación automática,
  el mapa arranca centrado en Caleta Olivia. Si no hay punto marcado, el
  aviso se puede enviar igual describiendo el lugar en el texto (el campo
  cambia a "¿Dónde la viste?"); sin punto y sin texto, explica qué falta.
  Llama a
  `registrar_avistamiento`, que ya venía con los dos radio buttons de
  situación, "La vi pasar" / "Está conmigo" (**TRA06**, ya estaba
  hecho). Probado con y sin permiso concedido.
  Después de enviar el aviso (**TRA09** / **REC09**), ofrece — sin
  obligar — crear una cuenta para que la ayuda quede registrada; el
  aviso ya quedó guardado antes de mostrar esta oferta. Si Supabase
  exige confirmar el email, todavía no hay sesión en ese momento: el
  `avistamiento_id` se guarda en `localStorage` (`avisoPendienteId`) y
  se reclama con `reclamar_avistamiento` (ventana de 7 días) apenas la
  persona entra logueada al panel.
- `src/pages/GeneradorQR.jsx` — genera y descarga el QR de una placa,
  apuntando siempre al dominio desde el que se sirve la app
  (`window.location.origin`).
- `src/pages/Login.jsx` — login del dueño con email y contraseña, con
  enlace a `/registro` y a "¿Olvidaste tu contraseña?".
- **Recuperar la contraseña** (desde el 2026-11-17): `/recuperar`
  (`Recuperar.jsx`) pide el email y llama a `resetPasswordForEmail`; responde
  igual exista o no la cuenta. El enlace del email abre `/restablecer`
  (`Restablecer.jsx`), que pide la contraseña nueva dos veces y la guarda con
  `updateUser`; si el enlace venció, ofrece pedir otro. En producción
  Supabase devuelve directo a `/restablecer`; desde `localhost` (que no está
  entre las URLs permitidas) vuelve al inicio del Site URL.
  `src/lib/desvioRecuperacion.js`, importado primero en `main.jsx`, manda a
  `/restablecer` cualquier dirección con token de recuperación, así que
  funciona en los dos casos. El email lo manda el servicio
  de Supabase con su plantilla por defecto (en inglés; se traduce en el panel
  de Supabase, Authentication → Email Templates) y con su límite de envíos
  por hora.
- `src/pages/Registro.jsx` (`/registro`) — alta de cuenta de dueño
  (nombre, email, contraseña) para el prototipo: `supabase.auth.signUp`
  y, si Supabase entrega sesión al instante, inserta la fila en
  `perfiles`; si el proyecto pide confirmar el email primero, avisa en
  pantalla en vez de fallar. Necesita la política de RLS que permite a
  cada dueño insertar su propia fila en `perfiles`
  (`auth.uid() = id`), ya aplicada en Supabase.
  **Ojo:** en ese segundo caso (confirmación pendiente) la fila de
  `perfiles` queda sin crear en el momento del `signUp`, porque
  todavía no hay sesión para cumplir esa política — se detectó al
  probar TRA09 en vivo (`mascotas.dueno_id` u otra FK a `perfiles`
  fallaría igual si se usara antes de pasar por el panel una vez). El
  parche está en `Panel.jsx`, que crea el perfil faltante al detectar
  la primera sesión activa, usando el nombre guardado en
  `user_metadata` desde el `signUp`.
- `src/pages/Panel.jsx` — lista **todas** las mascotas activas del
  dueño logueado sin límite (**DUE06**, ya estaba hecho: no hay
  `.limit()` en la consulta) — foto, nombre, especie/raza y el código
  de placa si ya tiene una activa. Si una mascota quedó sin código
  (falló al crearla), ofrece "Crear su código QR" (`generar_placa`).
  Desde el 2026-11-18 cada mascota muestra a la vista solo lo del día a
  día ("Se perdió" o "Compartir búsqueda", "Avisos", "Código QR") y el
  resto en la hoja **"Más"**, con una línea que explica cada opción:
  "Editar datos", "Modo paseo" (DUE11: pausa la detección automática por
  el tiempo elegido; la tarjeta muestra "De paseo hasta…"; no se ofrece
  con un caso abierto), "Reemplazar código QR" (DUE08: con confirmación,
  el código viejo deja de funcionar) y "Eliminar mascota".
  Cada mascota tiene enlaces para editar, ver el mapa de avistamientos,
  y eliminar (borrado lógico). Desde el 2026-11-18, dar de baja una
  mascota cierra su caso de pérdida abierto en la misma operación (trigger
  `mascotas_baja_cierra_caso` en la base). Además (**PER01**) un botón que cambia
  según el caso abierto que tenga esa mascota: "Marcar como perdida" si
  no hay ninguno, o "Confirmar pérdida" si ya existe uno en
  `posible_perdida` por detección automática (lo actualiza a `perdida`
  en vez de crear otro, respetando el índice único de casos abiertos).
  Ambos abren (**PER07**) un formulario modal con un mapa para marcar
  opcionalmente dónde se la vio por última vez y un mensaje opcional
  para quien la encuentre, antes de guardar el caso con
  `estado: 'perdida'`. El texto "Perdida — buscando" se muestra si ya
  está confirmada. Junto a "Confirmar pérdida", si el caso
  `posible_perdida` es de `origen: 'automatico'`, aparece también
  (**PER03**) el botón "No, está conmigo": pone el caso en
  `estado: 'descartada'` con `cerrado_en: now()`. Hacía falta porque el
  índice único impide un caso nuevo mientras uno viejo siga abierto —
  sin esto, una falsa alarma automática quedaba trabada para siempre.
  Al detectar sesión activa, si todavía no existe la fila en `perfiles`
  del usuario (registro hecho con confirmación de email pendiente, ver
  más abajo) la crea antes de seguir, y reclama cualquier aviso
  pendiente guardado en `localStorage` por TRA09.
- `src/pages/AltaMascota.jsx` — alta **y edición** de mascota (mismo
  formulario; `/mascotas/nueva` crea, `/mascotas/:id/editar` corrige):
  nombre, especie, sexo (obligatorio), raza, tamaño, color, señas,
  carácter, foto (a Storage, bucket `fotos-mascotas`), domicilio
  elegido tocando un mapa de Leaflet (con círculo mostrando el
  `radio_metros`, por defecto 100 m — una cuadra, para que la detección
  automática se dispare cerca y la zona de búsqueda sea manejable) o
  con el botón de ubicación actual. Al crear, genera y vincula la placa
  al instante (`generar_placa`) y lleva directo a descargar el QR; al
  editar, solo actualiza los datos (no toca la placa).
- `src/pages/MapaAvistamientos.jsx` (`/mascotas/:id/mapa`) — mapa de
  Leaflet con el domicilio, el círculo de radio (con leyenda explicando
  qué es, para no confundir) y un marcador por cada avistamiento con
  ubicación, mostrando también el contacto que dejó quien avisó
  (**PER06**, ya estaba hecho: `{a.contacto}` en el popup y en la
  lista); los avisos sin ubicación exacta se listan aparte. Si la
  mascota tiene un caso abierto, muestra la alerta correspondiente y
  (**PER08**) el botón "{nombre} volvió a casa": abre un formulario
  donde el dueño elige a quién agradecer entre quienes avisaron con
  cuenta en ese caso (`colaboradores_del_caso()`; quien dijo "Está
  conmigo" va preseleccionado; siempre está "Nadie de la lista"). El
  mensaje y la foto del reencuentro se piden solo si eligió a alguien,
  porque son para esa persona. Cierra con `cerrar_caso()`, que verifica
  que el rescatista haya avisado en ese caso. Hasta el 2026-11-17 el
  rescate se asignaba solo al último aviso con cuenta, sin preguntar.
- `src/index.css` — estilos propios.
- Columnas `lat`/`lng` de `avistamientos` pasadas a nullable (se
  necesita para el aviso sin ubicación de TRA11). Columna `sexo`
  agregada a `mascotas` (nullable, check `macho`/`hembra`).
- **PWA instalable** (vite-plugin-pwa): manifest, service worker,
  ícono placeholder de huella blanca sobre rosa (`public/pwa-192.png`,
  `pwa-512.png`, `apple-touch-icon.png`, `favicon.svg`) — reemplazar
  por un diseño propio cuando haya uno.
- Repositorio remoto en GitHub (`Williamrxzz/huella-blanca`, privado).
- **Publicado en Vercel**: https://huella-blanca.vercel.app, conectado
  al repo de GitHub (cada push a `master` hace deploy automático a
  producción). Variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`
  cargadas en Vercel. Incluye `vercel.json` con reescritura SPA para que
  `/m/:codigo` y `/placas` no den 404. Además, una función de Vercel
  (`api/og.js` + `api/_meta.js`): `vercel.json` desvía `/m/:codigo` a
  `/api/og` solo cuando lo pide un rastreador de vista previa (WhatsApp,
  Facebook, Telegram, etc.), que recibe el HTML con las etiquetas Open
  Graph de esa mascota (título, descripción, foto); las personas siguen
  recibiendo la SPA. Solo usa datos públicos de `ficha_publica()` y no
  cuenta escaneos. Ver `TRAZABILIDAD.md`, entrada del 2026-11-04.

### MVP: 14 de 14 historias terminadas (ADM01 retirada después, el 2026-11-17)

**PER04 — notificación inmediata al dueño** fue la última: quedó
construida el 2026-11-16 con Web Push (ver "Notificaciones push" más
abajo). Hasta entonces el dueño solo se enteraba revisando el panel.

### Verificado contra el código (no solo contra los commits)

Antes de la entrega se revisó el código real (no los mensajes de
commit) de las historias del MVP con texto dudoso. Resultado:

- **DUE04** (carácter de la mascota, para orientar a quien la
  encuentra): completa de punta a punta. `ficha_publica()` sí devuelve
  el campo `caracter` — confirmado leyendo la función en Supabase.
- **PER01, PER03 y PER08**: no tenían ningún código construido pese a
  figurar como terminadas; se implementaron y probaron recién ahora
  (ver más arriba, en Panel.jsx y MapaAvistamientos.jsx). PER03 salió
  a la luz al construir PER01: sin ella, una sospecha automática de
  pérdida que resultaba ser falsa alarma quedaba trabada para siempre,
  porque el índice único no deja abrir un caso nuevo mientras uno
  viejo siga abierto.
- **PER05** ("ver en un mapa la ubicación y la hora de cada
  avistamiento"): confirmada. El popup de cada marcador en
  `MapaAvistamientos.jsx` ya mostraba la fecha y hora
  (`formatearFecha(a.creado_en)`) junto a la ubicación — no hizo falta
  agregar nada.
- **PER04**: construida el 2026-11-16 (Web Push).
- Fotos en Storage: desde el 2026-11-17 el navegador **no sube** al
  bucket (solo lee y borra las de su carpeta, política
  `fotos_mascotas_borrado_propio_dueno`); sube a través de la Edge
  Function `subir-foto`, que verifica con la IA. La app borra la foto
  anterior al reemplazarla y la recién subida si el guardado falla
  (`src/lib/fotos.js`). Ver `TRAZABILIDAD.md`, entradas del 2026-11-17.
- Todas las funciones de Supabase del núcleo (`generar_placa`,
  `ficha_publica`, `registrar_escaneo`, `registrar_avistamiento`) se
  probaron en vivo contra una mascota descartable, no solo leyendo su
  definición: la detección automática de pérdida abre el caso
  correctamente cuando el escaneo cae fuera del radio y no lo abre
  cuando cae dentro, `ficha_publica` nunca devuelve el domicilio, y el
  aviso funciona sin sesión.

Ojo: en el historial de commits hay códigos de historia mal aplicados
de sesiones anteriores (por ejemplo, `DUE04` se usó una vez para
"editar y eliminar mascota", que no es lo que dice esa historia; y
`PER08` se usó para "mapa de avistamientos" antes de construir la
función real que le corresponde). El detalle completo, commit por
commit, está en `TRAZABILIDAD.md`. Para saber qué hace falta, conviene
mirar el código, no el texto de los commits viejos.

### Sprint 3: terminado

Detección automática y contacto — las siete historias que quedaban del
sprint:

- **TRA06** (elegir entre "la vi pasar" y "está conmigo" al avisar):
  ya estaba hecho, sin cambios.
- **TRA08** (recomendación de trato según el carácter): construida y
  probada.
- **TRA05** (contacto al dueño sin exponer el teléfono): construida y
  probada en su momento; se agregó además una restricción de privacidad
  no pedida originalmente en la historia pero sí explícitamente por el
  criterio del proyecto: el botón de contacto solo se muestra si la
  mascota está perdida o con sospecha de pérdida, nunca en un escaneo
  común. **Corregida de nuevo el 2026-09-19** (ver debajo, "TRA05:
  teléfono real y corrección de privacidad"): estaba rota para
  cualquier dueño real porque nada en la app pedía ni permitía cargar
  el teléfono, y además `ficha_publica()` enviaba el número al
  navegador en todos los escaneos, no solo cuando correspondía.
- **PER07** (marcar última ubicación y dejar un mensaje al reportar
  la pérdida): construida y probada, con varias vueltas de ajuste de
  diseño (zona aproximada de 100 m en vez de punto exacto, alerta
  corta, mensaje reubicado y finalmente reemplazado por un subtítulo
  en el mapa) para no comprometer la privacidad del domicilio ni
  saturar la ficha.
- **PER06** (ver el contacto de quien avisó): ya estaba hecho, sin
  cambios.
- **DUE06** (ver todas las mascotas propias, no solo una): ya estaba
  hecho, sin cambios.
- **TRA09** (crear cuenta después de avisar, sin obligar): construida
  y probada en vivo de punta a punta — incluyendo el caso real de este
  proyecto, que exige confirmar el email antes de dar sesión. De paso
  cierra **REC09** (sprint 4: que un aviso hecho sin cuenta quede
  asociado al perfil si esa persona se registra después), con la misma
  función `reclamar_avistamiento`.

Al probar TRA09 en vivo apareció un bug real y previo a esta sesión
(no introducido ahora): con confirmación de email pendiente, el alta
de cuenta nunca llegaba a crear la fila en `perfiles` (ver el aviso en
`Registro.jsx` más arriba). Sin el parche en `Panel.jsx`, cualquier
dueño real que se registrara así habría quedado con una cuenta
incapaz de cargar mascotas.

### Sprint 4: reconocimiento simplificado, IA pendiente

Terminado:
- **REC01/REC02**: historial de colaboración en `/mi-historial`
  (`historial_colaboracion()`, renombrada — ver `TRAZABILIDAD.md`,
  entrada del 2026-09-19) — avisos dados y reencuentros logrados,
  con el mensaje y la foto de agradecimiento que el dueño deja al
  cerrar el caso en `MapaAvistamientos.jsx`.
- **TRA09/REC09**: ya cubiertas desde el Sprint 3 (ver arriba).

**Simplificación de alcance (2026-09-18):** se construyó y se retiró
después un circuito completo de reconocimiento vía comercios adheridos
(veterinarias/forrajerías que entregaban una placa grabada de regalo,
con opción de donarla a un refugio) — pantallas de administración
(`/admin/comercios`, `/admin/agradecimientos`, `/admin/refugios`),
generación y validación de códigos de canje (`/comercio/validar`) y
las tablas `comercios`, `agradecimientos`, `canjes`, `refugios`. Se
sacó del alcance porque depende de acuerdos con comercios reales,
declarados fuera del proyecto desde el documento de Historias de
Usuario, y porque terminó ocupando más pantallas que la funcionalidad
central. El detalle completo (qué se llegó a construir y probar antes
de retirarlo, y por qué) está en `TRAZABILIDAD.md`. La base quedó en
seis tablas: `perfiles`, `mascotas`, `placas`, `casos_perdida`,
`escaneos`, `avistamientos`.

**TRA05: teléfono real y corrección de privacidad (2026-09-19).** Al
revisar el código (no solo el commit) apareció que TRA05 estaba rota
para cualquier dueño real: `/registro` nunca pedía el teléfono, no
existía ninguna pantalla para cargarlo después, y el único perfil que
lo tenía lo había recibido a mano por SQL durante las pruebas
originales de la historia. Se corrigió con tres cambios de código y
uno de base:
- `Registro.jsx` — teléfono opcional (no bloquea el alta; se guarda en
  `user_metadata` para el caso de confirmación de email pendiente,
  igual que `nombre`).
- `Panel.jsx` — usa ese `user_metadata.telefono` al crear el perfil
  diferido; y si el usuario ya tiene mascotas cargadas y no tiene
  teléfono, muestra un aviso cerrable (no bloqueante) invitando a
  cargarlo en `/perfil`.
- **`Perfil.jsx`** (pantalla nueva, ruta `/perfil`) — ver y editar
  nombre y teléfono. Desde el 2026-11-18 también **eliminar la propia
  cuenta** (derecho de supresión, Ley 25.326): pide escribir ELIMINAR y
  llama a la Edge Function `eliminar-cuenta` en modo `{ propia: true }`
  (la misma que usa el administrador; borra fotos, datos y usuario; los
  avisos dados sobre mascotas ajenas quedan anónimos). Una cuenta admin
  no puede borrarse a sí misma.
- `ficha_publica()` — corrección de privacidad real, no solo de UI:
  antes devolvía `contacto_tel`/`contacto_whatsapp` en **cualquier**
  escaneo si el dueño tenía teléfono cargado, sin importar si la
  mascota estaba perdida. Ahora esos dos campos solo salen de la
  función cuando hay un caso `perdida` o `posible_perdida` abierto;
  fuera de eso vienen en `null`, así que el número no llega al
  navegador en un escaneo normal. El botón en `FichaPublica.jsx` ya
  filtraba por estado, pero eso no alcanzaba: el dato viajaba en el
  JSON igual.
- Queda documentada una limitación aceptada, no un bug: el número
  **sí** viaja al navegador dentro del `href` de `tel:`/`wa.me:`
  cuando hay caso abierto, porque esos esquemas lo necesitan para
  funcionar — nunca se renderiza como texto en pantalla. Detalle
  completo en `TRAZABILIDAD.md`, entrada del 2026-09-19.
- Al probar el circuito completo apareció que **DUE03** también estaba
  incompleta: la placa se vinculaba bien en la base, pero no había
  forma de llegar al QR de una mascota ya cargada para imprimirlo.
  Se agregó "Ver QR" en `/panel` (un clic hasta verlo) y se subió el
  nivel de corrección de errores del QR a `H` (tolera hasta 30% de
  daño, contra el 7% del valor por defecto), porque el código va
  colgado del cuello del animal expuesto a barro, agua y roce.
- **Probado en vivo de punta a punta por el dueño real del proyecto**:
  cargar teléfono en `/perfil` → marcar una mascota como perdida →
  escanear el QR desde el celular → el botón de contacto aparece y
  funciona, sin mostrar el número → cerrar el caso → un escaneo
  posterior ya no muestra el botón. Funcionó correctamente.

### ADM01: terminada (2026-09-21), retirada el 2026-11-17

**Retirada del alcance el 2026-11-17** (ver `TRAZABILIDAD.md`): no existe
un canal para imprimir y repartir placas en blanco antes de que el dueño
se registre (se retiró con los comercios en septiembre), las 45 generadas
nunca se usaron y el formulario "vincular placa" confundía al dueño. Cada
mascota tiene su QR automático. Se quitaron `/admin/placas`, el estado
"placa no activada", el `?placa=` de registro/login/alta y las funciones
`generar_lote_placas()` y `vincular_placa()`. Si algún día hay placas
grabadas para repartir, el circuito está en el historial de git. Lo que
sigue describe cómo funcionaba:

Circuito completo de generación de lotes y activación — ver
`generar_lote_placas()` en la sección 5 y el detalle en
`TRAZABILIDAD.md`, entrada del 2026-09-21. Resumen: admin genera un
lote de placas sin dueño desde `/admin/placas`; quien recibe una la
escanea y ve "Esta placa todavía no está activada"; para activarla
tiene que registrarse o iniciar sesión (una mascota sin dueño no se
puede gestionar); carga los datos de su mascota y la placa queda
vinculada con `vincular_placa()`, sin escribir el código a mano. A
partir de ahí, quien encuentre a esa mascota la escanea y ve la ficha
sin registrarse — esa regla no cambió. Probado de punta a punta con
clics reales, salvo la confirmación real de email (no se puede hacer
desde este entorno).

### IA01 + IA02: terminadas (IA02 completa el 2026-11-17)

Una sola Edge Function, `sugerir-ficha` (`supabase/functions/sugerir-ficha`,
versión 7 desde el 2026-11-04), llamada desde `AltaMascota.jsx` al
elegir una foto. Manda la foto a Claude Haiku, que **solo clasifica** el
contenido (nunca identifica ni describe personas) y responde con una
llamada obligatoria a una herramienta (salida estructurada, no texto
libre), y devuelve `categoria`
("apta" | "sin_animal" | "incorrecta" | "inapropiada"). La verificación
corre **al crear y al editar**; las sugerencias de ficha se aplican
**solo al crear** (no al editar, para no pisar datos reales):
- **apta** → sugerencia de especie/raza-o-cruza/tamaño/color/señas
  (señas: solo rasgos físicos permanentes, nunca la pose de la foto),
  aplicada a los campos del formulario para que el dueño la corrija.
- **sin_animal** (la foto muestra una persona, un objeto, un paisaje)
  → bloquea, se descarta la foto: "No hay un animal en la imagen".
- **incorrecta** (hay un animal, pero la foto está borrosa, oscura o
  cortada) → solo advertencia, no bloquea.
- **inapropiada** (contenido ofensivo/violento/sexual) → bloquea, se
  descarta la foto.
- Si la función falla (timeout, sin conexión, API caída, imagen que la
  API no puede procesar, o el modelo no devolvió una clasificación) → se
  sigue sin verificar, sin bloquear. Solo se bloquea cuando el modelo
  SÍ contestó que no hay un animal (mensaje: "Esta foto no parece ser de
  un animal. Subí una foto de tu mascota (perro, gato u otro animal)
  para continuar.") o que la foto es inapropiada.

**Desde el 2026-11-17 la verificación también corre en el servidor** y
cubre la foto de reencuentro: el navegador no puede subir al bucket
(sin políticas de subida/actualización); la única entrada es la Edge
Function `subir-foto`, que verifica o acepta un *pase* firmado que
`sugerir-ficha` emite para esos mismos bytes. La clasificación vive en
`supabase/functions/_shared/clasificar.ts`. Ver `TRAZABILIDAD.md`,
entrada del 2026-11-17.

**Límite de uso de la IA (2026-11-17):** `sugerir-ficha` exige sesión
(antes clasificaba sin ella, y la clave anon es pública). Cada
clasificación con Claude deja una fila en la tabla `uso_ia` (RLS sin
políticas: solo la usan las funciones); pasadas 30 por cuenta en una hora,
`sugerir-ficha` y `subir-foto` sin pase responden 429 con un mensaje para
la persona. `subir-foto` con un pase válido no llama a la IA y no cuenta.
Lógica en `supabase/functions/_shared/limite.ts`. Las dos funciones leen
el cuerpo **antes** de responder: contestar 401 sin consumir la foto deja
colgadas las peticiones siguientes en el runtime de Supabase.

Detalle completo y qué se probó (incluida la simulación de
"inapropiada" sin usar contenido real) en `TRAZABILIDAD.md`, entrada
del 2026-09-21.

### Sprint 2: confirmado de punta a punta, mejoras de interfaz y deploy a producción (2026-10-07)

- **Sprint 2 (TRA04, TRA11, PER01, PER05, PER08) probado hoy de punta
  a punta**, no solo releído: TRA04 y TRA11 con GPS real desde el
  teléfono (confirmado con una consulta directa a `avistamientos`,
  no solo por pantalla), y el ciclo completo PER01 → PER05 → PER08
  (marcar perdida, ver el aviso con hora en el mapa, cerrar el caso)
  contra la mascota real del proyecto. Tag `sprint-2-entrega` apunta
  a `cb775a5`.
- **El repositorio pasa a público** (`Williamrxzz/huella-blanca`,
  antes privado) — ya no hace falta invitar a la cátedra por separado.
- **Rama `mejora-ficha-publica` mergeada a `master` y en producción**:
  en `FichaPublica.jsx`, la foto queda fija arriba (hasta 40% de la
  pantalla) con el resto del contenido scrolleando aparte; los datos
  (especie, sexo, raza, tamaño, color, señas) pasaron de lista
  vertical a chips en grilla de 2 columnas, con el de sexo coloreado
  (rosado hembra, celeste macho); los botones de contacto (WhatsApp y
  Llamar) son ahora cuadrados con ícono, en vez de rectángulos largos
  apilados — se agregó `lucide-react` para el ícono de teléfono, y un
  SVG propio inline para el logo de WhatsApp (sin librería nueva solo
  para eso). La miniatura circular de la mascota (`Panel.jsx`,
  `AltaMascota.jsx`, `HistorialColaboracion.jsx`) se corrigió para
  recortar con `object-position: center top`, priorizando la cabeza
  del animal. En `MapaAvistamientos.jsx`, cada aviso pasó a mostrarse
  como tarjeta compacta (situación y hora en una línea, mensaje y
  contacto debajo, más chico) en vez de texto corrido.
- **`GeneradorQR.jsx` (ruta `/placas`) ganó dos botones nuevos**,
  directo en `master` (no en la rama de diseño, por ser función
  nueva): "Compartir QR" (reemplaza a "Descargar QR"; usa
  `navigator.share` con el PNG como archivo adjunto si el navegador
  lo soporta, y si no cae en la descarga de siempre) y "Compartir
  ficha" (comparte la URL pública `/m/CODIGO` como link, sin archivo
  — para que se pueda tocar directo en un chat, a diferencia del QR
  que ahí no se puede escanear; si no hay soporte de `navigator.share`
  copia el link al portapapeles con la confirmación "Link copiado").
- **Avistamientos de prueba de la mascota real limpiados**: se
  borraron los 10 avisos viejos de prueba (incluido uno con un chiste
  de plata, que va contra la regla de "no hay dinero ni recompensas"
  de este documento aunque fuera solo un dato de prueba), y quedó
  solo el de hoy (2026-10-07, origen GPS). Esto es una excepción
  puntual a la regla de bajas lógicas (sección 2) y a que la limpieza
  de datos de prueba la hace el dueño del proyecto desde el Table
  Editor: se ejecutó por un pedido explícito y detallado en el chat,
  con el `count(*)` final confirmado por consulta directa, no de
  memoria.
- **Pendiente para la sesión de Trello**: el Sprint 2 del tablero
  todavía no se actualizó (listas renombradas, las cinco historias en
  TERMINADO, PER04 al backlog, tarjeta de Entregas) — el conector de
  Trello se reconectó recién hoy (`claude mcp add --transport http
  trello https://mcp.trello.com/v1 --scope user`), así que falta
  retomarlo en una sesión nueva que sí lo tenga disponible.

### Estado de las 63 historias (actualizado el 2026-11-18)

- **39 terminadas** (DUE08 —reducida a reemplazar el código QR— y DUE11 el 2026-11-18; ADM01 se retiró el 2026-11-17 después de terminada; DAT05 primera versión, PER04 y PER03 completas el 2026-11-16, IA02 completa el 2026-11-17 — ver `TRAZABILIDAD.md`). Incluye **IA03**, construida el 2026-11-04 y
  rediseñada el 2026-11-17: con la mascota en `perdida`, el panel y la
  pantalla de avisos ofrecen "Compartir búsqueda", una hoja
  (`src/components/CompartirBusqueda.jsx`) con un **afiche** PNG
  (`src/lib/afiche.js`: foto, nombre, descripción, señas públicas, QR y
  enlace de la ficha, dibujado en canvas, sin servicios externos) para
  WhatsApp/estados/Instagram, y un **mensaje editable** armado con la
  plantilla de `src/lib/textoBusqueda.js` (sin llamar a la IA). Sin
  emojis (la página de WhatsApp los muestra como "�"); nunca incluye
  teléfono, domicilio ni el mensaje privado del dueño. Ver
  `TRAZABILIDAD.md`, entradas del 2026-11-04 y 2026-11-17. También incluye **DUE05**, completada el 2026-10-19: era
  Parcial al cierre del Sprint 3 (2026-09-19, tag `sprint-3-entrega`,
  commit `d9f96dc`). Señas y salud son configurables por el dueño con
  tres niveles (`publico`, `perdida` —caso `posible_perdida` o
  `perdida` abierto, el mismo criterio que usa el contacto— o
  `privado`) mediante `mascotas.visibilidad_senas` y
  `visibilidad_salud`; la visibilidad es independiente del texto (ya no
  se borra al ocultarlo). Domicilio, contacto, última ubicación y
  mensaje siguen con su regla fija. `mostrar_salud` sigue en la tabla,
  sin uso; se elimina en una migración aparte. No cuenta entre las
  historias cerradas en la entrega del Sprint 3: es una corrección
  posterior. Ver `TRAZABILIDAD.md`, entradas del 2026-10-25.
- **0 cumplidas parcialmente.** IA02 estuvo Parcial entre el 2026-11-04 y
  el 2026-11-17 (ver la sección de IA01 + IA02). PER03 estuvo Parcial entre el 2026-10-25 y el 2026-11-16: la alerta con
  la distancia y el paso automático a `perdida` se construyeron junto con
  PER04 (ver "Notificaciones push" más abajo).
- **2 pendientes, opcionales** (cierre del backlog del 2026-11-18): TRA07
  (foto en el aviso) y ADM03 (moderar fichas; la mitad "dar de baja
  cuentas" está hecha). Se hacen solo si sobra tiempo.
- **22 descartadas o retiradas**: REC03 a REC07, COM01 a COM03, ADM04,
  ADM05, ADM06, ADM08, ADM09, ADM10, ADM11, ADM12, DAT04, ADM01 (esta
  construida, entregada en el MVP y retirada el 2026-11-17) y, desde el
  cierre del backlog del 2026-11-18, TRA10, PER09, REC08 y ADM07 — el
  detalle y el motivo de cada una están en `TRAZABILIDAD.md`.

### Notificaciones push (PER04 + PER03 completas, 2026-11-16)

El dueño activa los avisos en este dispositivo desde una tarjeta del
panel (`AvisosPush.jsx`). Avisan: escaneo lejos de casa que abre una
posible pérdida (con la distancia), escaneo de una mascota con caso
abierto, cualquier avistamiento (situación y distancia a la casa), y el
paso automático a `perdida` por falta de respuesta. Un escaneo normal
cerca de casa no avisa. Detalle, decisiones y pruebas en
`TRAZABILIDAD.md`, entrada del 2026-11-16. Probado en el teléfono del
dueño del proyecto (2026-11-17); el trabajo de pg_cron está activo.

**Límite de frecuencia (desde el 2026-11-17):** la notificación se guarda
siempre, pero el push se omite (`resultado = {"omitida":
"limite_frecuencia"}`, trigger `notificaciones_limitar`) si es un
"escanearon la placa" y ya salió otro en 10 minutos para esa mascota, si
ya salieron 5 en 10 minutos o 12 en una hora. "Está conmigo" va marcada
`prioritaria`: no la frena el tope de 10 minutos, sí el de la hora.
"¿Está perdida?" y "pasó a perdida" no se frenan nunca. El siguiente push
que sale agrega "Además: N avisos más. Mirá el mapa". Y
`registrar_avistamiento()` acepta como mucho 20 avisos por hora por mascota
(`demasiados_avisos`; la ficha invita a usar el botón de contacto).

### Pendiente, en este orden

1. **DAT05** (analítica con Recharts): primera versión hecha el
   2026-11-16; queda decidir si se suman más métricas.
2. ~~El resto de las pendientes~~: backlog cerrado el 2026-11-18 (ver
   `TRAZABILIDAD.md`). Quedan solo TRA07 y ADM03, como opcionales.
3. ~~Optimizar el bundle~~: hecho el 2026-11-18 (carga por partes, ver
   sección 3). Lo único grande que queda aparte es Recharts, y solo lo
   descarga `/admin/estadisticas`.
4. ~~Deuda técnica de los `useEffect` de `Panel.jsx` y `MapaAvistamientos.jsx`~~:
   resuelta el 2026-11-20 documentando por qué la regla
   `react-hooks/set-state-in-effect` no aplica (la función de carga también la
   llaman las acciones de la pantalla); `npm run lint` pasa sin errores. Queda
   como mejora opcional dividir los archivos grandes (`Panel.jsx`,
   `AltaMascota.jsx`, `index.css`).

---

## 8. Cómo trabajar en este proyecto

- Avanzar de a una pantalla o función por vez, probando después de cada
  cambio antes de seguir.
- **Pruebas automatizadas** (desde el 2026-11-17, detalle en
  `tests/README.md`): `npm test` corre las unitarias (lógica pura, sin red,
  menos de un segundo); `PRUEBAS_EN_PRODUCCION=si npm run test:e2e` corre
  las de punta a punta contra la base real, con cuentas temporales
  `prueba-…@example.com` que se borran solas (21 pruebas, unos 30
  minutos). Correr las unitarias antes de cada
  commit y las de punta a punta antes de publicar un cambio de base, de
  Edge Function o de una pantalla del recorrido principal. Una prueba nueva
  va en `tests/`, nunca solo en una carpeta temporal.
- Los mensajes de commit llevan el código de la historia adelante, por
  ejemplo: `TRA04: envío de ubicación desde la ficha pública`.
- No exponer nunca el contenido de `.env.local`.
- Si una funcionalidad necesita cambios en la base de datos, escribir el
  SQL y avisar para ejecutarlo en el editor de Supabase.
- **Esquema versionado** (desde el 2026-11-17): `supabase/esquema/esquema.sql`
  es la foto completa del esquema (tablas, funciones, triggers, RLS,
  permisos, Storage, cron), generada con `npm run esquema:exportar` desde el
  catálogo de la base. Después de aplicar una migración, volver a exportar y
  commitear el `esquema.sql` junto con la migración. Las migraciones solas no
  reconstruyen la base (las tablas originales se crearon a mano); este
  archivo sí. Ver `supabase/esquema/README.md`.
- Ante la duda entre pedir un dato más al usuario o no pedirlo, no
  pedirlo: la fricción en el registro es el mayor riesgo del producto.
