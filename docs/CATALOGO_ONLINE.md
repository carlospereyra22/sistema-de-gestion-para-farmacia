# Catálogo online (SISTEMA-107)

Página pública de la farmacia con sus productos. Un cliente con usuario del portal
arma un carrito y envía un pedido; a la farmacia le llega en **Catálogo online →
Pedidos** para confirmarlo, rechazarlo o marcarlo entregado.

Estado: primera versión, en la rama `feature/SISTEMA-107`. Ver "Pendiente" al final.

## Módulo aparte (lo habilita la plataforma)

El catálogo online **no viene incluido**: el superadmin lo prende por farmacia en el
panel de plataforma (detalle de la farmacia → **Módulos → Catálogo online**;
`PATCH platform/organizations/:id/modules`, auditado como
`PLATFORM_CATALOG_ENABLED`/`DISABLED`). Se guarda en `Organization.catalogEnabled`
(falso por defecto). Apagado:

- la gestión no muestra **Catálogo online** y su API responde 403;
- la página pública dice que el catálogo no está disponible;
- Ofertas no nombra al catálogo: no ofrece elegir canal, no lista las ofertas que
  son sólo del catálogo y muestra las de "ambos" como de mostrador (siguen
  aplicándose en Ventas). La API rechaza crear ofertas de catálogo o ambos; al
  editar, una oferta conserva el canal que ya tenía.

No se borra nada: al prenderlo de nuevo vuelve como estaba.

Con Preventa también habilitada, la farmacia puede elegir ver los pedidos de los
dos módulos juntos (SISTEMA-119): la pestaña Pedidos sale de acá y pasa a la
pantalla **Pedidos**. Ver `PEDIDOS.md`.

## Para la farmacia

Quien configura tiene **Abrir tienda** arriba a la derecha, en todas las pestañas: abre la
página pública en otra ventana (SISTEMA-218).

Menú **Tienda online** (se llamó «Catálogo online» hasta SISTEMA-218), con tres pestañas:

| Pestaña             | Permiso                               | Para qué                                                |
| ------------------- | ------------------------------------- | ------------------------------------------------------- |
| Pedidos             | `SALE_READ` (resolver: `SALE_MANAGE`) | Ver los pedidos, confirmarlos, rechazarlos, entregarlos |
| Usuarios del portal | `ORGANIZATION_MANAGE`                 | Dar acceso a un cliente: correo y contraseña inicial    |

Desde SISTEMA-172 el cliente también se puede crear el usuario solo (ver "Registro de
clientes y Google").
| Configuración | `ORGANIZATION_MANAGE` | Publicar, dirección, sucursal, lista, switches |

Configuración:

- **Link para tus clientes**: `<sitio del catálogo>/<slug>`. El final del link lleva
  minúsculas, números y guiones y es único entre todas las farmacias.
- **Sucursal**: de ella sale el stock que se muestra y a ella llegan los pedidos. Con varias
  sucursales (SISTEMA-173) es la principal: ver "Varias sucursales".
- **Catálogo publicado**: apagado, la dirección dice que no está disponible. Si está prendido
  pero sin guardar, Configuración y el editor del diseño lo avisan, y desde el editor se puede
  guardar (SISTEMA-198).
  También deja de estar disponible si la farmacia no tiene la suscripción al día
  (solo lectura o bloqueada).
- **Mostrar productos sin stock**: apagado, sólo se ven los que tienen stock en la
  sucursal. Encendido, los demás aparecen con la etiqueta "Sin stock" y se pueden pedir
  igual (la farmacia confirma si lo consigue).
- **Mostrar precios sin iniciar sesión** e **Ingreso sólo con usuario y contraseña**.
- **Retiro** y **Envío a domicilio**: al menos uno. Con envío, el cliente escribe la
  dirección.
- **Pedido mínimo** (SISTEMA-124): interruptor y monto. Se mide sobre el total a
  pagar, con las ofertas descontadas; el cliente ve una barra que se llena y no
  puede confirmar por debajo (la API también lo rechaza: "El pedido mínimo es de
  $X: te faltan $Y."). **Aplica a** (SISTEMA-125): "Todos los pedidos" o "Sólo
  envío a domicilio"; en el segundo caso el retiro en la farmacia no tiene mínimo.
- **Lista de precios**: la de quien no ingresó o cuyo cliente no tiene lista propia.

## Qué productos se muestran

Los de **Productos** que estén activos, no archivados en la sucursal elegida y con
precio en alguna de las listas que corresponden. **Desde el 30/11/2026 (SISTEMA-127),
también los de venta bajo receta si la farmacia prende "Publicar medicamentos bajo
receta"** (`CatalogSettings.showPrescription`, apagado por defecto): se ven con la
marca "Bajo receta" y se piden; la receta se presenta al entregar. Con "Envío a
domicilio de medicamentos bajo receta" (`prescriptionDelivery`) apagado, un pedido con
alguno se retira en la farmacia: el carrito no ofrece envío y la API lo rechaza. Antes no se publicaban porque la normativa no permite
publicitarlos ni venderlos a distancia sin receta: el usuario lo decidió sabiendo
ese riesgo, y sigue pendiente confirmarlo con alguien que conozca la normativa de
cada provincia.

**Productos del catálogo (SISTEMA-163, 17/12/2026).** De entrada se muestra todo, y en
Configuración → "Productos del catálogo" → "Elegir qué se oculta" la farmacia saca:

- **Productos sueltos**, buscados por nombre o código.
- **Categorías enteras**, con todas sus subcategorías a cualquier profundidad. El árbol se
  resuelve en cada pedido (`conSubcategorias`), así que una subcategoría creada o movida
  después queda oculta sin volver a guardar.
- **Laboratorios enteros.** Un producto sin categoría o sin laboratorio se sigue viendo.
- **Blísteres de cajas abiertas** (`hideOpenedBoxUnits`, prendido de entrada, también en
  los catálogos que ya existían): los productos que salen de abrir una caja (destino de
  `Product.splitTargetProductId`, SISTEMA-103), para que no se publique el blíster x10
  junto a la caja.

Se guarda aparte de la configuración general (`GET/PUT
organizations/:organizationId/catalogo-online/productos-ocultos`, permiso
`CATALOGO_ONLINE_MANAGE`, auditoría `CATALOG_HIDDEN_PRODUCTS_UPDATED`); sólo se aceptan
ids de la farmacia. La regla está en la API (`catalogo-ocultos.ts`), dentro de
`productosVisibles` y del listado en SQL, así que vale para el listado, la búsqueda, las
ofertas, la vitrina y los banners, los favoritos, el carrito, el pedido y el chat. Los
pedidos y compras viejos siguen mostrando lo que se compró aunque hoy esté oculto.

Para elegir, el diálogo no baja el catálogo entero (SISTEMA-180): `POST
.../productos-ocultos/buscar` (`productos-para-ocultar.ts`) busca, filtra y cuenta en
el servidor y recibe lo elegido sin guardar, así «Sólo ocultos» muestra lo que se va a
guardar. En banners y en el diseño propio, el destino «Productos» también se busca en el
servidor (`useProductosDeDestino`).

El cliente nunca ve cantidades de stock, costos ni datos de la gestión: sólo
"hay / sin stock".

### Con muchos productos (SISTEMA-138)

El listado, las categorías, los laboratorios y el apartado Ofertas se arman en
PostgreSQL (`catalogo-online/catalogo-listado.ts`): la base filtra, cuenta y ordena,
y a la API sólo le llegan los productos de la página (60, o el múltiplo de las columnas que entran en esa pantalla: con 7, 63, para que la última fila quede completa; SISTEMA-187). Antes se traían los ids de
todos los productos con stock y se mandaban de vuelta en cada consulta: con más de
32.767 (tope de Prisma) el catálogo no abría, y con menos era lo más caro de cada
pantalla.

El buscador compara primero con un comodín en cada letra que puede llevar tilde, sobre
el texto sin convertir, y sólo quita las tildes de lo que puede coincidir. Encuentra lo
mismo que antes (712 búsquedas sobre 20.000 remedios reales, sin diferencias) en la
cuarta parte del tiempo. Ya no corta en 10.000 resultados.

## Precio

El mismo orden que Ventas: la lista del cliente (o la del catálogo), después su lista de
respaldo y por último Precio general. La API calcula el precio y el total al recibir el
pedido; el carrito del navegador es sólo una vista. Si el cliente envía el total que vio
y no coincide, el pedido se rechaza con "Los precios cambiaron" para que lo revise.

## Pedido

- Estados: `RECEIVED` (por confirmar) → `CONFIRMED` → `DELIVERED`; `RECEIVED` o
  `CONFIRMED` → `REJECTED` (con motivo que ve el cliente); el cliente cancela sólo
  mientras está `RECEIVED` (`CANCELLED`). Un pedido cerrado no cambia más.
- Número correlativo por organización (`CatalogSettings.lastOrderNumber`, con la fila
  bloqueada: dos pedidos a la vez no repiten número).
- `requestId` + huella del contenido: reenviar el mismo pedido devuelve el original; el
  mismo id con otro contenido es 409.
- La farmacia decide con el estado que vio (`expectedStatus`): si otro empleado lo
  cambió antes, 409.
- **No pasa por caja ni por cuenta corriente.** Por defecto tampoco mueve stock: al
  entregarlo se registra la venta en Ventas. Con el switch **Descontar stock al
  entregar** (Configuración), al marcarlo entregado se descuenta el stock de la
  sucursal en la misma transacción: lotes por vencimiento, sin vencidos, con
  `InventoryMovement` `ADJUSTMENT_OUT` y `referenceType = CATALOG_ORDER`. Si falta
  stock de algún producto no se entrega nada (409). El pedido guarda
  `stockDeductedAt`; en ese caso no se carga en Ventas (se descontaría dos veces).
- **Lista de la farmacia** (27/12/2026, SISTEMA-211): a todo el ancho, de a 10 pedidos
  por página; al tocar uno se abre su detalle en una ventana, donde se confirma, rechaza
  o entrega. `GET catalogo-online/pedidos` recibe `pagina`, `porPagina` y `pedido` (el de
  «Ver pedido», aunque esté en otra página) y devuelve `total`. Sin `pagina` sigue
  devolviendo los últimos 200. Al confirmar, entregar o rechazar se avisa en la misma
  ventana y queda «Listo»: el paso siguiente no aparece bajo el mouse (SISTEMA-211).
- La lista de la farmacia se actualiza cada 20 s y "Mis pedidos" del cliente cada
  15 s y al volver a la pestaña o a la app.
- **Aviso de pedido nuevo** (02/12/2026, SISTEMA-132, pedido del usuario: "como lo
  hace la droguería", DRO-12). Para quien tiene `SALE_READ`:
  - **Numerito ámbar** en **Catálogo online** del menú (en **Pedidos** si la farmacia
    ve los pedidos juntos, `PEDIDOS.md`): los pedidos que llegaron desde la última
    vez que ese usuario abrió la lista, sin los cancelados. Con el menú contraído
    queda sobre el ícono; más de 99 dice "99+".
  - **Aviso chico** abajo a la derecha, "Llegó un pedido del catálogo · N° ·
    cliente", con **Ver**; se va solo a los 3 s (se queda con el mouse encima).
  - Abrir la lista (la pestaña Pedidos o la pantalla Pedidos) los marca como vistos.
    Los que llegaron desde la visita anterior muestran **"Nuevo"** un momento.
  - Se consulta cada minuto, al volver a la ventana y al abrir o cerrar la lista.
    `GET catalogo-online/pedidos/sin-ver` (`cantidad`, `ultimos`) y
    `POST catalogo-online/pedidos/vistos`; se guarda por usuario en
    `CatalogPedidosVistos`. La primera consulta de un usuario arranca en cero.
- Todo cambio queda en `AuditLog` (`CATALOG_ORDER_*`; los del cliente con `actorId`
  nulo y el `portalUserId` en `after`).

## Usuarios y sesión del portal

- `CatalogPortalUser`: atado a un `Customer` de la misma organización; correo único por
  organización (se guarda en minúsculas); contraseña con argon2. No es un `User` y no
  entra a la gestión.
- Sesión en `CatalogPortalSession` (la base, no la memoria: vale en las dos copias de la
  API). Cookie `gestion_catalogo`, `httpOnly`, `SameSite=Strict`, ruta
  `/api/v1/catalogo`, 30 días deslizantes. Guarda sha256 del secreto.
- Desactivar al usuario o cambiarle la contraseña cierra sus sesiones.
- Límite de intentos de ingreso: el mismo `LimiteDeLogin` de la gestión, con clave
  `catalogo:<slug>:<correo>`.

## Registro de clientes y Google (SISTEMA-172, 19/12/2026)

Cualquier persona se puede crear un usuario desde el catálogo, con correo y contraseña o con
Google, si la farmacia prende **Los clientes pueden crearse un usuario** en Configuración
(`CatalogSettings.selfSignupEnabled`, prendido de entrada, también en los catálogos que ya existían, por decisión del usuario). Decisiones del usuario: un solo
SMTP de la plataforma, entra apenas confirma el correo (sin aprobación) y Google en la misma
tarea.

**Con correo.**

1. "Creá tu cuenta" (`/<slug>/registrarme`): nombre, correo y contraseña (8 o más).
2. La API guarda un registro pendiente (`CatalogPortalSignup`, argon2 y sha256 del link) y
   manda un correo con `/<slug>/confirmar?token=…`. Vale 24 h; registrarse otra vez con el
   mismo correo reemplaza el link.
3. Al abrirlo, en una transacción: se crea un **Cliente** (nombre, correo de facturación, sin
   lista propia ni cuenta corriente, nota "Se registró en el catálogo el dd/mm/aaaa"), su
   **usuario del portal** (`signupSource = EMAIL`) y la sesión, y se borra el pendiente. Hasta
   ese momento no hay cliente: los correos que nunca se confirman no llenan Clientes.
4. Auditoría sin actor: `CUSTOMER_CREATED` (`origen: CATALOGO`) y
   `CATALOG_PORTAL_USER_SIGNED_UP`.

**No se averigua quién es cliente.** Registrarse con un correo que ya tiene usuario responde
lo mismo ("Revisá tu correo") y al dueño le llega "Ya tenés usuario" con los links para
ingresar o recuperar la contraseña. "Olvidé mi contraseña" con un correo desconocido también
responde lo mismo y no manda nada. Los correos salen sin esperar (`enviarSinEsperar`), así la
respuesta tarda igual; una falla del SMTP queda en el log de la API.

**Con Google** (Google Identity Services). El botón de Google devuelve un token firmado (ID
token) y la API lo verifica con `google-auth-library` contra `GOOGLE_CLIENT_ID` (firma,
destinatario y vencimiento; no lleva secreto). Exige el correo confirmado en Google. Después:

- ya vinculado (mismo `googleSub`): ingresa, aunque el registro esté cerrado;
- hay un usuario con ese correo, también uno creado por la farmacia: se le vincula la cuenta
  (`CATALOG_PORTAL_GOOGLE_LINKED`) e ingresa. Si ya tenía otra cuenta de Google, 409;
- nadie con ese correo y registro abierto: Cliente y usuario sin contraseña
  (`signupSource = GOOGLE`); con el registro cerrado, 403.

Un usuario sin contraseña que intenta entrar con contraseña recibe el mensaje de siempre; con
"Olvidé mi contraseña" se arma una.

**Olvidé mi contraseña** (`/<slug>/olvide` → correo con `/<slug>/restablecer?token=…`):
`CatalogPortalToken`, 1 h y una sola vez. Al guardar la nueva se usan todos sus links
pendientes, se cierran sus sesiones (`CATALOG_PORTAL_PASSWORD_RESET`) y queda ingresado.

**Topes.** Hasta 3 correos por dirección y 60 por farmacia cada 15 minutos
(`limite-correos.ts`, en memoria de cada copia de la API): detrás del proxy todos los
clientes llegan con la misma IP. Los pendientes y links vencidos hace más de un día se borran
en cada registro o pedido de recuperación.

**Configuración del servidor** (una para todas las farmacias):

- `SMTP_HOST`, `SMTP_PORT` (465 por defecto), `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`,
  `SMTP_FROM`. El remitente es `"<nombre del catálogo>" <SMTP_FROM>`. Para empezar alcanza
  Gmail con verificación en dos pasos y una contraseña de aplicación (unos 500 correos por
  día); se puede pasar a Brevo, Resend o SES cambiando sólo las variables. Sin SMTP: en la PC
  el correo con el link se escribe en el log de la API (`docker logs`); en producción no se
  ofrecen el registro con correo ni "Olvidé mi contraseña" (sólo Google, si está).
- `GOOGLE_CLIENT_ID`: Google Cloud Console → proyecto → pantalla de consentimiento OAuth
  (externa, publicada) → Credenciales → ID de cliente OAuth → Aplicación web. En **Orígenes
  de JavaScript autorizados** va el sitio del catálogo de cada ambiente
  (`http://localhost:5175`, `https://preprod-catalogo-sistema-de-gestion.netlify.app` y el
  de producción). No hace falta URI de redirección. Como todas las farmacias usan el mismo
  sitio (`/<slug>`), alcanza con un origen por ambiente; un dominio propio por farmacia habrá
  que agregarlo ahí.
- `CATALOGO_ORIGIN`: los links de los correos se arman con él, nunca con el `Origin` del
  pedido (cualquiera podría cambiarlo y llevarse el token).
- En la PC con Docker van en `.cache/docker-local/correo.env` (fuera de git).

La portada manda `registro` (`abierto`, `conCorreo`, `recuperar`, `googleClientId`) y la
pantalla de ingreso muestra sólo lo que hay. Configuración informa `correoConfigurado` y
`googleConfigurado`; Usuarios del portal muestra cómo se creó cada usuario.

Código: `catalogo-online/registro-portal.service.ts` (y `registro-portal.ts`,
`google-portal.ts`, `limite-correos.ts`), `correo/`; en el sitio, `pagina-registrarme.tsx`,
`pagina-contrasena.tsx`, `boton-google.tsx`.

## Varias sucursales (SISTEMA-173, 19/12/2026)

Para farmacias con varias sucursales (por ahora en Posadas, Misiones), cada una con sus
productos y su stock. Pedido del usuario: el cliente ve el stock de la sucursal que le queda
más cerca, retira en la que elige o recibe el envío de la más cercana que llega, y los pedidos
y los mensajes le llegan sólo a esa sucursal.

**Configuración → Sucursales del catálogo** (`CATALOGO_ONLINE_MANAGE`, se guarda aparte; no
aparece si la farmacia tiene una sola sucursal):

- **Una sucursal para todo** (`CatalogSettings.branchMode = UNICA`, el de siempre y el de todos
  los catálogos que ya existían): como hasta ahora, el stock y los pedidos son de la "Sucursal"
  de la configuración.
- **Cada cliente compra en su sucursal** (`VARIAS`): una tarjeta por sucursal con "En el
  catálogo", "Retiro en la sucursal", "Envío a domicilio" y "Hasta cuántos km" (en línea recta;
  vacío, sin límite), en `CatalogBranch`. Cada sucursal prendida tiene que tener su
  **ubicación**: "Marcar en el mapa" abre un mapa (OpenStreetMap) con "Buscar" la dirección,
  "Estoy en la sucursal" y tocar el mapa; el punto se guarda en `Branch.latitude/longitude`.
  Los interruptores de siempre "Retiro" y "Envío a domicilio" siguen mandando sobre los de
  cada sucursal. La "Sucursal" de la configuración pasa a ser la principal (la de las ofertas
  mientras el cliente no eligió). Auditoría: `CATALOG_BRANCHES_UPDATED`.

**Qué ve el cliente** (con `VARIAS`):

- Sin elegir sucursal (o sin dar la ubicación): los productos activos en alguna de las
  sucursales del catálogo, con el stock sumado. "Mostrar productos sin stock", el semáforo y
  "disponible" miran la suma.
- Con una sucursal elegida: sólo esa sucursal (archivados, stock, semáforo, disponible y
  ofertas de esa sucursal).
- La primera vez, **el navegador pregunta la ubicación** y queda la sucursal más cercana, con
  el aviso "Te mostramos Centro, la sucursal más cercana · Cambiar". No se vuelve a preguntar
  sola; si el permiso está bloqueado no se pregunta.
- En el encabezado, al lado del logo, un botón dice lo elegido: "Retiro en Centro · San Martín
  2180", "Envío desde Centro · Junín 2000", "La más cercana · Centro" o "¿Cómo lo recibís?". En
  el celular va en un renglón debajo del encabezado. Abre **"¿Cómo querés recibir tu pedido?"**:
  - _Envío a domicilio_: dirección con "Buscar", "Usar mi ubicación" y un mapa para mover el
    punto. Dice qué sucursal lo envía (la más cercana que llega) o que ninguna llega y ofrece
    retirar en la más cercana.
  - _Retiro en sucursal_: las que hacen retiro, de la más cercana a la más lejana (con la
    distancia si dio la ubicación), con dirección y teléfono.
  - "Ver productos de todas las sucursales" quita la elección.
- Lo elegido se guarda en el navegador (`catalogo-entrega:<slug>`) y, con sesión, en el
  usuario del portal (`preferredBranchId`, `deliveryMode`, `deliveryAddress`, punto): en otro
  dispositivo arranca con eso. Cambiar de sucursal vuelve a cargar productos, precios y carrito.
- Carrito: la entrega sale de lo elegido ("Cambiar" abre el mismo panel). No se confirma sin
  sucursal ni, con envío, sin la dirección marcada.

**Pedido.** La sucursal viaja en el encabezado `X-Catalogo-Sucursal` de cada pedido del
sitio (un middleware la deja a mano de `catalogo(slug)`; una id que no es del catálogo se
ignora). Con `VARIAS` el pedido exige sucursal elegida; retiro, que la sucursal haga retiros;
envío, que haga envíos y que el punto quede dentro de su radio ("La sucursal Centro no llega a
tu dirección (a 7,2 km). Elegí retiro u otra sucursal."). Se guardan `branchId` y el punto
(`CatalogOrder.deliveryLatitude/Longitude`); Mis pedidos dice la sucursal y la gestión ofrece
"Ver en el mapa" (Google Maps). Reintentar el mismo pedido con otra sucursal es 409.

**Mensajes y avisos por sucursal.** Una conversación por cliente **y sucursal**
(`CatalogChat.branchId`; las que ya existían quedaron en la sucursal del catálogo). El cliente
le escribe a la sucursal elegida; sin elegir, el chat le pide "Elegir sucursal". El asistente
contesta con el stock de la sucursal de la conversación.

**Cada sucursal ve lo suyo** (pedido del usuario): en la gestión, quien no tiene el permiso
**"Ver pedidos y mensajes de todas las sucursales"** (`CATALOGO_TODAS_SUCURSALES`, migración
`20261219150000`) ve sólo los de **la sucursal en la que está trabajando** (la elegida arriba a la
derecha; la gestión la manda en el encabezado `X-Sucursal-Actual`), aunque tenga varias asignadas.
Vale para la bandeja de Mensajes, el numerito y el aviso de mensaje nuevo, los pedidos del
catálogo (también en la pantalla Pedidos), el numerito y el aviso de pedido nuevo, y "Que conteste
el asistente". Una conversación o un pedido de otra sucursal responde 404. El permiso lo tienen de
entrada los roles Dueño y Administrador; el dueño se lo puede dar a cualquier rol en Roles →
Catálogo online. Con el permiso se ven todas las sucursales de la farmacia y aparece el filtro
"Sucursal". Si la gestión no dice en qué sucursal se trabaja, se ven las asignadas al usuario.
Lo que aprendió el asistente sigue siendo de toda la farmacia.

**Datos de la sucursal desde el catálogo.** El popup de cada sucursal ("Datos y ubicación") edita
también nombre, dirección, ciudad, provincia y teléfono (los de Organización). Al tocar el mapa o
usar la ubicación, la dirección de ese punto se completa sola (Nominatim `/reverse`; rutas
`GET …/catalogo-online/direcciones/punto?lat&lng` y `GET catalogo/:slug/direcciones/punto`).

**Direcciones a puntos.** Primero OpenStreetMap (Nominatim) y, si no encuentra, Georef (la API
de direcciones del Gobierno). Se eligió Georef con el usuario, pero al probar tiene las calles
de Posadas sin alturas (de 9 direcciones reales encontró 1); Nominatim encontró las 4 probadas
con la altura exacta. Las dos son gratis y sin clave. Nominatim pide identificarse, no más de un
pedido por segundo y no buscar letra por letra: se busca al tocar "Buscar", los pedidos salen
de a uno, lo encontrado se guarda un día en memoria y hay un tope de 30 búsquedas por minuto
por catálogo. El cliente siempre puede corregir el punto en el mapa. Variables opcionales:
`NOMINATIM_URL` y `GEOREF_URL`. Los mosaicos del mapa también son de OpenStreetMap
(`tile.openstreetmap.org`); si el uso crece hay que pasar a un proveedor propio.

Rutas: público `GET catalogo/:slug/sucursales?lat&lng`, `GET catalogo/:slug/direcciones?q=`,
`PUT catalogo/:slug/mi-ubicacion`; gestión `GET|PUT …/catalogo-online/sucursales`,
`GET …/catalogo-online/direcciones?q=`, `GET …/pedidos?sucursal=` y
`GET organizations/:id/mensajes?sucursal=`.

Código: API `catalogo-sucursales.ts` (reglas puras), `catalogo-sucursales.service.ts`,
`direcciones.ts`, `sucursal-pedida.ts`; gestión `catalogo-sucursales.tsx`,
`lib/catalogo-sucursales.ts`; sitio `boton-entrega.tsx`, `panel-entrega.tsx`,
`mapa-entrega.tsx`, `use-entrega.ts`, `lib/sucursal.ts`.

Pendiente: costo de envío por sucursal, horario del chat por sucursal, distancia por calles
(hoy en línea recta) y un catálogo "unificado" que pida a otra sucursal lo que falta.

## API

Gestión (`JwtAccessGuard`), bajo `organizations/:organizationId/catalogo-online/`:
`GET|PUT configuracion`, `GET|POST usuarios`, `PATCH usuarios/:id`, `GET pedidos?estado=`,
`POST pedidos/:id/(confirmar|rechazar|entregar)`, `GET|POST banners`,
`PUT banners/orden`, `PUT|DELETE banners/:id`, `GET|PUT logo` (SISTEMA-125).

**Logo del catálogo** (SISTEMA-125): Configuración → "Logo del catálogo". Por
defecto el catálogo usa el logo de la farmacia: el de Organización → Datos generales
(`ticketHeader.logoImage`, con su transparencia) o, si no hay, el del Comprobante A4; se
puede elegir uno propio (JPEG, PNG o WebP, hasta 60 KB). Hasta SISTEMA-189 todo pasaba a
JPEG, que no tiene transparencia, y el mismo logo salía con fondo en el catálogo. El botón
**Usar el de la empresa** está siempre (SISTEMA-133): saca el propio y el catálogo sigue al
logo de la gestión, también cuando se cambia; si la empresa no tiene logo, avisa que se cargue
en Organización. Antes de SISTEMA-189 ese botón guardaba una copia en JPEG: donde haya quedado
una, hay que tocarlo una vez más. El propio se guarda en la tabla `CatalogLogo` (aparte de `CatalogSettings`,
para que los bytes no viajen en cada lectura de la configuración) y queda en la
auditoría (`CATALOG_LOGO_UPDATED` / `CATALOG_LOGO_REMOVED`). La portada manda
`logoVersion`, que cambia la dirección de `GET logo` al reemplazarlo.

**Imágenes que el navegador guarda** (SISTEMA-189): las fotos, banners, stickers, imágenes del
diseño y el logo se guardan un día (`max-age=86400`) cuando la dirección trae su versión
(`?v=`), que cambia al reemplazar la imagen. nginx respeta ese permiso sólo para esas
direcciones; el resto de la API sigue en `no-store` (ver
[Publicar producción](PUBLICAR_PRODUCCION.md)).

**Ficha del producto sin tirones** (SISTEMA-189): la primera apertura se trababa por los
efectos que el navegador prepara recién al mostrarlos. La ficha no lleva desenfoque, sombra
grande, degradados ni fundidos, y en el celular no recorta las esquinas (`overflow-hidden` con
`rounded-*`): las redondea la cabecera. Sin freno de CPU, el peor cuadro pasó de 217-267 ms a
17-33 ms en tamaño celular y de 167-183 ms a 34-50 ms en compu.

**Pedido mínimo por usuario** (SISTEMA-125): Usuarios del portal → "Pedido
mínimo". Cada usuario del catálogo puede tener su propio monto, que reemplaza al
de la farmacia (más alto o más bajo); vacío, usa el de la farmacia. Vale según
"Aplica a" de la configuración. La portada, con el usuario ingresado, ya manda
su mínimo, y la API lo exige al confirmar.

**Eliminar un usuario** (SISTEMA-216, `DELETE usuarios/:userId`): pierde el acceso
en el momento (se cierran sus sesiones) y sale de la lista. La fila queda con
`deletedAt`, sin correo, contraseña ni Google, porque sus pedidos y mensajes la
nombran; la ficha en Clientes no cambia. El correo queda libre: si el registro
está abierto, esa persona puede volver a crearse un usuario. Para que no pueda,
se usa **Desactivar**.

Público, bajo `catalogo/:slug/`: `GET` (portada),
`GET productos?q&categoria&laboratorio&oferta&productos&stock&pagina&ids`
(categoría, laboratorio, oferta y productos: uno o varios ids separados por coma),
`GET categorias`,
`GET laboratorios`, `GET ofertas`, `GET productos/:id/imagen`,
`GET banners/:id/imagen`, `GET logo`, `POST ingresar`, `POST salir`,
`POST registrarse`, `POST registro/confirmar`, `POST google`, `POST recuperar`,
`POST restablecer` (SISTEMA-172),
`GET|POST pedidos`, `GET pedidos/:id`, `POST pedidos/:id/cancelar`,
`POST novedades`, `POST arrepentimiento` (SISTEMA-189),
`GET cuenta`, `GET cuenta/comprobantes/:saleId`, `GET cuenta/recibos/:movementId`
(ver "Mi cuenta").

Código: `apps/api/src/catalogo-online/`; gestión en `apps/web/src/catalogo-*.tsx`.

## Sitio del catálogo (`apps/catalogo`)

El cliente nunca entra a la web de la gestión: el catálogo es **otro sitio**, con su
propio código (React + Vite + Tailwind, como la landing) y sin nada de la gestión.
Si borra el final del link llega a la portada del catálogo ("Abrí el catálogo con el
link que te pasó la farmacia"), no a la pantalla de ingreso de la gestión.

Tres capas lo aíslan:

1. **Otro sitio**: no carga el código de la gestión ni su sesión.
2. **Proxy**: `apps/catalogo/public/_redirects` sólo reenvía `/api/v1/catalogo/*` a la
   API; cualquier otra ruta de la API no existe para ese sitio.
3. **CORS por ruta** (`apps/api/src/config/cors.ts`): el origen `CATALOGO_ORIGIN` sólo
   puede llamar a `/api/v1/catalogo/...`; la gestión sigue sólo con `CORS_ORIGIN`.

Y aunque llegara a la API, el usuario del portal no es un `User`: su correo y
contraseña no sirven para la gestión.

En la PC: `pnpm dev:catalogo` (puerto 5175); el lanzador de pruebas lo levanta solo.

**Dirección del sitio por ambiente (SISTEMA-120).** Test reusa la compilación de
la gestión de producción, así que la dirección no se fija al compilar: la web la
toma de `SITIOS_DEL_CATALOGO` (`apps/web/src/lib/catalogo-online.ts`) según el
sitio donde está abierta la gestión. Si se compiló con `VITE_CATALOGO_URL`, manda
esa. En la PC, `http://localhost:5175`. Un ambiente sin sitio publicado no muestra
un link roto: Configuración dice que todavía no está publicado. La farmacia elige
el final del link ("Final del link", único entre todas las farmacias).

**Test:** gestión `preprod-sistema-de-gestion.netlify.app` → catálogo
`preprod-catalogo-sistema-de-gestion.netlify.app`. `Publicar Preproduccion`
compila `apps/catalogo` desde `main` y deja `SUBIR-A-NETLIFY-CATALOGO-PREPROD`,
con `_redirects` que sólo reenvía `/api/v1/catalogo/*` a la API de test. Se sube
a mano a ese sitio de Netlify (nunca al de la gestión). Con el proxy, las llamadas
son del mismo origen y no hace falta `CATALOGO_ORIGIN`.

**Producción (publicada en v2.0.0, 22/12/2026):** gestión `farmatec.cosmostec.com.ar`
(sitio de Netlify `sistema-de-gestion22`) → catálogo `e-commerce.cosmostec.com.ar`
(las dos direcciones de la gestión están en `SITIOS_DEL_CATALOGO`, no hace falta `VITE_CATALOGO_URL`). `Publicar
Produccion` compila y prueba `apps/catalogo` en su copia aislada y deja
`SUBIR-A-NETLIFY-CATALOGO`, con el `_redirects` de `apps/catalogo/public` (sólo
`/api/v1/catalogo/*` a la API de producción). Si cambia el dominio, tocar `SITIOS_DEL_CATALOGO` y además:

- Subir esa carpeta al sitio de Netlify que tiene el dominio.
- Cargar `CATALOGO_ORIGIN=https://e-commerce.cosmostec.com.ar` en
  `/etc/gestion-api/environment` con `scripts/sincronizar-entorno.ps1` (los links de los
  correos se arman con él).
- Correo, Google y Mercado Pago: cuando haya credenciales (ver arriba y
  `docs/PUBLICAR_PRODUCCION.md`).

## Pendiente

- Convertir un pedido confirmado en venta del POS con un clic (hoy se carga a mano).
- Aviso al cliente (correo o WhatsApp) cuando cambia el estado, y aviso en la campana
  de la farmacia cuando llega un pedido.
- Vitrina: orden de marcas, categorías ocultas por tipo de cliente, color.
- Dominio o subdominio propio por farmacia.
- Revisión legal de qué productos de venta libre se pueden ofrecer.

## Ofertas

El catálogo usa el mismo motor de Ofertas que Ventas, con las ofertas de canal
"Catálogo online" o "Ambos" (`docs/OFFERS.md`). Todos los tipos sirven salvo la de
medio de pago.

- **Tarjeta:** la etiqueta de la oferta sobre la foto; los escalones se muestran
  completos (`x2 → 5% | x4 → 10%`).
- **Foto ampliada:** qué dice cada oferta ("Llevando 2 o más: 5% de descuento"),
  cuánto falta para el escalón siguiente y el ahorro con lo que ya está en el carrito.
- **Carrito:** `POST catalogo/:slug/cotizar` calcula en el servidor precios, descuentos,
  avisos ("Agregá 1 más y llevás 10% de descuento") y las ofertas de toda la compra
  ("desde $X"). El cliente ve lista tachada, precio con oferta, ahorro y total.
- **Pedido:** al confirmarlo la API vuelve a calcular con las ofertas bloqueadas (el
  tope no se pasa con dos pedidos a la vez), guarda el descuento por renglón
  (`CatalogOrderItem.discountMinor`, total = precio × cantidad − descuento) y la foto
  de cada oferta aplicada (`CatalogOrderOffer` + `CatalogOrderOfferItem`, como
  `SaleOffer`). Un cambio posterior de la oferta no cambia el pedido.
- Las unidades de los pedidos cuentan para el tope total de la oferta.
- Ventas no aplica las ofertas que son sólo del catálogo: para que el precio del
  pedido valga al entregarlo, usar "Descontar stock al entregar".

## Vitrina: banners, avisos y filtros (SISTEMA-124)

Viene de lo que se hizo en el sistema de droguerías (DRO-20 y parte de DRO-25),
adaptado a farmacias.

**Gestión.** Catálogo online → pestaña **Vitrina**, entre Usuarios del portal y
Configuración, para quien configura (`ORGANIZATION_MANAGE`).

- Franjas de aviso: hasta 5, de hasta 120 letras, con la separación entre ellas
  (Juntos, Normal, Separados, Muy separados) y vista previa. Se guardan con
  "Guardar avisos" (el PUT de configuración; sin los campos, no cambian).
- Banners: hasta 10, con imagen JPEG apaisada (se prepara en el navegador: hasta
  2400 × 1200 px y 400 KB desde SISTEMA-143, antes 1600 px y 300 KB), nombre y a
  dónde lleva al tocarlo. Desde SISTEMA-125 (28/11/2026, pedido del usuario: "tiene
  que ser más abierto") el destino puede tener uno o varios elementos:
  - **Ofertas**: "Todas las ofertas" (abre el apartado Ofertas, también con las
    que se creen después) o una o varias ofertas del catálogo (canal Catálogo
    online o Ambos, no terminadas), marcadas en tarjetas;
  - **Productos**: uno o varios (con uno solo se abre su ficha; con varios, la
    lista con esos productos);
  - **Laboratorios** o **Categorías** activos: uno o varios (la lista muestra los
    productos de todos);
  - **Búsqueda**;
  - a ningún lado.

  Hasta 50 elementos por banner, sin repetir. Se guardan en
  `CatalogBanner.linkValues`; los banners de antes conservan su único id en
  `linkValue` y siguen andando igual. Si uno de los elegidos no existe o no se
  publica, la API rechaza el banner entero. En el catálogo, los filtros de la
  dirección aceptan varios ids separados por coma (`laboratorio=a,b`,
  `categoria=…`, `oferta=…`, `productos=…`), la etiqueta del filtro dice "Bayer y
  Roemmers" o "Bayer, Roemmers y 2 más" y la columna marca todos los elegidos.

- **Imagen para celular (SISTEMA-140, opcional).** En el teléfono la imagen
  apaisada (3 a 1) queda de unos 130 px de alto y el texto no se lee. Cada
  banner puede llevar una segunda imagen, cuadrada o vertical (recomendada
  1080 × 1350, 4 a 5; la API acepta hasta 1200 × 1600 px y 300 KB) en
  `CatalogBanner.mobileContent` (`hasMobileImage` dice si tiene, sin leer los
  bytes). Al editar, sin el campo `mobileImage` no cambia y con `null` se
  quita. El catálogo público recibe `conCelular` y pide
  `GET .../banners/:id/imagen?celu=1` sólo en pantallas de hasta 767 px:
  - si algún banner tiene imagen para celular, el carrusel pasa a 4 a 5 y los
    que no la tienen se ven sobre su misma imagen agrandada y desenfocada;
  - si no, el carrusel queda en 2 a 1, siempre de borde a borde, y cada
    apaisada muestra la parte que eligió la farmacia en "Qué parte se ve"
    (`CatalogBanner.mobileFit`: `IZQUIERDA`, por defecto porque ahí suele ir el
    texto, `CENTRO` o `DERECHA`). `ENTERA` no recorta pero se ve chica (3 a 1,
    o sobre su imagen desenfocada si otro banner pide más alto). El público la
    recibe como `encuadreCelular`.

  Las rutas de banners aceptan cuerpos de hasta 1 MB (antes 600 KB): dos
  imágenes de 300 KB en base64.

- Los banners se ordenan con flechas y se borran con confirmación en la fila.
  Ordenar cambia la versión de todos: quien edite después tiene que partir de la
  nueva (409 si no).
- Todo va en transacción, con bloqueo de la organización y auditoría
  (`CatalogBanner`: `CATALOG_BANNER_CREATED`, `CATALOG_BANNER_UPDATED`,
  `CATALOG_BANNER_DELETED`, `CATALOG_BANNERS_REORDERED`), sin la imagen.

**Quién ve qué.**

- Avisos y banners: quien puede ver el catálogo. Sin sesión, si el catálogo no
  pide ingresar. La imagen del banner sigue la regla de las fotos de producto.
- Si el destino ya no existe o no se ve (oferta vencida, laboratorio de baja,
  producto que dejó de publicarse), el banner se ve pero no lleva a ningún lado.
  Con varios destinos, lleva a los que todavía se ven; si no queda ninguno, a
  ningún lado.
  "Todas las ofertas" lleva sólo si hay alguna vigente.
- Ofertas destacadas, la lista de ofertas y "todas las ofertas" sólo con precios
  a la vista (sin precios, no hay ofertas vigentes).
- Un producto de venta bajo receta puede ser destino si la farmacia los publica (SISTEMA-127).

**Sitio del catálogo.**

- La cinta de avisos va debajo del encabezado. Corre sin fin, no se frena con el
  mouse y sigue corriendo aunque el sistema pida menos animaciones (SISTEMA-137:
  en PCs viejas o con «mejor rendimiento» Windows lo pide y la cinta quedaba quieta).
- En inicio y Ofertas el contenido usa hasta 1920 px. El resto de las páginas
  sigue en `max-w-6xl`.
- Tres columnas en pantallas anchas:
  - a la izquierda, filtros: Ofertas (si hay), Categorías en árbol y Laboratorios
    con buscador y su propia barra;
  - al centro, el carrusel, el buscador y la grilla;
  - a la derecha, 4 ofertas destacadas con stock, una por fila.

  Las columnas de los costados acompañan al bajar y terminan a la misma altura.

- El carrusel pasa con fundido cada 6 s. Se frena con el mouse encima, con el foco
  adentro o con la pestaña oculta, y no se mueve solo si el sistema pide menos
  animaciones. Tocar un banner arma el filtro y baja a la grilla.
- Los filtros viven en la dirección (`?q=&categoria=&laboratorio=&oferta=`) y se
  ven como etiquetas con su cruz, más "Quitar todos".
- En el celular: buscador, categoría, laboratorio y "Con stock". "Con stock" sólo
  aparece si la farmacia muestra también los productos sin stock.
- Los productos sin foto muestran un ícono chico en lugar de las iniciales.
- Las barras de desplazamiento son las de la gestión.
- Monitores de 19" a 22" (11/12/2026, SISTEMA-139, como DRO-51 de la droguería):
  las columnas de la grilla salen del ancho de la propia grilla (container query),
  no de la pantalla. Cada tarjeta mide al menos unos 190 px: 2 columnas hasta 36 rem
  de grilla, 3 hasta 50 rem, 4 hasta 64 rem, 5 hasta 82 rem y 6 desde ahí. Antes, con
  filtros y Ofertas destacadas abiertos, a 1366 px entraban 4 tarjetas de 150 px.
  Hasta 1536 px los costados son más angostos (filtros 14 rem, Ofertas destacadas
  18 rem); desde ahí, 16 y 20 rem. La tarjeta de "Ver carrito" también es más
  compacta hasta 1536 px (19 rem de ancho, botón más bajo; desde ahí, 26 rem) y el
  chat sube según su alto.

## Forma de pago y venta al entregar (SISTEMA-129)

El cliente elige cómo paga al confirmar: las formas que acepta la farmacia (ver
abajo) o cuenta corriente (si la tiene habilitada). Con forma de pago, marcar el pedido
**Entregado** registra la venta (`SalesService.completeFromCatalog`): precios del
pedido, ofertas, puntos apartados y stock. Efectivo o transferencia entran a la caja
abierta de la sucursal o, sin caja, a Cobros pendientes; cuenta corriente suma a la
deuda. Ya no hace falta cargarlo a mano en Ventas; los pedidos anteriores, sin forma de
pago, siguen así.

**Factura al entregar (SISTEMA-207):** si la empresa factura, al marcar Entregado se elige
Factura o comprobante interno. Viene elegido el que la empresa puso para empezar cada cobro
(Organización → Facturación) y, si el pedido ya se pagó por internet, Factura.
La letra sale de los datos de facturación del cliente, que después la ve en Mi cuenta y en
Mis pedidos.

## Formas de pago configurables (SISTEMA-179, 20/12/2026)

Pedido del usuario: que cada farmacia elija cómo le pagan en el catálogo. Antes se
ofrecían siempre efectivo y transferencia, sin decir a dónde transferir.

**Gestión.** Catálogo online → Configuración → **Formas de pago** (permiso
`ORGANIZATION_MANAGE`; se guarda aparte con «Guardar formas de pago»,
`GET/PUT organizations/:id/catalogo-online/formas-de-pago`). Un interruptor por forma,
**todas apagadas de entrada** (también en los catálogos que ya existían):

| Forma         | Cuándo se ofrece                                                          |
| ------------- | ------------------------------------------------------------------------- |
| Efectivo      | Prendida. Pensada para farmacias con reparto propio.                      |
| Transferencia | Prendida y con al menos una cuenta (hasta 5: su banco, su Mercado Pago…). |
| Tarjeta       | Prendida, módulo Mercado Pago habilitado y cuenta conectada (etapa 3).    |
| Mercado Pago  | Prendida, módulo Mercado Pago habilitado y cuenta conectada (etapa 4).    |

**Publicar sin forma de pago** (SISTEMA-215): el servidor no lo deja, y antes la pantalla
mostraba el error al guardar (pasó 6 veces en producción). Ahora «Catálogo publicado»
lleva a «Cobros», y al guardar una forma de pago vuelve a General con la publicación
prendida, para tocar «Guardar» (`pasoParaPublicar`).

Con transferencia prendida se cargan las **cuentas para transferir**, una tarjeta por
cuenta con «Agregar otra cuenta» y «Quitar»: banco o billetera (es el título que ve el
cliente), CBU o CVU, alias, titular, CUIT y una aclaración. En cada una alcanza con el
CBU, el CVU o el alias; CBU y CUIT se revisan con sus dígitos verificadores mientras se
escriben. Las cuentas vacías no se guardan.

**Efectivo según la entrega** (SISTEMA-182, 21/12/2026): con Efectivo prendido aparecen
«Con envío a domicilio» y «Al retirar en el local» (`cashDeliveryEnabled` y
`cashPickupEnabled`, las dos prendidas de entrada: los catálogos que ya aceptaban efectivo
siguen igual). Al menos una tiene que quedar prendida. El carrito ofrece efectivo sólo
con la entrega elegida que lo acepta, y la API rechaza el pedido en efectivo con otra
entrega (`efectivoVale`).

**Cambiar la forma de pago** (SISTEMA-182): en Mis pedidos, un pedido «Recibido» que
espera el pago online (o la confirmación para pagarlo) muestra «Cambiar forma de pago».
El cliente elige otra de las que acepta el local para esa entrega, con las mismas reglas
que al pedir (`exigirFormaDePago`). No se puede con un pago abierto o cobrado: primero
se le pregunta al proveedor cómo terminó (`hayCobroEnCurso`) y, con el pedido
bloqueado, se vuelve a controlar. A efectivo, transferencia o cuenta corriente deja de
esperar el pago online; entre tarjeta y Mercado Pago sigue el mismo plazo. Queda en la
auditoría (`CATALOG_ORDER_PAYMENT_METHOD_CHANGED`). Ruta:
`POST catalogo/:slug/pedidos/:id/forma-de-pago`.

Una forma prendida que no se puede ofrecer dice por qué. Si el catálogo está publicado
y no tiene ninguna, la sección lo avisa. Para **publicar** hace falta al menos una (un
catálogo ya publicado no se despublica solo). Reglas en `catalogo-formas-pago.ts`
(puras) y `formas-pago-estado.ts` (las que leen la base).

**Catálogo.** La portada trae `formasDePago.disponibles` y, con sesión,
`formasDePago.cuentas`. El carrito muestra sólo esas (con una sola, ya elegida) y
la cuenta corriente si corresponde; sin ninguna, avisa que la farmacia todavía no
configuró cómo cobrar. Con transferencia el carrito dice una sola línea («Al confirmar te
mostramos las cuentas para transferir (Banco Macro o Mercado Pago)…»): las cuentas
alargaban tanto el carrito que había que bajar mucho para confirmar (pedido del usuario,
20/12/2026). Al confirmar, la pantalla del pedido muestra «Transferí $X a esta cuenta»
(o «a cualquiera de estas cuentas»), cada cuenta en **un solo bloque** con el banco de
título y «Copiar» en CBU/CVU, alias y CUIT, y «Adjuntar comprobante» (opcional;
`POST /catalogo/:slug/pedidos/:id/comprobantes?nombre=`, los bytes en el cuerpo, hasta
10 MB; foto o PDF, hasta 5 por pedido). Mis pedidos sigue mostrando las cuentas mientras
el pedido está sin cobrar, los comprobantes y «Pago recibido».

**Pedidos.** El detalle del pedido (pestaña Pedidos y pantalla Pedidos) muestra los
comprobantes (se abren en otra pestaña) y el botón **Pago recibido**
(`POST .../pedidos/:id/pago-recibido`, `CATALOG_ORDER_PAYMENT_RECEIVED` en auditoría).
«Marcar entregado» en una transferencia sin controlar pide confirmar el cobro y la deja
como pagada.

**A qué cuenta transfirió** (pedido del usuario, 20/12/2026: con varias cuentas la
farmacia no sabía dónde controlar). El pedido guarda una foto de la cuenta
(`CatalogOrder.transferAccount`: banco, CBU, alias, titular y CUIT), que no cambia si la
farmacia después edita sus cuentas:

- Con una sola cuenta queda indicada sola (al adjuntar el comprobante o al marcar el
  pago).
- Con varias, el cliente toca «Transferí a esta cuenta» en el bloque de la cuenta
  (`POST /catalogo/:slug/pedidos/:id/cuenta` con `posicion`,
  `CATALOG_ORDER_TRANSFER_ACCOUNT_SET`); la puede cambiar hasta que la farmacia controla
  el pago. Ya controlado, Mis pedidos dice «Transferiste a Mercado Pago · CVU terminado
  en 1239».
- La gestión muestra «Transferido a …». Si nadie la indicó, «Pago recibido» y
  «Marcar entregado» piden «¿En qué cuenta te llegó?» (las cuentas salen de
  `GET .../pedidos/cuentas-de-transferencia`, con `SALE_READ`); la API no marca el pago
  sin elegirla cuando hay varias.

Tarjeta (formulario seguro de Mercado Pago dentro del catálogo) y Mercado Pago (pagar
con la cuenta) se cobran online con la cuenta conectada de la empresa, habilitada para el
catálogo en Organización → Medios de cobro. Se pagan al enviar el pedido (o, con algo bajo
receta o sin stock, cuando el local lo confirma); si el local lo rechaza o el cliente lo
cancela, la plata vuelve sola. Cuotas, convenios y el detalle por proveedor: ver
`PAGOS_ONLINE.md` (SISTEMA-179, etapa 2).

## Mi cuenta (SISTEMA-124)

**Todos mis movimientos** (11/12/2026, SISTEMA-139, como DRO-39 de la droguería;
pedido del usuario): Mi cuenta es para **todos** los clientes con usuario, tengan o no
cuenta corriente o puntos. Este apartado muestra cada compra (con cómo se pagó:
efectivo, tarjeta, Mercado Pago, a cuenta corriente o parte y parte), cada pago de la
cuenta corriente con su recibo y cada devolución con nota de crédito (cuánto fue a la
cuenta y cuánto se devolvió). Arriba, los totales de lo que se ve (compraste, pagado en
el momento y devoluciones; a cuenta corriente y pagos de la cuenta sólo si se usó la
cuenta), con buscador y filtros por tipo y período. Mira todas las sucursales; trae las
últimas 300 compras y 100 devoluciones (`GET /catalogo/:slug/cuenta/actividad`,
`actividad-portal.ts`). Sin cuenta ni puntos, Mi cuenta abre directo acá; si no, es un
tercer apartado (`?seccion=todos`). La cuenta corriente sigue en su apartado con el
saldo.

Con el módulo de puntos y el canal Catálogo activo (SISTEMA-129), Mi cuenta también
muestra **Mis puntos** a cualquier usuario del portal, tenga o no cuenta corriente
(`user.puntos` en la portada). El carrito dice cuántos puntos suma la compra y deja
apartarlos en el pedido; se descuentan cuando la farmacia lo vende en Ventas. Ver
`PUNTOS.md`.

Viene de DRO-21 del sistema de droguerías. El cliente que ingresó y **tiene cuenta
corriente** (habilitada o con movimientos) ve su cuenta en el catálogo; a los demás
no se les muestra (la API responde 404). La portada lo indica en
`user.cuentaCorriente`.

- **Mi cuenta** arriba, junto a Mis pedidos; también en el menú del avatar y en la
  barra de abajo del celular ("Cuenta").
- Resumen: saldo, por pagar y vencido (en rojo si hay deuda vencida), crédito
  disponible, plazo y último pago.
- Pestañas **Por pagar**, **Pagos** y **Movimientos**, con el saldo después de cada
  movimiento.
- **Ver factura**: la factura de ARCA autorizada de la venta, con el diseño único de
  documentos (`DOCUMENTOS.md`), en un marco con "Imprimir o guardar PDF". Una venta
  sin factura no tiene documento para ver.
- **Volver (02/12/2026, SISTEMA-132):** el documento abierto desde un pedido de Mis
  pedidos vuelve a ese pedido ("Volver al pedido"); la dirección lleva `?pedido=<id>`,
  que se conserva al cambiar de hoja o recargar. Abierto desde Mi cuenta, o un
  recibo, vuelve a Mi cuenta.
- **Ver recibo**: el recibo de cada pago, con los medios, lo que canceló y el saldo
  después. Farmacias no numera los recibos ("Recibo s/n").
- Sale de los saldos de Cuentas corrientes, que siguen siendo la autoridad; la
  pantalla de Cuentas corrientes de la gestión no cambia.
- **Nunca** se muestran las notas internas, el motivo de los ajustes, quién cargó
  cada cosa ni la caja.
- Diferencias con la droguería: sin remitos ni pedidos enlazados, sin número de
  recibo y sin la ficha del cliente de DRO-18 (decisión del usuario: no tocar
  Cuentas corrientes).

## Carrito y pedido mínimo (SISTEMA-124)

Viene de DRO-25 del sistema de droguerías.

- **Carrito lateral**: "Ver carrito" (en una tarjeta blanca pegada abajo a la
  derecha, con la barra del mínimo) abre un panel a la derecha con los productos,
  sus ofertas, cantidades, "Vaciar carrito", subtotal, ahorro, total y "Finalizar
  pedido". El botón **Carrito** del encabezado sigue yendo a la página.
- **Página del carrito**: hasta 1440 px; productos en tabla (Producto, Precio
  unitario, Cantidad, Subtotal) y a la derecha Entrega y Resumen del pedido.
- **Pedido mínimo**: Configuración → "Pedido mínimo" y el monto
  (`CatalogSettings.minimumOrderMinor`). Se mide sobre el total a pagar, con las
  ofertas descontadas. Sin llegar, "Confirmar pedido" queda deshabilitado y la API
  lo rechaza.
- **Mínimo sólo para envío** (SISTEMA-125, `CatalogSettings.minimumOrderScope =
DELIVERY`): la barra dice "para el envío a domicilio" y que retirando no hay
  mínimo. El carrito lateral y la barra de la lista no frenan (todavía no se eligió
  la entrega); en la página del carrito frena sólo con "Envío a domicilio" y con
  "Retiro" la barra no se muestra. La API rechaza: "El mínimo para envío a domicilio
  es de $X: te faltan $Y. Podés retirarlo en la farmacia."
- Se mantiene lo de farmacias: "Retiro en la farmacia" y "Envío a domicilio", y
  sin topes de stock por producto (eso es de la droguería).

## Lo que vino de la droguería (30/11/2026, SISTEMA-127)

Traído de DRO-28 a DRO-33 del sistema de droguerías, adaptado a farmacias.

- **Ícono de la pestaña sin parpadeo** (DRO-30/33): `index.html` pone el último
  logo que vio ese navegador para ese catálogo (`localStorage`
  `catalogo-icono:<dirección>`) o uno transparente, hasta que llega la portada.
- **`public/sw.js`** (DRO-28): el catálogo no usa service worker; si quedó el de la
  gestión (se subió la carpeta equivocada), éste borra lo guardado, se da de baja y
  recarga.
- **Ofertas destacadas enteras** (DRO-28/29): siempre las 4, compactas, sin barra.
- **Letra Inter**, la misma de la gestión.
- **Filtros en Mi cuenta** (DRO-32): tipo de comprobante (facturas, recibos, notas de
  crédito, ajustes, compras), período (7/30/90 días, este mes) y búsqueda por número.
  "Ver pago" en lugar de "Ver recibo"; un pago dice qué canceló ("Pago de …").
- **Se puede pedir sin stock** (DRO-9): es `PreventaSettings.allowOutOfStock`, una sola
  regla para catálogo y preventa; se cambia desde Configuración del catálogo. Apagado,
  cada producto trae `disponible` (unidades en la sucursal), la tarjeta y la ficha no
  dejan sumar más ("No hay más disponibles"), el carrito avisa "Sólo hay N" y la API
  rechaza el pedido. Sin stock separado: disponible = stock de la sucursal.
- **Ficha del producto** al ampliarlo, con el formato de la gestión: nombre arriba,
  foto a la izquierda; a la derecha precio y stock ("Hay stock"; el número sólo sin
  pedir sin stock), marca, presentación, laboratorio, categoría, concentración, forma,
  principio activo y código de barras, las ofertas y el carrito.
- **Grupos de clientes** (DRO-30, sólo la parte de banners): se arman en Usuarios del
  portal → Grupos; el grupo es del cliente (`Customer.groupId`) y vale para todos sus
  usuarios. Cada banner elige "Qué clientes lo ven" (`customerGroupIds`; vacío =
  todos): sin sesión se ven sólo los de todos. Un grupo usado por un banner no se da de
  baja; dado de baja, sus clientes quedan sin grupo. No se trajeron la lista de precios,
  el pedido mínimo ni las ofertas por grupo de la droguería.

## Juegos (SISTEMA-132, 02/12/2026)

Apartado **Juegos** del catálogo (ruleta, raspadita y cajas) y pestaña **Juegos** en
Catálogo online de la gestión: tickets por compra, premios con probabilidades y canje de
códigos en el mostrador. El menú lo muestra si hay algún juego activo (`hayJuegos` en la
portada). Ver JUEGOS.md.

## En el celular y módulo Productos (SISTEMA-133, 05/12/2026)

Traído de la droguería (DRO-34 y DRO-36) y adaptado a farmacias: **sin PVP ni "Dto. PVP"** y nada mayorista.

**En el celular:**

- Los filtros (categoría, laboratorio, oferta, sólo con stock) se abren en una **hoja desde abajo** con un botón "Filtros" (`hoja-filtros.tsx`); los grupos se despliegan adentro.
- Franja de **Ofertas** que se desliza de costado, sin barra visible (`.sin-barra`), y la etiqueta de oferta en las tarjetas es corta (`lib/oferta-corta.ts`).
- La **ficha del producto** se abre como hoja desde abajo, con el botón de agregar fijo al pie; Esc la cierra sin cerrar lo que haya detrás. Se abre también desde las fotos del carrito y de los pedidos (`foto-con-ficha.tsx`).
- La barra del carrito queda fija abajo (`barra-carrito.tsx`) y la página deja lugar para que no tape nada.
- Sin `title` del navegador: los textos de ayuda usan los avisos propios (`aviso-flotante.tsx`, `lib/aviso.ts`).

**Varias fotos (23/12/2026, SISTEMA-184):** la tarjeta muestra la foto principal y, si hay más, cuántas son. En la ficha, tocar la foto pasa a la siguiente; también con las flechas, las miniaturas, el teclado o deslizando el dedo (`galeria-producto.tsx`). Cada producto trae los ids de las demás en `fotos` y se piden con `GET productos/:id/imagen?foto=<id>` recién al abrir la ficha.
La ficha suma talle, color y, si no hay código de barras, el código interno (`ficha.codigoInterno`). Los datos sin cargar no se muestran.

**Módulo Productos (lista):**

- Ruta `<slug>/productos` (`pagina-lista.tsx`). En pantallas anchas (≥ 1280 px) es una tabla: favorito, foto, producto con presentación (y la marca "Receta" si la pide), laboratorio, **Precio**, **Oferta** (etiqueta, precio con la oferta, hasta cuándo vale y los escalones), **Stock** y **Cantidad**. En pantallas angostas, cada producto es un renglón compacto con lo mismo.
- Filtros: búsqueda, categoría, laboratorio, oferta, **Con oferta**, **Favoritos** y **Con stock** (este último sólo si la farmacia muestra productos sin stock).
- **Dos interruptores aparte** (pedido del usuario: tener el semáforo sin la lista), en Catálogo online → Configuración, columna izquierda de los interruptores; los dos **apagados por defecto**:
  - "Lista de Productos" (`productListEnabled`): la pestaña, la lista y los favoritos. Apagado no hay pestaña ni favoritos y la API responde 404 a los favoritos. Los favoritos guardados se conservan.
  - "Semáforo de stock" (`stockLevelsEnabled`): el nivel de stock en tarjetas, ficha y lista. Prendido, debajo del interruptor se despliega la escala con los cortes. Apagado, la API no manda el nivel: las tarjetas muestran el cartel "Sin stock" de siempre y la lista dice sólo "Con stock" o "Sin stock".
- **Semáforo de stock:** el cliente ve el **nivel**, no las unidades: Sin stock, Bajo, Medio y Alto. Se calcula con lo que queda sin separar en la sucursal del catálogo y los cortes de la farmacia (`stockLowMax`, `stockMediumMax`; 10 y 50 por defecto; medio mayor que bajo). Regla pura: `catalogo-stock.ts`.
- **Favoritos:** cada usuario del portal marca productos con el corazón (`CatalogFavorite`) y los filtra. Sólo con sesión y sólo productos que el catálogo muestra.
- **Buscador** (Catálogo, Ofertas y Productos): nombre, marca, droga, laboratorio, presentación, concentración, forma, categoría y código de barras (desde 6 números). Palabras en cualquier orden, sin importar tildes ni mayúsculas (`catalogo-busqueda.ts`).
- **Ofertas escalonadas:** la API manda los `escalones` y `hasta`; la etiqueta corta dice "Por cantidad: hasta -25%" en vez de nombrar sólo el primer escalón.

API: `GET catalogo/:slug/productos` suma `laboratorio`, `stock` (`SIN`/`BAJO`/`MEDIO`/`ALTO`, sólo con el semáforo) y `favorito` (sólo con la lista), y acepta `favoritos=1`. `PUT` y `DELETE catalogo/:slug/favoritos/:productId` marcan y desmarcan (idempotentes). La configuración suma `productListEnabled`, `stockLevelsEnabled`, `stockLowMax` y `stockMediumMax`. La portada suma `productosHabilitado` y `semaforoHabilitado`.

No se trajo: PVP y "Dto. PVP", la lista mayorista, el botón Equivalentes de Preventa/Pedidos.

## Chat con los clientes y su asistente con IA (SISTEMA-135, 09/12/2026)

Traído de la droguería (DRO-39 a DRO-45) y adaptado a farmacia. Ver también
`ASISTENTE_GESTION.md` (la IA de la gestión, aparte).

- **Sólo con la sesión iniciada** (decisión del usuario): el botón del chat aparece
  cuando el cliente ingresó con su usuario del portal. Sin sesión no se ve (la API no
  manda el chat en la portada).
- **Configuración** (Catálogo online → Configuración → «Chat con los clientes»):
  texto de la burbuja, saludo, hasta 4 consultas rápidas, horario de atención, días
  especiales (cerrado u horario especial), WhatsApp opcional, stickers propios y el
  asistente automático (prendido o no, «fuera de horario» o «siempre», y cuántos
  minutos se calla después de que escribe alguien del equipo).
- **Sin la IA habilitada** (SISTEMA-194): si la plataforma no le habilitó la IA del
  catálogo a la empresa, Mensajes no ofrece «Que conteste el asistente» ni «Enseñar
  al asistente» (antes aparecían y daban error). La bandeja lo dice con `asistente`.
- **Mensajes viejos** (SISTEMA-137, de DRO-48 de la droguería: «se van acumulando
  muchos mensajes»): en la configuración del chat se elige borrar los mensajes de
  más de 7, 15, 30 o 90 días, o Nunca (lo de siempre; `chatRetentionDays` null). Se
  borra **toda la conversación vieja** (cliente, asistente y equipo). Desde SISTEMA-173 los
  catálogos nuevos arrancan en **7 días** (pedido del usuario); los que ya existían conservan lo
  que tenían. Se borran los mensajes con sus
  archivos, y la conversación que queda vacía; los pedidos que salieron del chat no
  se tocan. Sin tarea programada: se borra al abrir la bandeja de Mensajes o el
  chat del cliente (como mucho cada 10 minutos por organización), y no se toca un
  mensaje que el asistente todavía tiene que contestar. Lógica en
  `catalogo-chat-vencimiento.ts`.
- **Pedido a cuenta corriente con deuda vencida** (SISTEMA-137): si el cliente no
  tiene «Permitir seguir comprando con deuda vencida» y debe algo vencido, el
  pedido a cuenta corriente no se acepta y se le dice cuánto debe y que lo ve en
  Mi cuenta; puede elegir otra forma de pago. Ver `BUSINESS_RULES.md`.
- **Mensajes**: pestaña de Catálogo online (con los pedidos juntos, la del catálogo
  dentro de Pedidos). Los lee y contesta quien atiende los pedidos (`SALE_MANAGE`,
  desde SISTEMA-217) o administra (`PREVENTA_MANAGE`, `CATALOGO_ONLINE_MANAGE`), cada
  uno los de sus sucursales. Enseñarle al asistente y cambiar los stickers es sólo de
  quien administra. Para quien configura es la primera pestaña; para el resto va
  después de Pedidos. Una conversación por cliente; emojis,
  stickers y archivos (fotos, PDF, Excel, Word, CSV o texto, hasta 10 MB). Avisos en
  la campanita y numerito en el menú (ver `NOTIFICATIONS.md`).
- **Asistente automático**: contesta sólo si el superadmin habilitó la IA del
  catálogo (`Organization.iaCatalogoEnabled`) y la farmacia lo prendió
  (`chatBotEnabled`). Lo corre el worker (`CATALOG_CHAT_BOT_WORKER`). Contesta con
  los datos reales del sistema y las reglas de precio y visibilidad del catálogo de
  ese cliente:
  - productos (stock como nivel, precio, ficha, ofertas), alternativas con la misma
    droga, dosis y forma, y el prospecto tal cual (lo indica el médico o el
    farmacéutico; información médica igual que en la droguería, decisión del
    usuario);
  - sus pedidos del catálogo (estados como en Mis pedidos: Recibido, Confirmado,
    Rechazado, Entregado, Cancelado), su cuenta corriente y sus puntos. Si pregunta
    por su deuda y no tiene cuenta corriente, contesta que no debe nada y que cada
    compra se paga en el momento (SISTEMA-137);
  - un saludo («buenas») después de una pregunta que nadie contestó (por ejemplo,
    mandada con el asistente apagado) contesta esa pregunta con sus datos, para que
    la IA no la conteste a ciegas (SISTEMA-137);
  - el **comprobante de una compra**: farmacia no emite remitos; cada compra tiene su
    «Comprobante interno» y, si se facturó, su factura de ARCA. El asistente deja un
    botón que la abre en Mi cuenta (`?doc=factura` o `?doc=interno`). Si piden un
    remito, aclara que no hay y pasa el comprobante;
  - armar el carrito con una lista escrita o en un archivo (botón «Agregar al
    carrito»; nunca agrega solo) y repetir un pedido;
  - producto vencido o en mal estado: pide foto del producto y del comprobante, y lo
    revisa el equipo (no promete el cambio; una farmacia con otra política la carga
    como respuesta enseñada);
  - horario, cómo usar el catálogo y lo que le enseñó el equipo. Lo que no sabe queda
    en «No supo contestar».
- La IA no ejecuta nada: si escribe un número que no está en los datos, va el texto
  del sistema. Variables `CHAT_IA_*` (ver `DOCKER.md`).

## Diseño propio: "Opciones avanzadas" (SISTEMA-139, 11/12/2026)

Pedido del usuario: que cada farmacia pueda armar un catálogo distinto, "a su
gusto", tomando como idea páginas como la de GioFarma (carrusel de lado a lado,
accesos rápidos, categorías con imágenes, marcas, banners de promociones,
filas de productos). No se copia ningún sitio: son piezas que cada farmacia
combina.

**Dónde.** Catálogo online → Configuración → "Opciones avanzadas: diseño propio"
→ Abrir el editor (permiso `ORGANIZATION_MANAGE`). El editor ocupa toda la
pantalla: a la izquierda Secciones, Estilo y Encabezado; a la derecha el catálogo
de verdad mostrando el borrador (computadora o celular).

**Cómo se arma.** La página de inicio es una lista de secciones, de arriba hacia
abajo, que se agregan, ordenan, ocultan, duplican y borran:

| Sección           | Qué muestra                                                                 |
| ----------------- | --------------------------------------------------------------------------- |
| Carrusel          | Los banners de la Vitrina (alto bajo, medio o alto; de lado a lado o no).   |
| Accesos rápidos   | Hasta 8 íconos con título y texto (envíos, retiro, medios de pago…).        |
| Mosaico           | Hasta 18 tarjetas con imagen o color de la paleta, de 1 a 6 por fila.       |
| Grilla de banners | Hasta 12 imágenes propias, de 1 a 6 por fila, en 4 proporciones.            |
| Productos         | Todas las ofertas, algunas, categorías, laboratorios, productos o búsqueda. |
| Marcas            | Hasta 30 logos (o nombres) en fila que se desliza o en grilla.              |
| Imagen y texto    | Una foto, párrafos y un botón.                                              |
| Texto             | Título y párrafos.                                                          |
| Catálogo completo | La grilla de siempre con buscador y filtros (una sola vez).                 |
| Espacio           | Aire entre secciones, con o sin línea.                                      |

Cada sección tiene título, subtítulo, fondo (de la paleta: blanco, suave,
principal, degradé, ofertas, oscuro), espacio, ancho y qué grupos de clientes la
ven. Cada elemento (acceso, tarjeta, logo, banner, botón, enlace del menú) lleva
a: una página del catálogo, ofertas, categorías, laboratorios, productos (uno
solo abre su ficha), una búsqueda, una ventanita con texto (medios de pago,
preguntas frecuentes) u otra página web (sólo `https://`, en otra pestaña).

**Estilo:** letra de textos y de títulos (Inter, Montserrat, Poppins, Nunito,
Roboto Condensed, Playfair Display; vienen con el catálogo, sin pedir nada a
Google), forma de los títulos, esquinas, tarjetas de producto (borde, sombra o
planas), fondo de la página y ancho del contenido. Los colores siguen siendo los
de la paleta de la farmacia (`docs/COLORES.md`): el diseño nunca guarda colores
sueltos.

**Encabezado:** clásico o con un buscador grande al centro; con o sin el nombre;
y un menú propio (hasta 10 enlaces, alguno resaltado con el color de ofertas) en
una barra blanca o del color principal.

**Sin el catálogo completo en el inicio**, la grilla con filtros queda en
`/<slug>/buscar` y el menú muestra "Inicio" y "Catálogo". El buscador del
encabezado, "Ver todos" y los elementos que filtran llevan ahí (o bajan hasta la
sección, si está en el inicio).

**Borrador y publicado.** El editor guarda solo (un momento después de cada
cambio). Lo que está a medio completar no se manda (un banner sin imagen, un
destino sin elegir) y las secciones sin nada completo se guardan pero el cliente
no las ve; el editor lo avisa abajo ("No se va a ver"). Los clientes ven el
diseño recién al **Publicar**; "Volver al de siempre" deja de usarlo sin
borrarlo. Si dos personas editan a la vez, la segunda recibe "Alguien más cambió
el diseño" (versión por `updatedAt`, 409) y trae lo guardado. Publicar y volver
al de siempre quedan en auditoría (`CATALOG_DESIGN_PUBLISHED`,
`CATALOG_DESIGN_DEACTIVATED`); los guardados del borrador no (son muchos y no
cambian lo que ve el cliente).

Con el catálogo todavía sin publicar no hay vista previa (el sitio no lo muestra a nadie): el
editor lo explica y deja armar el diseño igual (SISTEMA-194).

**Vista previa.** La gestión pide un código (`POST .../diseno/vista-previa`, dos
horas; se guarda sólo su hash) y abre el catálogo con `?vista-previa=<código>`
en un marco. El catálogo trae el borrador con `GET
/catalogo/:slug/diseno/vista-previa?codigo=` y lo vuelve a pedir cuando la
gestión le avisa que guardó (`postMessage`). La sección que se abre en el editor (o el
encabezado, en esa pestaña) se remarca en la vista previa con su nombre y la
página baja hasta ella (`catalogo-diseno-marcar`). Pedir el código no cambia la
versión del borrador (se guarda sin tocar `updatedAt`): antes el primer guardado
daba "Alguien más cambió el diseño". Al publicar aparece "¡Publicado!" y el
editor se cierra solo, de vuelta a Configuración. Se ve aunque el catálogo pida
ingresar; los productos se ven según quien esté adentro. El cartel "Vista
previa del borrador" se va solo a los 4 segundos.

**Empezar con un ejemplo.** Reemplaza las secciones por un inicio como el de
las farmacias grandes: carrusel de lado a lado, cinco accesos en tarjetas,
diez categorías en mosaico de dos colores, marcas líderes, promos de a dos,
vidrieras de productos y tres tarjetas (pago, chat, pedidos); encabezado con
buscador y menú en color suave con los enlaces a la derecha. Viene completo y
sin imágenes (las promos son tarjetas de color, porque un banner pide imagen):
no deja avisos de "no se va a ver"; la farmacia después sube sus fotos.

**Pestañas del editor.** Inicio (secciones), Catálogo, Estilo y Encabezado.
Cada opción tiene un "?" que explica para qué sirve y qué cambia. En
Encabezado se elige el color de la barra del menú (`fondoMenu`: blanco, suave,
marca, degradé, acento u oscuro) y dónde van los enlaces (`alineacionMenu`:
izquierda, centro o derecha). En Catálogo (`paginaCatalogo`) se prende o
apaga el carrusel de arriba (y su alto: `altoCarrusel` bajo, medio o alto), la
columna de filtros y las ofertas destacadas de la página `/buscar`; se le pone
un título y un subtítulo propios, el texto del buscador vacío
(`textoBuscador`) y el tamaño de las tarjetas (`tarjetas`: chicas, normales o
grandes, que cambia cuántas entran por fila). El Estilo ya se aplica a todas
las páginas. Si el inicio tiene la sección "Catálogo completo", el enlace
"Catálogo" lleva ahí y manda la configuración de esa sección.

En la misma pestaña está la **franja de avisos** (`avisos`): si se ve, su
color (los mismos de la barra del menú; por defecto `MARCA`, el de siempre),
la velocidad de la cinta (`velocidad`: lenta, normal o rápida) y el tamaño de
la letra (`tamano`: chico, normal o grande).

**La franja y la barra de arriba usan la misma cinta (SISTEMA-200)**,
`apps/catalogo/src/cinta-corrida.tsx`, y los mismos controles en el editor
(`OpcionesDeCinta`): velocidad, separación y tamaño de la letra. La barra guarda
su `separacion` y su `tamano` en el diseño; la separación de la franja sigue en
la Vitrina, con sus textos. La franja elige **Dónde va**: debajo del menú (lo de
siempre) o **Arriba de todo** (`posicion: "ARRIBA"`). Arriba, si la barra
también se ve, no se apilan: el texto, la promo y los avisos pasan en una sola
cinta con el aspecto de la barra, y las redes quedan fijas. La cinta se frena
con el mouse sólo si hay algo para tocar. El diseño Tienda trae la franja
apagada y con «Arriba de todo»: al prenderla, los avisos entran en la barra.

Las secciones Productos y Marcas en fila (`modo: CARRUSEL`) pueden **pasar
solas** (`pasaSola`: no, lento, normal o rápido; por defecto no, como antes).
Productos avanza de a una tarjeta y al final vuelve al principio; Marcas pasa
en una cinta sin fin, como la franja de avisos, también si entran todas en la
pantalla. Las dos se frenan con el mouse encima o el foco adentro (Productos
también un rato después de tocarla), con la pestaña oculta; como la franja, andan aunque el sistema pida menos animaciones. Las marcas en fila quieta, si entran todas, quedan
centradas.

En Estilo, el ancho del contenido (`anchoContenido`) puede ser angosto (1152
px), medio (1440), ancho (1920) o **de lado a lado** (`COMPLETO`, sin tope), y
los márgenes a los costados (`margenes`: chicos, normales o grandes) se
eligen aparte. Con diseño propio, el encabezado, el pie y las páginas de
productos usan ese mismo ancho y esos márgenes; sin diseño, 1920 px como
siempre.
Se ve en todas las páginas. Los **textos** de la franja y los **banners** del
carrusel no son parte del diseño: son los de la Vitrina, y el editor los
muestra con las mismas piezas (`AvisosCatalogo` y `BannersCatalogo` de
`catalogo-vitrina.tsx`). Por eso se guardan al momento y los clientes los ven
sin publicar; el editor lo avisa al lado y le pide a la vista previa que
vuelva a traer la portada (mensaje `catalogo-portada-cambiada`). Diseños
guardados antes de estos campos los toman con sus valores por defecto
(izquierda; todo prendido; carrusel medio; sin textos; tarjetas normales;
franja a la vista en el color de siempre).

**Menú arriba y enlaces de siempre.** En Encabezado, con la disposición
Clásica, el menú de la farmacia puede ir **arriba** (`lugarMenu: ARRIBA`, en
la misma barra del encabezado, antes de los enlaces de siempre) o en su barra
de abajo (`BARRA`, por defecto). En el celular, y con la disposición
Buscador, siempre va en la barra, que se desliza. `enlacesDeSiempre: false`
oculta Inicio, Catálogo, Productos, Ofertas y Juegos; Mis pedidos, Mi cuenta
y el carrito se ven siempre. La barra del menú usa el mismo ancho y márgenes
que el encabezado. Cada enlace del menú puede llevar un **ícono** (`icono`, de la
misma lista que los accesos; `null` sin ícono, como los menús de antes) o un
**ícono propio** subido por la farmacia (`imagenIcono`, una imagen del diseño
que va en lugar del de la lista y cuenta como usada). Los **Accesos rápidos** también
aceptan un ícono propio (`imagenIcono`, opcional: los de antes no lo tienen).

**Comercial (antes "Empezar con un ejemplo").** Es el diseño de `DISENO_DE_EJEMPLO`
(`apps/web/src/lib/catalogo-diseno-ejemplo.ts`): el que armó la farmacia de
prueba, completo (inicio, estilo, encabezado, franja y página Catálogo), con
ids nuevos. Se elige desde "Empezar con un diseño" (ver abajo).

**Diseños de partida y predeterminado (SISTEMA-140).** Hay cuatro diseños para
tomar de base: **Básico** (`DISENO_BASICO`, el catálogo de siempre armado como
diseño: carrusel y grilla con filtros y destacadas; igual a `disenoInicial` de
la API), **Comercial** (`DISENO_DE_EJEMPLO`) y **Moderno**
(`DISENO_BIENESTAR`, `apps/web/src/lib/catalogo-diseno-bienestar.ts`: títulos
Playfair y texto Nunito, menú con el color de la farmacia, carrusel de lado a
lado, bienvenida en degradé, accesos en
círculo, "Comprá por necesidad", ofertas sobre fondo suave, rutinas, vidriera
en grilla, marcas y un cierre que invita al chat) y **Tienda** (`DISENO_TIENDA`,
`apps/web/src/lib/catalogo-diseno-tienda.ts`, SISTEMA-189: ver "Diseño Tienda"). Ninguno usa imágenes ni
productos puntuales, y si la farmacia ya tiene su menú lo conservan.

- **Empezar con un diseño** (en Inicio) abre una ventana con los cuatro,
  dibujados en miniatura, con su descripción y un switch **Predeterminado**
  (siempre hay uno: apagar el de otro vuelve a Básico). Usar uno lo pone en el
  borrador; los clientes lo ven recién al publicar.
- **Volver al de siempre** (arriba, siempre a la vista) no pregunta: vuelve al
  predeterminado. Si es Básico apaga el diseño propio (el catálogo de siempre;
  el borrador queda guardado) y se deshabilita cuando ya se ve el de siempre.
  Si es otro reemplaza el borrador y **lo publica al
  momento** (lo que se estaba armando se pierde si no se guardó en "Mis
  diseños").

**Vista previa que vence.** Cada vez que se abre el editor la API crea otro
código de vista previa y el anterior deja de valer (también vence a las dos
horas). Si la vista previa falla, el catálogo le avisa a la gestión
(`catalogo-vista-previa-vencida`) y el editor pide un código nuevo y recarga la
vista solo, como mucho una vez cada 15 segundos (SISTEMA-140).

**Colores propios del catálogo (SISTEMA-140).** El catálogo arranca con la
paleta de la farmacia (la de la gestión), pero en Estilo → **Colores** se apaga
"Usar los colores de la farmacia" y se eligen los colores del catálogo con
total libertad: un color principal (de los sugeridos o cualquiera) arma el
resto con `sugerirPaleta`, y cada uno de los cinco (principal, tres del degradé
y acento) se puede cambiar suelto. Se guardan en `estilo.colores` (cinco
`#rrggbb`; `null` = los de la farmacia) y el catálogo los aplica con
`paletaDelCatalogo`; no tocan la gestión. Además, el fondo de cada sección, el
color de cada tarjeta del mosaico, el fondo de la barra del menú y el de la
franja de avisos aceptan **Otro color**: cualquier `#rrggbb` además de los de
la lista (el texto pasa a blanco u oscuro según el contraste). Pendiente: las
muestras del editor (por ejemplo "Color principal") se pintan con la paleta de
la gestión, no con la del catálogo.

**Franja de avisos en Encabezado (SISTEMA-140).** Como se ve en todas las
páginas, su estilo se edita en la pestaña Encabezado (tercera parte, después de
encabezado y menú), no en Catálogo. En la vista previa se marca como "Franja de
avisos".

**Menú en el celular (SISTEMA-140).** La línea divisoria de la barra del menú
se oculta en pantallas chicas: en el teléfono quedaba cortada entre los
enlaces que se desplazan. Además, en el celular los enlaces son chips
redondeados un poco más chicos y la barra tiene más aire arriba y abajo (el
resaltado tocaba los bordes); en la compu no cambia.

**Impares al medio (SISTEMA-140).** En accesos rápidos, mosaico y grilla de
banners, mientras la grilla va de a dos columnas (en el celular), si la
cantidad es impar el último va centrado en lugar de quedar solo a la izquierda
(`ULTIMO_AL_MEDIO` en `apps/catalogo/src/lib/diseno.ts`). Las grillas de
productos no cambian.

El predeterminado se guarda por farmacia en `CatalogDesign.defaultBase`
(`SIEMPRE` = Básico, `EJEMPLO` = Comercial, `BIENESTAR` = Moderno, que se llamó Bienestar, `TIENDA` = Tienda) con
`PUT .../catalogo-online/diseno/base-predeterminada` (ORGANIZATION_MANAGE,
auditoría `CATALOG_DESIGN_DEFAULT_BASE_CHANGED`). Ese cambio no toca la versión
del borrador (`updatedAt` queda igual), para que el editor abierto siga
guardando sin dar "Alguien más cambió el diseño".

**Mis diseños.** Desde el botón "Mis diseños" del editor la farmacia guarda
hasta 5 copias con nombre del borrador (`CatalogSavedDesign`), las renombra,
les pone lo que está editando ("Reemplazar"), las borra o las **usa**: usar
pone el guardado en el borrador (con la versión del editor: si otra persona
lo cambió, 409) y no lo publica. Antes de copiar, el editor guarda lo último.
Los textos de la franja y los banners no se guardan (son de la Vitrina). Las
imágenes de un diseño guardado no se borran por falta de uso. Rutas:
`GET|POST /diseno/guardados`, `PATCH|DELETE /diseno/guardados/:id` y
`POST /diseno/guardados/:id/usar`, con ORGANIZATION_MANAGE.

**Imagen de fondo de una sección** (13/12/2026). En "Fondo, espacio y quién la
ve", además del color, cada sección puede llevar una imagen propia detrás de todo
el contenido (`fondoImagen`, id de imagen del diseño; opcional, las secciones de
antes no la tienen). Se recorta para llenar la franja (`cover`, centrada). El
color elegido se ve mientras carga y decide si los títulos van en blanco. Cuenta
como imagen usada del diseño (no se borra mientras esté).

**Enlaces del catálogo en la barra** (13/12/2026, SISTEMA-143). En Encabezado →
Menú de la farmacia, la farmacia elige uno por uno qué enlaces fijos van en la
barra: Inicio, Catálogo, Productos, Ofertas, Juegos, Mis pedidos y Mi cuenta
(`enlacesOcultos`). Así la barra puede quedar sólo con Inicio y sus categorías.
Mis pedidos y Mi cuenta siguen en el menú de la cuenta (el círculo con la
inicial) y el carrito se ve siempre. De los tachados, la farmacia elige cuáles
van también a ese menú (`enMenuCuenta`, "Tachados que van al menú de la
cuenta"): aparecen cuando el cliente inicia sesión, arriba de Mi cuenta y Mis
pedidos; los demás no se ven. Reemplaza en el editor a la llave "Enlaces de
siempre", que se sigue guardando (apagada con los cinco de siempre ocultos);
los diseños sin la lista la toman de esa llave.

**Imágenes con marco adentro** (13/12/2026, SISTEMA-144). Algunas imágenes
(sobre todo las generadas) ya vienen "en tarjeta": un borde liso con esquinas
redondeadas. En el catálogo ese borde se veía como un marco gris en cualquier
forma de tarjeta (el velo del título lo oscurece). Al subir una imagen del
diseño se detecta y se recorta (`lib/marco-de-imagen.ts`): sólo si el borde es
del mismo color en las esquinas y en el medio de cada lado, parejo (el lado más
ancho hasta 2,5 veces el más fino) y fino (hasta 8 % de cada lado), más lo que
se meten las esquinas redondeadas. Las fotos sin marco, los márgenes
desparejos (logos sobre blanco) y las imágenes con transparencia quedan como
están. Las ya subidas no cambian: hay que volver a subirlas. Además, el
encuadre "Entera" de las tarjetas llena lo que sobra con la misma foto
desenfocada, como los banners, en vez de franjas del color de la tarjeta.

**Más nitidez en las imágenes** (13/12/2026, SISTEMA-143). Los banners se
suben hasta 2400 × 1200 px y 400 KB (antes 1600 px y 300 KB; la API acepta lo
mismo) y las imágenes del diseño hasta 2400 px y 600 KB (antes 1600 px y 400
KB). Se prueba primero la medida más grande con buena calidad de JPEG; si no
entra en el peso, una medida más chica, en vez de comprimir de más. Con la
imagen para celular (300 KB) el pedido de un banner sigue entrando en 1 MB
(nginx y API). Las imágenes ya subidas quedan como estaban: para ganar nitidez
hay que volver a subirlas.

**Banners enteros en la compu** (13/12/2026, SISTEMA-143). El carrusel tiene
un alto máximo (360 px en el catálogo de siempre, 560 px con diseño propio) y
su forma la elige el diseño (Bajo 4 a 1, Medio 3 a 1, Alto 12 a 5), así que casi
nunca coincide con la del banner: recortarlo cortaba el logo o el texto (pasó
con Farmacia Líder de lado a lado). En la compu el banner se ve siempre entero
(`object-contain`) y lo que sobra se llena con el mismo banner agrandado y
desenfocado. En el celular sigue el encuadre de cada banner (SISTEMA-140).

**Encuadre de las fotos del mosaico** (13/12/2026). Si la foto de una tarjeta
no tiene la forma de la tarjeta, se recorta. Cada tarjeta elige qué parte se ve
(`encuadre`: ARRIBA, CENTRO, ABAJO; las de antes, CENTRO) o ENTERA, que no
recorta y deja el color de la tarjeta en los bordes. En el editor la muestra de
la imagen tiene la forma de la tarjeta y el mismo recorte que el catálogo, y la
ayuda dice la medida ideal para que no se recorte nada.

**Marca de lo que se edita.** En la vista previa, la parte que se está
editando lleva un recuadro y su nombre en una etiqueta al centro del borde de
abajo (arriba a la izquierda tapaba el logo).

**Imágenes.** Se suben ya achicadas (hasta 2400 px y 600 KB desde SISTEMA-143; las que tienen
transparencia, como los logos, en WebP o PNG; el resto en JPEG). Son
inmutables y **públicas** (`GET /catalogo/:slug/diseno/imagenes/:id`, con caché
de un año): son las mismas que cualquier cliente ve en el catálogo, sin datos de
nadie. Hasta 200 por farmacia; al publicar se borran las que no usa ni el
borrador ni lo publicado y tienen más de un día.

**Validación.** La API revisa todo el documento (`catalogo-diseno.ts`:
tipos, largos, cantidades, ids de imágenes y grupos de la farmacia, enlaces
`https`), y al mostrarlo resuelve cada destino como los banners de la Vitrina:
lo que el cliente ya no puede ver (una categoría vacía, un laboratorio sin
productos, Juegos apagado) no lleva a ningún lado.

Código: API `apps/api/src/catalogo-online/catalogo-diseno*.ts`; catálogo
`pagina-disenada.tsx`, `encabezado-diseno.tsx`, `lib/diseno.ts`; gestión
`catalogo-diseno-editor.tsx`, `catalogo-diseno-secciones.tsx`,
`catalogo-diseno-piezas.tsx`, `lib/catalogo-diseno.ts`. Tipos en
`packages/contracts/src/diseno-catalogo.ts`.

### Diseño Tienda y lo que suma al editor (SISTEMA-189)

Una tienda online completa, como las de las cadenas grandes. Todo lo que usa se puede elegir
en cualquier diseño. Son datos opcionales: si un diseño no los tiene, la API no los agrega y
el catálogo se ve como antes.

- **Encabezado**: barra fina arriba (texto, promo y redes; quieta o en movimiento, con tres
  velocidades y las redes siempre fijas, SISTEMA-198), logo grande que se achica al bajar,
  buscador con botón, pestaña con todas las categorías, enlaces que abren una lista (hasta 12),
  mayúsculas, "De punta a punta" (barra, menú y pie con todo el ancho, aunque el contenido sea
  más angosto) y la cuenta y el carrito como íconos. Al Catálogo se llega desde el menú de la
  cuenta y, sin ingresar, desde Categorías → "Ver todo" (SISTEMA-216).
- **Redes**: Facebook, Instagram, TikTok y YouTube, en Encabezado y en "Pie y más" (son las
  mismas). Sólo se acepta `https` del sitio de cada red. Son de la farmacia: cambiar de diseño
  no las borra.
- **Tarjeta de producto** (en Estilo, para todo el catálogo): centrada, cantidad con el botón al
  lado, texto del botón, descuento grande, cuotas y precio sin impuestos. Las cuotas son un texto
  que decide la farmacia: el valor se redondea para arriba y no cambia lo que se cobra. El precio
  sin impuestos lo calcula la API (`precio-sin-iva.ts`) y no sale si el producto no tiene su IVA.
- **Secciones**: banners en fila que se desliza, pegados, con un botón al centro, sin imagen
  (título sobre un color) y con "Ver legal"; productos con un banner al costado, puntitos y
  cartelito; mosaico en banda o botón; marcas sin recuadro; íconos rellenos.
- **Pie y más**: pie completo (novedades, columnas de enlaces, contacto, logos, arrepentimiento
  y línea final), ventana al entrar (una vez por día o en cada visita) y botón para volver arriba.

La plantilla no promete cuotas, descuentos ni envío gratis: eso lo escribe cada farmacia.

**Contactos.** Los mails de novedades y los pedidos de arrepentimiento quedan en `CatalogContact`
y se ven en Catálogo online → **Contactos**. La pestaña aparece si el pie publicado los pide o si
ya hay alguno, y pide el permiso de configurar el catálogo. El arrepentimiento le da al cliente un
código de trámite; marcarlo como atendido no cancela ni devuelve nada, eso se hace desde la venta.
El sistema no les escribe a los mails de novedades: se descargan en CSV. Los formularios tienen
tope por conexión y por mail. API de la gestión: `GET resumen`, `GET ?tipo&pagina`, `GET mails` y
`PATCH :id`, bajo `organizations/:organizationId/catalogo-online/contactos`.

Código: API `catalogo-diseno-tienda.ts`, `catalogo-diseno-piezas.ts`, `catalogo-contactos.*`;
catálogo `barra-superior.tsx`, `menu-desplegable.tsx`, `pie-diseno.tsx`, `ventana-entrada.tsx`;
gestión `catalogo-diseno-marco.tsx`, `catalogo-contactos.tsx`.

**En el celular (SISTEMA-201, 24/12/2026).**

- Con el logo grande, el buscador va al lado del logo; sólo si el logo es muy ancho baja al
  renglón siguiente. La cabecera, que queda fija, ocupa la mitad.
- Los accesos rápidos van de a tres (dos, cuatro o en tarjeta, de a dos).
- Los banners en fila (medios de pago) **pasan solos en el celular**, de a uno y sin cortarse al
  terminar. Es lo predeterminado, también en los diseños de antes: sin `pasaSolaCelular` toma la
  velocidad de la compu o, si ahí está quieta, 4 segundos. La empresa lo apaga o cambia en «En el
  celular se pasa sola»; el cliente la mueve con el dedo o la frena con el botón de pausa. En la
  compu no cambia.
- Los banners sin foto son más bajos y las bandas del mosaico quedan parejas.
- En la barra de abajo cada acceso ocupa según su nombre: con siete u ocho, en columnas iguales, los
  nombres se pisaban en pantallas de 360 px.
- Tienda trae la barra de arriba en movimiento, en todos los rubros. Con esa barra a la vista, el
  grupo de la franja se llama «Avisos en la barra de arriba»: no es otra cinta.

### Diseños con ejemplos (SISTEMA-194, 23/12/2026)

Cada diseño de partida (Básico, Comercial, Moderno y Tienda) trae 2 o 3 banners de ejemplo y, si
usa franjas de aviso, también de ejemplo, para que se vea terminado desde el primer momento.

- El diseño guarda sólo `ejemplos: { banners, avisos }`; los arma el catálogo
  (`apps/catalogo/src/lib/ejemplos.ts`) con dibujos en los colores de cada negocio. No se
  cargan en la vitrina ni ocupan lugar.
- Con el primer banner propio (o aviso propio) los de ejemplo dejan de verse. También se apagan
  desde el editor.
- Los textos dependen del rubro y de lo que el negocio tiene (ofertas, retiro, envíos). No
  prometen descuentos, horarios ni envíos que no estén configurados.
- El menú, los mosaicos y las marcas de la pañalera y del comercio son propios
  (`apps/web/src/lib/catalogo-diseno-rubro.ts`).

**Dibujos donde falta una foto (SISTEMA-204, 26/12/2026).** Con «Imágenes de ejemplo» prendido, los
mosaicos, promos, banners, «Imagen y texto» y el banner del costado de Productos que no tienen foto
muestran un dibujo acorde al rubro y al título (por ejemplo, un pañal, un perro o un perfume).

- Los 37 dibujos son SVG propios (`apps/catalogo/src/dibujos.tsx`), con los colores del negocio. Sobre fondo claro
  van en el color de la marca o en un tono pleno del color de la tarjeta, con los detalles en blanco, nunca en el
  casi negro del texto (`colorDelDibujo`, SISTEMA-205). No
  se descargan, no ocupan lugar y no representan productos reales.
- Cuál va en cada lugar lo decide `apps/catalogo/src/lib/dibujo-de-tema.ts` por el título, el
  destino y el rubro.
- La foto propia reemplaza al dibujo de ese lugar; los demás siguen. No se guarda nada en el diseño.
- Un producto sin foto muestra una pastilla sólo donde se venden medicamentos; en los otros rubros, un
  paquete.

**Descripción del producto (SISTEMA-204, 26/12/2026).** Al tocar la foto, el detalle muestra la
descripción que escribió el negocio, si cargó una, después de los demás datos. El botón del carrito
queda fijo al pie. Ver `PRODUCTS.md`.

### Sin ofertas vigentes (SISTEMA-204, 25/12/2026)

Los cuatro diseños cuentan con que haya ofertas. Si no hay ninguna vigente, el inicio muestra
productos; con la primera oferta vuelve solo a como se armó. Vale también para los diseños ya
publicados y para la vista previa: el diseño guardado no se toca, se resuelve al mostrarlo
(`apps/api/src/catalogo-online/catalogo-diseno-sin-ofertas.ts`).

- La sección Productos con «Todas las ofertas» muestra los del catálogo, con el título «Nuestros
  productos» y sin la foto del banner del costado. Si hay varias, sólo la primera. Si el inicio
  tiene el catálogo completo no se agrega: los productos ya están.
- Lo que llevaba a Ofertas (accesos, promos, mosaico, botones, menú, barra de arriba, pie) lleva al
  catálogo. El texto cambia sólo si hablaba de ofertas, promos o descuentos; las fotos propias
  quedan. En el menú y el pie, si ya hay un enlace al catálogo, el de Ofertas no sale.
- Si hay ofertas pero ninguno de sus productos se puede mostrar (sin stock), la sección también
  pasa a mostrar los del catálogo (lo resuelve el sitio, `vidrieraSinOfertas`).
- Una sección con ofertas **elegidas** a mano se sigue ocultando cuando terminan.

Lo que una sección necesita para verse está en la tarjeta **«Falta completar»** del editor, con el
botón que lleva a cargarlo. Reemplaza al aviso amarillo «No se va a ver».

## Cortes de internet del cliente (SISTEMA-216)

Todo pasa por `pedirPublico` (`apps/catalogo/src/lib/api.ts`). En un corte corto las consultas se repiten solas (al
segundo, a los 3 y, si el teléfono sabe que no hay internet, apenas vuelve, hasta 15 segundos por vez). Lo que se envía,
como un pedido o un mensaje, no se repite solo: avisa «No hay conexión» y, si el cliente insiste, el `requestId` evita el
duplicado. Ningún pedido espera más de 30 segundos (2 minutos si es un archivo).
