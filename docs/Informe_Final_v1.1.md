# Huella Blanca — Informe de correcciones de la versión v1.1.6

Respuesta a la devolución de la docente sobre el tag `entrega-final` (informe de pruebas
`INFORME.pdf` y documento `Recomendaciones.html`). Esta versión se publica con el tag
**`v1.1.6`** (las `v1.1.0` a `v1.1.5` fueron tandas anteriores y quedan como referencia); el tag `entrega-final` **no se movió** (recomendación G1) y sigue apuntando a la
versión entregada. El detalle técnico de cada cambio, con su prueba, está en `TRAZABILIDAD.md`
(entradas del 2026-12-08, bloques 1 a 4 y siguientes).

## 1. Recomendaciones aplicadas

### Seguridad y privacidad (migración `20261208000001_seguridad_privacidad.sql`)

| Código | Recomendación | Cómo se aplicó |
|---|---|---|
| S1 | El domicilio se calculaba con `registrar_escaneo()` | Devuelve solo `{"ok": true}`; la distancia queda guardada para el dueño |
| S2 | Un tercero habilitaba el teléfono | El teléfono viaja solo con un caso `perdida`; tope de 30 escaneos por hora y por mascota |
| S3 | La última ubicación viajaba exacta | Se redondea a 3 decimales (~100 m) |
| S4 | El bucket de fotos se podía listar | Se reemplazó la lectura abierta por una de la propia carpeta; ver una foto por su URL sigue funcionando |
| S6 | El pase de las fotos se firmaba con la clave de servicio | Secreto propio `PASE_SECRET` cargado en Supabase y funciones `sugerir-ficha` y `subir-foto` redesplegadas (2026-12-08) |
| S7 | Permisos de tabla demasiado amplios | `anon` sin permisos de tabla; `authenticated` sin `TRUNCATE`, `REFERENCES`, `TRIGGER`, `MAINTAIN` ni escritura directa de las tablas que solo escriben las funciones |
| M1 | La política de privacidad prometía más de lo que se cumplía | Reescrita contra lo que de verdad se guarda (zona de ~100 m, teléfono solo con pérdida confirmada, plazos) |
| M6 | Datos de quien ayuda sin plazo | Tarea diaria `minimizar_datos_antiguos()`: a los 30 días la ubicación de los escaneos se redondea a ~1 km y el contacto de quien avisó se borra |

### Funcionamiento y errores de datos (migración `20261208000002_integridad_datos.sql` y pantallas)

| Código | Recomendación | Cómo se aplicó |
|---|---|---|
| D1 / M2 | Reencuentros mal contados | Columna `motivo_cierre` (`reencuentro`, `falsa_alarma`, `baja`); las estadísticas cuentan solo reencuentros reales |
| D2 | El dueño podía cerrar un caso escribiendo el estado | Políticas de RLS: solo crea casos abiertos, edita los abiertos y puede descartarlos |
| D3 | La placa quedaba activa al dar de baja la mascota | El trigger de baja también da de baja la placa; el aviso exige mascota activa |
| D4 / M3 | Un aviso abría el caso como "automático" | Nuevo origen `aviso`; la ficha y el panel lo cuentan bien |
| D5 | El panel del administrador mostraba mascotas ajenas | Filtro por `dueno_id` |
| D6 | El mapa no mostraba los escaneos | El mapa muestra los escaneos y solo los avisos de la búsqueda actual |
| M4, M5, M7 | Limpieza y validaciones del esquema | Se quitan `mostrar_salud`, `escaneo_id`, el estado `sin_asignar` y un índice duplicado; radio mínimo, rango de coordenadas y situación obligatoria también en la base |
| DAT02 / DAT03 | Tiempo de recuperación sin calcular | Mediana de horas y avisos por búsqueda en `/admin/estadisticas` |
| Hallazgo 5 | Pantalla en blanco | Ruta `*` ("No encontramos esta dirección") y límite de errores con "Reintentar" |
| Hallazgo 6 | "TypeError: Failed to fetch" | Mensajes para personas; la ficha reintenta sola al volver la señal y muestra el código de la placa |
| Hallazgo 12 | El permiso de ubicación caducaba a los 8 s | El plazo cuenta desde que la persona responde al cartel |
| Hallazgo 14 | Dos toques enviaban dos avisos | Bloqueo inmediato del envío |

### Diseño, usabilidad y accesibilidad

- Mapa de avisos con "Falsa alarma" (descarta sin contarlo como reencuentro) y con los escaneos.
- Panel: pregunta "¿Está X perdida?" ante una posible pérdida.
- Inicio, escaneo y "placa no reconocida": se puede escribir el código de la placa; instrucciones
  cuando la cámara está bloqueada; texto de "placa no reconocida" con qué pudo pasar.
- Contraseña con botón "mostrar" (sin pedirla dos veces); etiquetas visibles en login, registro y perfil.
- Alta de mascota: el sexo empieza sin elegir y el domicilio no se muestra como coordenadas.
- Género de la mascota en la ficha y el panel ("perdido/perdida", "lo/la").
- Ficha con enlace de salida al inicio; logo con el nombre y `aria-label`.
- Alta de mascota en cuatro pasos (foto, datos, carácter y señas, domicilio) con barra de avance.
- Ficha: la alerta de pérdida va arriba de la foto, antes que cualquier otra cosa.
- Un color por estado en el panel: rojo perdida, ámbar sospecha, azul de paseo, verde en casa.
- Ficha: datos en una línea, la foto se desplaza con la página y un solo mapa al avisar.
- Inicio con dos caminos (encontré una mascota / tengo una mascota) y código de la placa a mano.
- Sistema visual: variables de color, ícono de la PWA en azul, un solo estilo de campo y lugar propio para el botón AA.
- Diálogo de pérdida que parte del escaneo; notificaciones con el género de la mascota; teléfono y contraseña con etiqueta y ayuda visibles.
- README con los costos de la IA; tope de fotos de 5 MB; integración continua con GitHub Actions.
- Contraste en modo oscuro del cartel del carácter; el alto contraste dibuja bordes solo en lo que
  se toca o se escribe; huellas de fondo más suaves.
- IA: las señas sugeridas ya no incluyen lo típico de la raza.
- Peso: las pantallas de administración no se precachean (`globIgnores`) y el logo usa `favicon.svg`.

### Proceso

- **G1:** la versión corregida se publica con tags nuevos (`v1.1.0` y `v1.1.1`); `entrega-final` no se movió.
- **G2:** el README aclara que los tags de los sprints 1 a 4 marcan el cierre documental.

## 2. Ideas elegidas

1. **Placa lista para grabar.** En la pantalla del QR, "Imprimir placa" genera una chapita de
   ~3,5 cm con el QR, el nombre y el código debajo, lista para recortar y plastificar o llevar a grabar.
2. **Avisos que esperan la señal.** Si quien encontró la mascota no tiene conexión al enviar el aviso,
   el aviso se guarda en su teléfono y se envía solo al volver la señal (o al reabrir la ficha), con
   un botón "Reintentar ahora". Nunca pierde lo que escribió.

## 3. Recomendaciones que no se aplicaron como se pedían (y por qué)

| Código | Motivo |
|---|---|
| S5 (rechazar la foto ante cualquier error 4xx de la API de IA) | Un 4xx también es "se acabó el crédito" o "clave inválida". Rechazar ahí dejaría a todos sin poder cargar fotos el día que falle el servicio, y la regla del proyecto es que la app siga funcionando si la IA no responde. Se mantiene "la IA sugiere, la persona confirma" y se bloquea solo cuando el modelo contestó que no hay un animal o que la foto es inapropiada. |
| M8 (clave de `uso_ia` hacia `perfiles`) | `sugerir-ficha` exige sesión, no perfil: un dueño recién registrado con el email sin confirmar todavía no tiene fila en `perfiles`, y su primera foto fallaría. |
| Tope máximo de `radio_metros` (parte de M5) | El radio no tiene tope por decisión de diseño documentada; hay una prueba con 100 km. Sí se aplicó el mínimo de 100 m. |
| Dominio propio | Se implementará en el futuro: el dominio propio se incorporará antes de imprimir placas. |

## 4. Pendiente (honesto)

Quedan sin aplicar en esta versión, por orden de importancia:

- **Del lado de la persona (hecho el 2026-12-09):** tope de gasto de US$ 5 sin recarga en la consola de
  Anthropic; correo propio (Gmail como SMTP, hallazgo 32: llegó el correo de recuperación) y plantillas de
  los correos traducidas al español; Trello actualizado (TR1 a TR3: comentarios en PER03, TRA09, ADM01 y
  DUE05, criterios de PER03 tildados y tarjeta de la devolución). Las etiquetas por
  bloque y prioridad (TR4) no se crean: decisión del dueño, el conector de Trello tampoco lo permite.
- **Hechos al cierre de v1.1.2:** miniaturas de las fotos (W3, 256 px, se borran junto con la foto y al
  eliminar la cuenta) y el conteo de fotos sin verificar y de fallos de la IA para el administrador.
- **S5, aplicada con un matiz:** no se rechaza ante cualquier 4xx, porque la API de Anthropic responde 400 cuando
  se acaba el crédito y la app dejaría de poder subir fotos. Se rechaza el 400 que no es por crédito (imagen rota o
  armada para saltear la verificación); timeout, 5xx, 401/402/403/429 y crédito agotado dejan pasar la foto
  como `sin_verificar`. Prueba: `limite-ia.mjs`.
- **Rechazada, con motivo:** M8 (`uso_ia` apunta a `auth.users` porque `sugerir-ficha` exige sesión, no perfil). Hallazgo 15: la base
  responde igual a una placa dada de baja y a una inexistente (decisión del 2026-11-17 contra el robo de
  placas), así que el texto dice "puede que se haya dado de baja".
- **Proceso:** ramas y PR por historia quedan como hábito para el próximo proyecto (la integración continua ya está).

## 5. Pruebas

- 56 pruebas unitarias sin red (`npm test`) y `npm run lint` sin errores.
- Pruebas de punta a punta contra producción (`PRUEBAS_EN_PRODUCCION=si npm run test:e2e`), con
  cuentas temporales que se borran solas; se agregó `privacidad-datos.mjs` y se adaptaron las que
  leían datos que la base ya no devuelve.
- Auditoría final del 2026-12-09: 22 de 22 pruebas de punta a punta en verde (402 comprobaciones), con la checklist de la devolución recorrida contra el código, el esquema de producción y las pruebas: 31 puntos resueltos y 5 que no aplican por decisión de diseño documentada.
- Ajustes de la v1.1.4: los totales de `/admin/estadisticas` concuerdan en singular ("1 aviso").
- Ajustes de la v1.1.5 (2026-12-10), revisados con capturas de cada pantalla contra las maquetas del informe: la ficha pública (banda roja o ámbar arriba, foto y nombre lado a lado, datos plegables, una sola fila de acciones), el panel (recuadro ámbar con la pregunta, el dato y «Ver dónde», botones adentro y acciones en azul), avistamientos (escaneos y avisos en una línea de tiempo numerada, «Fue una falsa alarma» y «Búsquedas anteriores»), «Placa no reconocida» con salidas, cinco tamaños de letra y espaciado de 4 px en toda la app, y la reparación de los íconos de 192 px y de Apple, que estaban dañados desde la v1.1.2.
- Ajustes de la v1.1.6 (2026-12-10), pasada sistemática del documento de recomendaciones de arriba hacia abajo, con capturas propias contra cada maqueta: el inicio (ícono de QR, «Ingresar» y «Crear cuenta», pie de una línea), la ficha (barra con «Escanear otra», sin foto compacta), el panel (especie en mayúscula, las sospechas primero), avistamientos (mapa primero, horas legibles, «Volvió a casa» y «Falsa alarma» al pie), enlaces con el azul de la app, la validación de siete restricciones de la base y la actualización de la app instalada al volver al frente.
- Revisión final del 2026-12-10 (148 comprobaciones de diseño en cuatro anchos de pantalla, cuatro temas y cinco estados): sin desbordes ni errores de consola; se corrigió el mínimo táctil, que en el botón AA, el de volver, el logo, los enlaces del pie, «Eliminar» y el zoom de los mapas era de 14 a 40 px y ahora es de 44 px.
- Las migraciones se aplicaron a la base de producción y se verificaron contra el catálogo.
