# Modo sin internet

Epic "Modo sin internet" (Trello `fbGUWeIg`). Objetivo: que la farmacia siga
vendiendo sin conexión y que todo se sincronice solo al volver. Se construye
por etapas; este documento dice qué hay hoy y cómo funciona.

## Decisiones del usuario (07/11/2026)

- Ventas hechas sin conexión que choquen al sincronizar (precio cambiado, stock
  que no alcanza, límite de crédito): se registran con el precio cobrado y
  quedan "a revisar". Nunca stock negativo.
- Factura C pedida sin conexión: ticket provisorio y CAE automático al volver
  (cola fiscal, SISTEMA-61). El Ticket nunca va a ARCA.
- Funcionan sin conexión: ventas, ingresos y egresos de caja, ventas y cobros
  de cuenta corriente, consulta de stock y precios. Abrir y cerrar caja,
  compras, recepciones, transferencias y catálogo necesitan conexión (ver el cambio del 08/11 abajo).
- Cobro de cuenta corriente mayor a la deuda al sincronizar: saldo a favor y aviso.
- Una PC trabaja sin conexión hasta 24 horas desde la última sincronización.

Cambio del 08/11/2026: el sistema tiene que funcionar normalmente sin conexión.
Reemplaza la lista de "solo con conexión" de arriba:

- Caja: también abrir y cerrar. La sesión abierta sin conexión se manda al
  volver con su hora real. Si otra PC abrió esa misma caja mientras tanto, las
  ventas se suman a esa sesión y queda un aviso. El cierre sin conexión se
  confirma al llegar: el servidor recalcula el esperado y avisa si cambió.
- Compras y recepciones, transferencias entre sucursales, y catálogo y precios
  también se podrán usar sin conexión, cada uno en su etapa. Transferencias:
  enviar, y recibir sólo lo que ya estaba en tránsito (SISTEMA-71).
- Sesiones: cerrar sesión y entrar sin conexión (cambio de turno). Entrar sin
  conexión verifica la contraseña en la PC (huella PBKDF2 guardada al entrar
  con conexión, nunca la contraseña) y sólo vale para quien entró con conexión
  en esa PC en las últimas 24 horas. Al volver la conexión, la sesión abierta
  manda las ventas pendientes de todos los usuarios de la PC; cada venta va
  firmada con una clave del usuario en esa PC (no exportable) para que el
  servidor la registre a nombre de quien la hizo.

Mientras esas etapas no estén hechas, las pantallas avisan que la operación
necesita conexión.

## Etapas

| Etapa                                                         | Estado     |
| ------------------------------------------------------------- | ---------- |
| SISTEMA-59 Facturas que no llegaron a ARCA no traban el punto | En main    |
| SISTEMA-61 Cola fiscal automática                             | En main    |
| SISTEMA-62 La app abre sin conexión (consulta)                | En main    |
| SISTEMA-63 Recibir ventas hechas sin conexión (API)           | En main    |
| SISTEMA-64 Vender sin conexión y sincronizar solo (web)       | En main    |
| SISTEMA-65 Comprobante interno a ARCA, factura en espera      | En main    |
| SISTEMA-66 Sesiones: cerrar sesión y entrar sin conexión      | En main    |
| SISTEMA-67 Caja sin conexión (abrir, movimientos, cerrar)     | En main    |
| SISTEMA-69 Compras y recepciones sin conexión                 | En main    |
| SISTEMA-70 Cuenta corriente sin conexión                      | En main    |
| SISTEMA-71 Transferencias sin conexión                        | En main    |
| SISTEMA-72 Todo listo sin conexión desde la primera visita    | En main    |
| SISTEMA-73 Proveedores y cuentas por pagar sin conexión       | En main    |
| SISTEMA-79 Productos e inventario sin conexión                | En main    |
| SISTEMA-80 Categorías, laboratorios, listas y reportes        | En main    |
| SISTEMA-81 Arreglos de la prueba: compras, cobros y avisos    | En main    |
| SISTEMA-86 Inicio sin conexión                                | En main    |
| Prueba completa con dos PCs (10/11/2026)                      | Hecha      |
| SISTEMA-87 Arreglos de la prueba completa con dos PCs         | En main    |
| SISTEMA-88 Misma caja en dos PCs y reportes al entrar         | Esta etapa |

## Cómo funciona (SISTEMA-62)

- **La app guardada en la PC**: un service worker (`vite-plugin-pwa`) guarda
  los archivos de la app para abrirla sin conexión. Nunca guarda respuestas de
  la API. Una versión nueva se ofrece con un aviso ("Actualizar") y nunca
  recarga sola.
- **Detectar sin conexión** (`lib/conectividad.ts`): error de red, tiempo
  agotado, 502/503/504 o una página de error HTML de un proxy. Un error propio
  de la API (400, 403, 409…) no es falta de conexión, tampoco un 502 en JSON.
  **Antes de pasar a sin conexión se confirma con `/health`** (SISTEMA-109,
  19/11/2026): si la API responde, falló sólo ese pedido (AlfaBeta, el padrón,
  ARCA o el catálogo externo caídos, o un pedido lento) y la app sigue en
  línea; la pantalla muestra el mensaje de ese pedido ("No se pudo consultar
  AlfaBeta", "El servidor tardó demasiado en responder"). Recién si `/health`
  tampoco responde (5 s) pasa a sin conexión. La respuesta buena se recuerda
  10 s y los pedidos simultáneos comparten la consulta. Antes, el 19/11/2026,
  un cambio en la página de AlfaBeta dejaba toda la app "Sin conexión" en cada
  búsqueda. Sin conexión se pregunta a `/health` cada 15 segundos.
- **Copia local** (`lib/cache-local.ts`, IndexedDB): `apiFetch` guarda las
  respuestas de sucursales, productos, listas y precios efectivos, packs,
  clientes, stock, caja, cuentas corrientes, opciones fiscales, estado de la
  suscripción y encabezado del ticket. Se separa por usuario (y los datos por
  organización y sucursal, que van en la dirección). Sin conexión devuelve lo
  guardado; las operaciones que escriben fallan con "Sin conexión: esta
  operación necesita internet".
- **Actualización**: cada consulta que sale bien reemplaza la copia. El shell
  además actualiza al volver la conexión y cada 10 minutos, así entran los
  precios de las 9 y las 17.
- **Abrir sin conexión**: si no se puede renovar la sesión por falta de
  conexión (no por sesión vencida) y el último usuario de la PC sincronizó hace
  menos de 24 horas, la app abre con su perfil guardado y un token local que
  nunca sale a la red. Apenas el servidor responde, se recupera la sesión real.
  Usuarios de la plataforma y con cambio de contraseña pendiente no abren sin
  conexión.
- **Cerrar sesión**: borra la copia en el momento. Si no hay conexión, el
  servidor se entera en el próximo arranque con conexión. Si entra otra
  persona en la PC, se borra la copia del usuario anterior.
- **Aviso**: "Sin conexión · datos de las HH:MM" en el encabezado; al tocarlo
  explica qué se puede hacer.

## Recibir ventas hechas sin conexión (SISTEMA-63)

`POST organizations/:org/branches/:branch/sales/offline` (SALE_MANAGE): el
mismo cuerpo de una venta, más `clientOperationId` (obligatorio), `occurredAt`
(ISO, cuándo se hizo) y `deviceId` (la PC). Cada renglón de producto lleva
`expectedUnitPriceMinor` (el precio cobrado) y puede llevar `productName`.
Responde la venta y `offlineIssues`. Reglas en `BUSINESS_RULES.md` (ventas sin
conexión). Puntos técnicos:

- Es `SalesService.complete()` con un contexto sin conexión: cada diferencia
  sólo se activa en ese modo; la venta con conexión no cambia.
- Idempotencia: `OfflineOperation` (id = `clientOperationId`) con
  `requestHash`. También devuelve la venta si el mismo id ya se registró con
  conexión (un envío que pareció fallar).
- Suscripción: la ruta lleva `@DecidedWhenOccurred()` (regla `OFFLINE_SYNC`); el
  servicio usa `subscriptionAccessAt` con la fecha de la venta.
- Factura: no se envía en el momento; la cola fiscal (SISTEMA-61) la emite.
- Avisos: `GET sales/offline-issues` (SALE_READ, `?todos=1` incluye revisados)
  y `POST sales/offline-issues/:id/resolve` (SALE_MANAGE, nota opcional).

## Vender sin conexión (SISTEMA-64)

- **Cuándo se cobra sin conexión**: al confirmar la venta, si la app ya está
  sin conexión o si el envío se corta en ese momento. No se puede si pasaron
  más de 24 horas desde la última sincronización o si la farmacia está en solo
  lectura o bloqueada. A cuenta corriente también se puede desde SISTEMA-70.
- **Bandeja** (`lib/bandeja-ventas.ts`, IndexedDB, claves `bandeja|usuario|id`):
  cada venta queda con el cuerpo listo para `POST sales/offline`, las unidades
  vendidas y el ticket impreso. El id es el `clientOperationId`, que también
  será el id de la venta: el número del ticket provisorio coincide con el del
  servidor. Cerrar sesión no la borra y se bloquea mientras haya pendientes.
  Las enviadas se guardan una semana para reimprimir.
- **Ticket provisorio** (`lib/venta-sin-conexion.ts`): mismo formato que el del
  servidor, con el encabezado del último ticket con conexión y la leyenda
  "COMPROBANTE PROVISORIO · SIN CONEXIÓN" (si pidió factura, avisa que se emite
  al volver internet). Se imprime por el agente local.
- **Hora**: `apiFetch` toma el encabezado `Date` de cada respuesta del servidor
  (la API lo expone por CORS) y la venta usa esa hora, no la del reloj de la PC.
- **Stock en pantalla**: el guardado menos lo vendido y todavía no enviado.
- **Envío** (`lib/sincronizacion-ventas.ts`, `use-sincronizar-ventas.ts`): con
  conexión y sesión real, de la más vieja a la más nueva, al cambiar la bandeja
  y cada 30 segundos. Una sola pestaña a la vez (Web Locks). Un corte o un
  error del servidor frena y reintenta después; un rechazo definitivo (datos,
  permiso, suscripción, conflicto) queda "Rechazada" para revisar y sigue con
  las demás. Al terminar se actualizan historial y stock.
- **Caja**: no se puede cerrar mientras la sucursal tenga ventas por enviar
  (sería un faltante falso: la plata está en el cajón pero no en el servidor).
  Sin conexión, la pantalla muestra lo último guardado (gestión, reglas,
  cierres, cobros pendientes y últimos movimientos). Abrir y cerrar avisan que
  necesitan conexión hasta la etapa de caja sin conexión.
- **Campanita**: suma las ventas sin enviar y los avisos "a revisar" del
  servidor. Abre el panel "Ventas sin conexión": reimprimir, reintentar una
  rechazada y marcar un aviso como revisado con una nota.
- **Historial**: el `#` muestra el número de ARCA (`Fact. C 00001-00000007`,
  "pendiente" o "rechazada") y abajo el código interno; el CSV lleva las dos
  columnas. Mientras alguna factura espera a ARCA, el historial (y el detalle
  abierto) se vuelve a consultar cada 15 segundos: el número aparece solo,
  sin recargar la página. El detalle marca "Sin stock al sincronizar" en el renglón que no
  tenía lote y muestra el código de barras de cada producto.
- **Anular** una venta cierra sus avisos abiertos ("Venta anulada").

## Sesiones sin conexión (SISTEMA-66)

- **Entrar sin conexión** (`lib/acceso-sin-conexion.ts`): al entrar con conexión escribiendo la contraseña, la PC guarda en `acceso|usuario` el perfil y una huella PBKDF2-SHA256 (150.000 iteraciones, sal propia), nunca la contraseña. Sin internet, el ingreso verifica la contraseña contra esa huella. Sólo vale si ese usuario sincronizó en la PC hace menos de 24 horas. Después de 5 intentos fallidos hay que esperar 30 segundos. La contraseña queda en memoria sólo hasta que vuelve la conexión, para iniciar la sesión real sola.
- **Varias personas por PC**: cada una conserva su copia local mientras pueda volver a entrar (24 h); después se borran su copia y su acceso, nunca sus ventas sin enviar.
- **Cerrar sesión** deja la copia y el acceso. La app ya no se abre sola, y se puede cerrar sesión con ventas sin enviar. Si no hay conexión, el servidor se entera al volver.
- **Al volver la conexión**: quien entró con contraseña sin conexión inicia su sesión real. Si había una sesión guardada, se recupera sólo si es de la misma persona; nunca se cambia de usuario por la cookie de otro (vuelve al ingreso con un aviso).
- **Ventas de otros usuarios** (`lib/firma-ventas.ts`): cada usuario tiene en cada PC una clave ECDSA P-256 que el navegador no deja exportar. La pública se registra en `POST auth/offline-key` al entrar con conexión (tabla `OfflineDeviceKey`). Cada venta sin conexión guarda el texto exacto enviado (`payload`), quién la hizo y su firma.
  - La sesión conectada manda también las de otros por `POST sales/offline/firmada`.
  - El servidor verifica la firma, valida el texto como cualquier venta sin conexión y la registra a nombre de quien la hizo. Audita `SINCRONIZADA_POR_OTRO` con quién la envió.
  - Sin acceso a la sucursal (403/404) o sin clave registrada todavía (409), la venta queda para su dueño. Una firma inválida queda rechazada para revisar.
- El stock en pantalla y el bloqueo de cierre de caja cuentan las ventas pendientes de todos los usuarios de la PC.
- **Ventas igual que con internet**: cobrar sin conexión abre la misma confirmación de venta, con el comprobante provisorio para ver e imprimir. El historial muestra lo que había hasta el corte más lo vendido en la PC sin enviar ("Por enviar"), que se puede reimprimir. Las ventas con Factura se emiten solas en ARCA al volver la conexión (cola fiscal).
- **Copia local**: desde SISTEMA-66 se guardan todas las consultas de datos de la farmacia (`/organizations/...`), no una lista fija. Cualquier pantalla abierta alguna vez con conexión se puede consultar sin ella; las de sesión y plataforma nunca se guardan.

## Sesión de otro usuario en otra pestaña (SISTEMA-92)

Cada pestaña recuerda con qué usuario empezó y lo manda al renovar la sesión
(`POST /auth/refresh` con `usuarioEsperado`). Si en otra pestaña del mismo
navegador entró otra persona, la API responde 409 `SESION_DE_OTRO_USUARIO` sin
entregar su token ni cerrar su sesión, y la pestaña se pausa: no manda más
pedidos (los frena `apiFetch`, salvo el ingreso) y muestra "Esta pestaña se
pausó" con "Seguir como <otro>" (recarga) o la contraseña del usuario propio
para volver a entrar ahí mismo. Lo que había en pantalla queda debajo, sin
desmontarse: la venta a medio cargar no se pierde. Al entrar o cerrar sesión
se avisa a las demás pestañas con `BroadcastChannel` ("gestion-sesion", con
respaldo en el evento `storage`) y cada una comprueba en el momento. Al cerrar
sesión en otra pestaña del mismo usuario, la pestaña pasa al ingreso con "Se
cerró la sesión en otra pestaña".

Sin conexión no cambia nada: no hay token que renovar y, al volver la conexión,
`restore` ya exigía que la sesión fuera de quien trabajaba sin conexión. Las
ventas, cobros y compras que quedaron por enviar no se pierden con la pausa:
un pedido frenado queda para reintentar (no se marca rechazado) y lo manda
después su dueño. Los borradores de compras, distribución y pagos se guardan por
usuario, así que nunca se envían con otro.

## Vencimiento de la sesión (SISTEMA-93)

La sesión del servidor vence si no se usa durante `SESSION_INACTIVITY_DAYS`
(7 días por defecto, nunca menos de 72 h). 24 h sin internet no la vencen: al
volver, `restore` la renueva sin pedir la contraseña. La clave de la cookie
rota en cada renovación; la anterior vale 2 minutos, para que varias pestañas o
un reintento por mala conexión no corten la sesión: con la clave anterior dentro
del margen el servidor vuelve a entregar la misma clave nueva (SISTEMA-101), así
una respuesta perdida no deja a nadie afuera. Si la PC no se usó en más
días que el plazo, se pide la contraseña una vez, con el aviso de siempre. Sin
conexión se sigue entrando como antes (sesión guardada o contraseña de la PC):
el vencimiento sólo se nota al volver internet. Cerrar una sesión desde "Sesiones
abiertas" no borra lo que esa PC hizo sin conexión: al volver se pide la
contraseña y se sincroniza con su dueño.

## Caja sin conexión (SISTEMA-67)

- **Abrir, mover y cerrar sin internet**: la operación queda en la bandeja de la PC (`operacion: "CAJA"`), firmada por quien la hizo, y se manda sola al volver, en orden con las ventas (`POST cash/offline`, o `cash/offline/firmada` si la hizo otro usuario de la PC). Si el envío se corta en el momento, también queda en la PC.
- **La pantalla**: Caja y Ventas parten de la última copia del servidor y le aplican lo pendiente (`lib/caja-sin-conexion.ts`): aperturas, ventas, movimientos y cierres. El esperado que se ve es el que tendría el servidor.
- **El servidor**:
  - registra cada operación una sola vez (`OfflineOperation` `CASH_OPEN`/`CASH_MOVEMENT`/`CASH_CLOSE`), con su hora real;
  - la apertura usa como id de la sesión el de la PC, así las ventas de esa caja la encuentran;
  - si la caja ya estaba abierta por otra PC, la apertura apunta a esa sesión y todo se suma ahí (aviso `CAJA_YA_ABIERTA`).
- **Avisos**:
  - un egreso mayor al efectivo se acepta y se marca (`EGRESO_SUPERA_EFECTIVO`);
  - un movimiento que llega con la caja ya cerrada no entra en ese cierre (`MOVIMIENTO_RETENIDO`);
  - un cierre cuyo esperado no es el que vio la PC, o de una caja ya cerrada, queda marcado (`CIERRE_DISTINTO`);
  - `OTRA_CAJA_ABIERTA`: sólo en avisos anteriores al 27/12/2026; ahora se pueden tener varias cajas abiertas.
- **Cerrar caja sin conexión** no espera a que se envíen las ventas pendientes: el cierre va después de ellas. Con conexión sigue bloqueado mientras haya ventas por enviar.
- **Orden**: si la sesión conectada no puede mandar algo (de otro usuario sin firma, o sin permiso), lo que vino después en esa sucursal espera. Una venta nunca llega antes que la apertura de su caja.
- **Red de seguridad**: si igual una venta llegó antes que la apertura de su caja (quedó en cobros pendientes con aviso `CAJA_CERRADA`), al llegar la apertura pasa sola a esa caja, como venta y con su hora original, y el aviso se resuelve. Fuera de ese caso, los cobros pendientes se siguen asignando a mano (decisión del usuario del 08/11/2026, se mantiene la del 17/10).
- **Quien reenvía** operaciones firmadas de otro usuario sólo tiene que ser de la farmacia: se validan la firma y los permisos de quien las hizo.
- **Lista de la caja**: cada venta muestra quién la hizo, con conexión (de la auditoría de la venta) y sin ella.
- **Mensajes**: la validación de la API responde en castellano (`common/http/mensajes-validacion.ts`).
- Migración `20261108100000_offline_cash`: tipos de operación y de aviso.

## Compras sin conexión (SISTEMA-69)

Decisión del usuario (08/11/2026): sin internet se pueden crear pedidos, hacer compras directas y recibir pedidos (los que ya estaban y los creados sin conexión, varias veces y de a partes). Al volver, todo se manda solo y en orden. La deuda con el proveedor se registra al llegar la recepción.

- **Bandeja**: la misma solicitud que se mandaría con conexión queda en la PC (`operacion: "COMPRA"`, `lib/compras-sin-conexion.ts`), firmada por quien la hizo. Se manda en orden con las ventas y la caja (`POST purchases/offline`, o `purchases/offline/firmada` si la hizo otro usuario de la PC). El stock de la PC sube enseguida.
- **Pedidos guardados**: con conexión, cada 10 minutos, la PC guarda la lista de compras y el detalle de los pedidos abiertos (`lib/precarga-compras.ts`). Así se pueden recibir sin conexión aunque nadie haya entrado antes a Compras.
- **La pantalla**: la lista y el detalle parten de la copia del servidor y suman lo pendiente (`comprasConPendientes`, `detalleConPendientes`). Un pedido creado sin conexión aparece como fila "Por enviar". Su id es su clave de operación y cada renglón se conoce por su producto, porque en un pedido los productos no se repiten. Las recepciones pendientes suman lo recibido y cambian el estado. Mientras un pedido tiene algo por enviar, lo que se haga con él también queda en la PC, para que llegue en orden. Cancelar o cerrar el saldo necesita conexión.
- **El servidor**:
  - registra cada operación una sola vez: el pedido por su `clientOperationId` y la recepción por su `operationId`;
  - usa la hora real: `orderedAt`, la recepción, `receivedAt`, el movimiento de stock y la fecha de la deuda;
  - acepta una recepción que se refiere al pedido por su clave y a los renglones por producto.
- **Conflicto**: si otra PC ya recibió o canceló ese saldo, la recepción se rechaza ("saldo abierto") y queda como rechazada en el panel de sincronización y arriba de la lista de Compras.

- **Transacciones**: cada operación que llega es una sola transacción. Incluye el pedido, la recepción, los lotes, los movimientos de stock, la deuda y la auditoría, también la de "sincronizada por otro". Si algo falla, se deshace entera y la PC la reintenta igual, sin duplicar. Si el servidor la rechaza, la PC deja de contarla en el stock y en el estado del pedido.

## Cuenta corriente sin conexión (SISTEMA-70)

Decisión del usuario (09/11/2026): toda la cuenta corriente funciona sin conexión igual que con conexión. Reglas en `BUSINESS_RULES.md` (cuenta corriente sin conexión).

- **Bandeja**: cobros, asignaciones, aumentos de deuda (por artículo y total), actualización de precios y configuración de la cuenta quedan como `operacion: "CUENTA"`; el alta de cliente, como `operacion: "CLIENTE"` (`lib/cuenta-sin-conexion.ts`). Van firmadas por quien las hizo y se mandan en orden con las ventas, la caja y las compras: `POST customer-accounts/offline` (o `/offline/firmada`) y `POST customers/offline` (o `/offline/firmada`).
- **Dónde se decide**: en el cliente de la API (`lib/api.ts`). Cada escritura de cuenta corriente intenta con conexión y, si no hay, queda en la PC. Si el cliente ya tiene algo sin enviar, va directo a la PC para llegar en orden. Sin conexión no se opera pasadas 24 horas sin sincronizar o con la farmacia en solo lectura.
- **Lo que se ve**: las consultas de cuentas (`getCustomerAccounts`, `getAccountItems`, clientes, vencimientos y estado de cuenta) parten de la copia del servidor y le suman lo pendiente de la PC, con la etiqueta "Por enviar" en la fila. Lo usan la venta (crédito disponible), Cuentas corrientes y Clientes. El comprobante del cobro y el detalle de una venta a cuenta sin enviar se arman en la PC; el comprobante lleva la leyenda de provisorio. Caja suma el efectivo de los cobros al esperado.
- **Ventas sin enviar**: la PC no conoce los ids de sus renglones (el servidor los parte por lote), así que los nombra por venta y producto (`linea|venta|p:producto`). El servidor reparte el importe entre los renglones reales. Una venta mixta se asigna nombrándola por su id.
- **Precarga**: con conexión, cada 10 minutos, la PC guarda clientes, cuentas, vencimientos y los artículos y movimientos de cada cliente con saldo (`lib/precarga-cuentas.ts`). Desde SISTEMA-78 el estado de cuenta no se guarda entero: sin conexión se arma con esos movimientos (los de los clientes con saldo y los que se abrieron en la PC; un cliente saldado que nunca se abrió no aparece en el resumen). Desde SISTEMA-75 el listado de cuentas no trae movimientos: los de un cliente se guardan al abrirlo o en la precarga, y ésta sólo los vuelve a pedir si cambiaron el saldo o la cantidad de movimientos. Sin conexión, un cliente sin saldo que nunca se abrió en esa PC muestra el saldo pero no su historial.
- **El servidor** (`accounts/cuenta-sin-conexion.ts`, `common/offline/registro-sin-conexion.ts`):
  - registra cada operación una sola vez (`OfflineOperation`, mismo id con otros datos es 409) y, si ya había llegado con conexión, devuelve la de entonces;
  - usa la hora real en el movimiento, el ajuste, el ingreso de caja y el cobro pendiente;
  - cada operación es una sola transacción, con su auditoría, sus avisos y la marca "sincronizada por otro": si algo falla se deshace entera;
  - avisos nuevos: `SALDO_DISTINTO`, `CONFIGURACION_PISADA` y `CLIENTE_DUPLICADO` (además de `SALDO_A_FAVOR` y `CAJA_CERRADA`).
- **Edición de clientes**: también queda en la PC (`operacion: "CLIENTE"` con `tipo: "EDICION"`, mismo `POST customers/offline`). La lista de precios nueva se usa enseguida en la venta.
- **Precios en la venta**: la venta pide los precios por cliente y lista. Sin conexión, si esa combinación nunca se consultó, usa la copia de la lista sin cliente (es la misma lista). La PC guarda los precios de todas las listas en la precarga.
- **Lector de PDF de compras**: el service worker también guarda los `.mjs` (pdf.worker). Un PDF escaneado necesita el OCR, que se baja de internet: sin conexión sólo se leen los PDF con texto.
- Un cobro mixto conserva su desglose de medios de pago cuando después se le asignan artículos (también con conexión).
- Migraciones `20261109120000_offline_accounts` y `20261109130000_offline_customer_update`: tipos de operación y de aviso.

## Abrir cajas sin conexión (SISTEMA-103)

Abrir cajas (ej. Buscapina x100 en blísteres x10) funciona sin internet:

- desde Inventario y Productos, como operación de inventario `APERTURA`;
- desde Compras, con «Abrir ya» en la recepción.

La PC muestra enseguida la caja abierta y el producto chico con el mismo lote. Al volver se aplica una sola vez:

- si faltan cajas, se abren hasta las que haya, con aviso;
- en una recepción que no se puede abrir, la compra entra igual como caja.

Ver `BOX_SPLIT.md`.

## Transferencias sin conexión (SISTEMA-71)

Decisión del usuario (09/11/2026): sin conexión se puede enviar (preparar y despachar) y recibir sólo lo que ya estaba en tránsito cuando había internet. Reglas en `BUSINESS_RULES.md` (transferencias sin conexión).

- **Bandeja**: preparar, despachar y recibir quedan como `operacion: "TRANSFERENCIA"` (`lib/transferencias-sin-conexion.ts`), firmadas por quien las hizo, y se mandan en orden con lo demás: `POST transfers/offline` (o `/offline/firmada`).
- **Dónde se decide**: en el cliente de la API (`createTransfer`, `dispatchTransfer`, `receiveTransfer` de `lib/api.ts`). Intentan con conexión y, si no hay, quedan en la PC. Una transferencia con algo sin enviar, o armada con un lote recibido sin enviar, va directo a la PC para llegar en orden. Con conexión la PC también manda una clave (`clientOperationId`), así una respuesta perdida no la duplica.
- **Lo que se ve**: la lista parte de la copia del servidor y suma lo pendiente: las preparadas como filas nuevas y los despachos y recepciones como cambio de estado, con la etiqueta "Por enviar". Despachar resta del stock de la PC (también en Ventas) y recibir suma. El formulario ofrece cada lote con lo que queda descontando lo despachado y vendido sin enviar, y suma los lotes recibidos en compras sin enviar. Un aviso (StatusToast) dice que quedó en la PC.
- **Recibir sin conexión**: sólo si la copia del servidor guardada en la PC la tiene en tránsito hacia esta sucursal. Si el origen la despachó sin conexión, el destino la ve recién cuando el origen sincroniza.
- **Precarga**: con conexión, cada 10 minutos y al reconectar, el shell guarda las transferencias de la sucursal; los lotes y las sucursales ya se guardaban. La lista (`GET transfers`) trae todas las en curso y sólo las últimas 50 terminadas, para que no crezca para siempre.
- **El servidor** (`transfers/transferencia-sin-conexion.ts`, `common/offline/registro-sin-conexion.ts`):
  - registra cada operación una sola vez (`OfflineOperation`); la transferencia preparada sin conexión lleva la clave de la PC en `Transfer.clientOperationId` y el despacho la nombra por esa clave;
  - un renglón puede nombrar el lote por id o por producto y número (lote recibido sin conexión);
  - usa la hora real en la transferencia y en los movimientos de stock;
  - cada operación es una sola transacción, con auditoría (`origen: SIN_CONEXION`), avisos y la marca "sincronizada por otro": si algo falla se deshace entera;
  - avisos nuevos: `TRANSFERENCIA_YA_DESPACHADA` y `TRANSFERENCIA_YA_RECIBIDA` (además de `STOCK_FALTANTE`).
- Lo recibido sin conexión suma al stock del producto, pero no se puede volver a transferir hasta que llegue al servidor: la PC no conoce todavía su lote en destino.
- **Entre empresas hace falta internet** (24/12/2026, SISTEMA-203): a qué producto entra y con qué precio sólo vale recién consultado, así que esas consultas no se guardan en la PC (`RUTAS_NO_GUARDADAS` de `lib/cache-local.ts`) y el servidor rechaza lo que llegue por la bandeja. Lo ya bajado se ve igual en la lista. Cancelar también pide internet, dentro de una misma empresa o entre dos.
- Migración `20261109160000_offline_transfers`: clave de la PC en `Transfer` y tipos de operación y de aviso.

## Todo listo sin conexión desde la primera visita (SISTEMA-72)

Problema encontrado en preprod (09/11/2026): sin conexión fallaban el lector de PDF de compras ("Failed to fetch dynamically imported module") y el cierre de caja, si en esa PC no se había entrado antes a esas pantallas con conexión o si la versión era nueva.

- **Service worker**: `clientsClaim` toma la pestaña apenas se instala, sin esperar una recarga (una versión nueva igual espera "Actualizar"). Además, todo archivo de `/assets/` que se baje queda guardado (`app-archivos`), como red de seguridad.
- **Partes que se bajan aparte** (`lib/precargar-modulos.ts`): con conexión, a los 3 segundos de entrar, se precargan el lector de PDF y su worker, el lector de Excel y Reportes. Quedan en la pestaña aunque el service worker todavía no la controle.
- **Worker del lector de PDF en memoria** (SISTEMA-76, `lib/worker-pdf.ts`): el lector de PDF crea su worker pidiendo el archivo cada vez que lee un PDF, así que precargarlo no alcanzaba: sin conexión y sin service worker (en desarrollo, o antes de que tome la pestaña) fallaba con "Setting up fake worker failed". Ahora el código del worker se carga una vez como parte de la app (`?raw`, el archivo tal cual) y queda en memoria como blob; el worker se crea desde ahí, sin red. Si no se pudo cargar, se usa la dirección del archivo como antes. Probado en Edge, en desarrollo y en la versión compilada, leyendo una factura con el servidor prendido y después de apagarlo.
- **Caja** (`lib/precarga-caja.ts`): con conexión, al entrar y cada 10 minutos, se guardan permisos y reglas de la caja, cobros pendientes, el historial del período por defecto y los últimos movimientos de cada caja. Sin eso no se podía cerrar sin conexión.
- **Prueba en navegador real** (`scripts/probar-sin-conexion.mjs`, obligatoria antes de publicar en preprod un cambio del modo sin internet; ver skill `cerrar-tarea`): Edge con un perfil nuevo contra la versión compilada como preprod. Entra con conexión con un usuario de prueba que crea sólo en `gestion_dev`, apaga el servidor y recorre cada pantalla, carga cada parte que se baja aparte y cierra la caja; el cierre queda en la bandeja de la PC. Resultado y capturas en `.cache/prueba-sin-conexion/`.
- **Fuera de alcance** (decisión del usuario, 09/11/2026): Reportes sigue sólo con conexión, igual que las acciones que nunca tuvieron modo sin conexión (anular o devolver ventas, cancelar pendientes de compras, inventario, catálogo y administración). Cuentas por pagar pasó a funcionar sin conexión en SISTEMA-73, productos e inventario en SISTEMA-79, y categorías, laboratorios, listas de precios y reportes (copia del servidor) en SISTEMA-80.

## Inicio sin conexión (SISTEMA-86)

Pedido del usuario (11/11/2026): que Inicio funcione sin internet, y que el buscador consulte nuestra base de medicamentos.

- **KPI** (`lib/inicio-api.ts`, `lib/inicio-sin-conexion.ts`): Ventas hoy, Ticket promedio y la curva de 7 días parten de la copia del resumen del servidor y suman las ventas de hoy de esta PC que todavía no se enviaron. Sin conexión, A cobrar (cuentas corrientes de la PC), Deuda con proveedores (copia de Cuentas por pagar con lo pendiente, con el mismo criterio de vencimientos), cada Caja (sesiones de la PC con lo pendiente) y Compras por recibir (compras de la PC) se calculan en la PC. Las alertas de inventario ya salían del stock y el catálogo de la PC. Aviso: "Sin conexión: ventas de otras PCs hasta las …"; lo que vendan otras PCs sin conexión no se ve hasta que vuelva internet.
- **Buscador de medicamentos**: la fuente "Nuestra base · en la PC" busca en nuestra base de medicamentos guardada en la PC (`buscarMedicamentosEnLaPc`, SISTEMA-69), con o sin conexión, y avisa de qué día son los precios. AlfaBeta necesita internet: al cortarse, el buscador pasa solo de AlfaBeta a nuestra base y, al volver, vuelve a AlfaBeta (si la fuente se eligió a mano, no se cambia). Si AlfaBeta no responde por falta de conexión, también se busca en nuestra base. La fecha informada de nuestra base se muestra como fecha de Argentina.
- **Últimas ventas**: las del servidor (o su copia) más las ventas sin enviar, con "Por enviar".
- **Precarga**: el resumen de Inicio se guarda con los reportes (cada 15 minutos).

## Misma caja en dos PCs (SISTEMA-88)

Segunda corrida de la prueba completa (11/11/2026), ya con SISTEMA-87: 82 ventas y 32 operaciones más, todas sincronizadas; el encargado mandó lo del cajero sin trabarse (4,4 s); cambio de turno y cierre de caja sin conexión, saldo a favor, precio cambiado (7 avisos), pedido hecho sin conexión recibido en dos partes y compra directa leyendo una factura PDF, todo bien; 21 facturas C autorizadas en homologación.

- **Apertura sin conexión de una caja que otra PC ya abrió y cerró** (`cash.service.ts`, apertura): si la PC 2 abre y cierra una caja sin conexión y sincroniza antes que la PC 1, que abrió la misma caja, la apertura de la PC 1 no encontraba una sesión abierta y creaba otra sesión de la misma caja, superpuesta y sin aviso (sus ventas quedaban fuera del cierre). Ahora busca también la sesión de esa caja que se cerró después de su hora: apunta a ella con aviso `CAJA_YA_ABIERTA` (con `cerradaEl`), y lo que llega después sigue el circuito de caja cerrada (cobros pendientes con `CAJA_CERRADA`, movimientos retenidos, cierre con `CIERRE_DISTINTO`). Una caja cerrada antes de la hora de la apertura no se reusa.
- **Reportes**: la copia se guarda a los 5 s de entrar (antes 20 s); quien entraba un momento con conexión antes de un cambio de turno quedaba sin Reportes sin conexión.

## Prueba completa con dos PCs y arreglos (SISTEMA-87)

Prueba del 10/11/2026: dos PCs (mostrador y caja) sin conexión durante ~1 h 40 min simuladas, con una oficina con conexión al mismo tiempo. Se hicieron 80 ventas (20 con factura C) y 31 operaciones más (caja, compras, cuentas, clientes, transferencias, catálogo, inventario, proveedores). Al volver llegaron todas, sin duplicados, con su hora y su autor; las 20 facturas se autorizaron en homologación en 70 s; el stock cerró sin diferencias ni negativos. Se repite con los scripts del scratchpad (preparar, simular y verificar); informe en `.cache/prueba-corte/`.

Arreglos:

- **Un conflicto no traba la sucursal** (`lib/sincronizacion-ventas.ts`, `sales/operacion-firmada.ts`): antes, si la sesión abierta era de otro usuario, todo 403/404/409 de una operación ajena se tomaba como "queda para su dueño" y frenaba lo que venía detrás. Una recepción que la oficina ya había recibido (409 "La cantidad supera el pendiente") dejó 48 operaciones de la PC (24 ventas) esperando 12 minutos y reenviándose cada 30 s. Ahora queda para su dueño sólo el 403 (quien manda no tiene la sucursal o la farmacia) y el 409 de la clave no registrada, que la API marca con `code: "PARA_SU_DUENO"`; cualquier otro 404/409 es un rechazo definitivo para revisar y la cola sigue. La web acepta todavía el 409 de la clave sin código (API anterior).
- **Cobros de cuenta corriente en la caja abierta sin conexión** (`customer-accounts.tsx`, `sesionesAbiertasConPendientes`): Cuentas corrientes ofrecía sólo las cajas del servidor; con la caja abierta en la PC decía "No hay una caja abierta" y el cobro quedaba pendiente de asignación. Ahora aplica lo pendiente de la PC, como Ventas, y se recalcula al cambiar la bandeja.
- **Entrar siempre prueba la red** (`apiFetch(..., { probarRed: true })` en `login`): si la app había quedado marcada sin conexión, durante hasta 15 s después de volver el servidor el ingreso ni salía a la red y decía "Sin conexión sólo pueden entrar…".
- **Precargas nuevas**: las opciones fiscales de Ventas (`lib/precarga-ventas.ts`; sin ellas, "Factura" quedaba deshabilitada sin conexión si no se había abierto Ventas antes del corte), el último cierre de cada caja (`precarga-caja.ts`) y el catálogo de la organización para quien ve Productos o Transferencias, no sólo Listas de precios (`scripts/probar-sin-conexion.mjs` encontraba Productos vacío sin conexión con un rol de mostrador).
- **Mejoras**: Ventas busca también por laboratorio y sin importar tildes ("losartan" encuentra "Losartán"); la deuda de una recepción de un pedido hecho sin conexión muestra el proveedor y la referencia del pedido; vender un producto sin stock dice cuál y qué hacer; la confirmación de una venta sin conexión con factura avisa que la factura sale al volver internet (y la etiqueta del código pasa a "Código interno"); las ventas sin conexión llevan `origen: SIN_CONEXION` en la auditoría, como el resto.

## Arreglos de la prueba sin conexión (SISTEMA-81)

Bugs que encontró el usuario al probar sin internet (11/11/2026):

- **Compras: crear productos de una factura PDF**: la creación en tanda (`createProductsFromBase`) no pasaba la sucursal y quedaba sólo con conexión. Ahora los productos quedan en la PC y se usan enseguida (la base de medicamentos de la PC da los datos). Una compra con un producto creado sin conexión espera en la PC detrás de su alta (`productoConPendientes`).
- **Caja: asignar cobros pendientes**: asignar caja, incorporar a una sesión y quitar la caja quedan como operación de caja (`COBRO_DESTINO`, `COBRO_INCORPORAR`, `COBRO_QUITAR`, `cash-pending-collections.tsx`). La lista (`cobrosConPendientes`) y el esperado de la caja (`aplicarCajaLocal`) ya los muestran. Lo de un cobro con algo sin enviar, o la incorporación a una sesión abierta sin conexión, va directo a la PC.
- **Aviso "Sin conexión: esta operación necesita internet" al volver a Ventas**: lo dejaba la pantalla Productos, que al abrirse prepara las categorías por defecto (una escritura). Sin conexión ya no se intenta: las categorías están en la copia de la PC.

## Categorías, laboratorios, listas de precios y reportes sin conexión (SISTEMA-80)

Pedido del usuario (10/11/2026): que funcionen bien sin internet. Reglas en `BUSINESS_RULES.md`.

- **Categorías y laboratorios**: crear (con ícono y color), renombrar, mover, eliminar, cambiar el ícono y el logo quedan como `operacion: "CATALOGO"` con los tipos `OPCION`, `OPCION_EDICION`, `OPCION_BAJA`, `OPCION_ICONO` y `LOGO` (`createCatalogNamedItem`, `changeCatalogNamedItem`, `updateCategoryIcon` y `laboratoryLogo`). Las opciones (`opcionesConPendientes`) y los productos muestran los nombres, las rutas y los logos nuevos enseguida.
- **Listas de precios**: crear (con todos los productos), renombrar o cambiar la lista de respaldo, y guardar precios quedan como `LISTA_ALTA`, `LISTA_EDICION` y `LISTA_PRECIOS` (`createPriceList`, `renamePriceList`, `saveListChanges`). La vista previa de un ajuste por porcentaje o monto se calcula en la PC (`precioAjustado`, la misma fórmula que el servidor). `getPriceLists` y los precios que usa la venta (`getEffectivePrices`) suman lo pendiente.
- **El servidor** (`catalog/catalogo-sin-conexion.service.ts`): precio por precio, si el que había no es el que vio la PC y otra PC lo cambió después (según la hora real guardada en `PRICE_LIST_UPDATED`), queda ese y avisa; si no, aplica el de la PC. Nombres repetidos: no se cambian (`NOMBRE_REPETIDO`). Eliminar con productos asociados: rechazo (422).
- **Reportes** (decisión del usuario): copia del servidor. Con conexión, a los 5 segundos de entrar (antes 20, SISTEMA-88) y cada 15 minutos, la PC guarda el Resumen de Hoy, Ayer, Últimos 7 días, Últimos 30 días y Este mes, de todas las sucursales y de la actual (`precargarReportes`). Sin conexión, el Resumen muestra "Sin conexión: datos al …" y avisa que no incluye lo hecho sin conexión; otro período responde que no está guardado.
- **Precarga**: categorías, laboratorios y proveedores para quien ve Productos, Inventario, Categorías y laboratorios o Listas de precios; listas de precios y el catálogo de la organización (por partes) para quien ve Listas de precios.
- Migración `20261111200000_offline_options_price_lists`: tipos de operación y el aviso `NOMBRE_REPETIDO`.

## Productos e inventario sin conexión (SISTEMA-79)

Decisión del usuario (10/11/2026): "tiene que funcionar todo de producto y todo de inventario" sin internet. Reglas en `BUSINESS_RULES.md` (productos e inventario sin conexión).

- **Bandeja**: lo de productos queda como `operacion: "CATALOGO"` (`lib/catalogo-sin-conexion.ts`: alta, edición, estado en la sucursal, códigos equivalentes, eliminar y categoría o laboratorio nuevo); lo de inventario, como `operacion: "INVENTARIO"` (`lib/inventario-sin-conexion.ts`: ingreso, ajuste, devolución al proveedor y corrección de lote). Se guardan con `lib/guardar-en-la-pc.ts` y se mandan en orden con lo demás: `POST catalog/offline` e `inventory/offline` de la sucursal (o `/firmada`).
- **Dónde se decide**: en el cliente de la API (`createCatalogProduct`, `updateCatalogProduct`, `updateCatalogProductImage`, `changeBranchProduct`, `addEquivalentBarcode`, `removeEquivalentBarcode`, `deleteUnusedCatalogProduct`, `createCatalogNamedItem`, `receiveStock`, `adjustStock`, `createSupplierReturn` y `editLotMetadata` de `lib/api.ts`). Intentan con conexión y, si no hay, quedan en la PC. Lo de un producto o un lote que ya tiene algo sin enviar (o que se creó sin conexión) va directo a la PC, detrás. La edición sin conexión sólo manda los datos que cambiaron respecto de lo que se ve.
- **Producto nuevo con stock inicial** (SISTEMA-183): quedan dos operaciones, el alta y después el ingreso, con el mismo id de producto. Se mandan en ese orden. Al editar uno sin stock (SISTEMA-205) quedan la edición y el ingreso.
- **Lo que se ve**: el catálogo, las opciones (categorías y laboratorios) y el stock parten de la copia del servidor y le suman lo pendiente (`productosConPendientes`, `opcionesConPendientes`, `stockConPendientes`), con la etiqueta "Por enviar" en Productos. Un producto nuevo tiene el id de la PC y se usa enseguida (vender, recibir, ajustar). Un lote nuevo se ve con un id de la PC (`pc|producto|número`) y las operaciones lo nombran por producto y número.
- **Precarga**: con conexión, al entrar y cada 10 minutos, se guardan las categorías, los laboratorios y los proveedores, para el formulario de producto y los movimientos de inventario. Al llegar lo hecho sin conexión se actualiza todo (catálogo y stock bajan sólo lo que cambió).
- **El servidor** (`catalog/catalogo-sin-conexion.service.ts`, `catalog/producto-sin-conexion.ts`, `inventory/inventario-sin-conexion.ts` y `InventoryService.inventoryOffline`): registra cada operación una sola vez, en una transacción con su auditoría (`origen: SIN_CONEXION`) y sus avisos; usa la hora real en los movimientos de inventario; resuelve la categoría o el laboratorio creado sin conexión aunque se haya usado uno existente.
- **Rechazos**: eliminar de la sucursal con un stock distinto al que se vio, eliminar un producto que se usó mientras tanto, o una operación sobre un producto o lote que ya no existe responden 422 y quedan "Rechazada" en el panel. No se usa 404/409, que en la bandeja significan "queda para su dueño".
- **Caja**: productos e inventario no mueven Caja, así que lo pendiente de ellos no bloquea el cierre.
- **Fuera de alcance**: buscar datos de un producto en internet (referencias externas) sigue necesitando conexión. La búsqueda de medicamentos usa la base de la PC (SISTEMA-69). Categorías, laboratorios y listas de precios: SISTEMA-80.
- Migración `20261111100000_offline_catalog_inventory`: tipos de operación y de aviso.

## Proveedores y cuentas por pagar sin conexión (SISTEMA-73)

Decisión del usuario (10/11/2026): que Proveedores y Cuentas por pagar funcionen sin internet de la misma manera que los otros módulos. Reglas en `BUSINESS_RULES.md` (proveedores y cuentas por pagar sin conexión).

- **Bandeja**: el alta, la edición y la baja o restauración de un proveedor quedan como `operacion: "PROVEEDOR"` (`lib/proveedores-sin-conexion.ts`); la deuda, el pago y la anulación, como `operacion: "PAGAR"` (`lib/pagar-sin-conexion.ts`). Se guardan con `lib/guardar-en-la-pc.ts`: firmadas por quien las hizo y con una hora siempre posterior a lo último de la PC, así un pago nunca llega antes que su deuda ni una deuda antes que su proveedor. Se mandan en orden con lo demás: `POST suppliers/offline` y `POST supplier-payables/offline` (o `/offline/firmada`).
- **Dónde se decide**: en el cliente de la API. Proveedores: `createParty`, `updateSupplierTerms` y `setSupplierActive` de `lib/api.ts`. Cuentas por pagar: `createPayable`, `paySupplier` y `voidSupplierPayment` de `supplier-payables/api.ts`. Intentan con conexión y, si no hay, quedan en la PC. Lo de un proveedor o una deuda que ya tiene algo sin enviar va directo a la PC. Una deuda (o una compra) de un proveedor dado de alta sin conexión también espera en la PC, detrás del alta.
- **Lo que se ve**: Proveedores parte de la lista del servidor y le suma lo pendiente (`proveedoresConPendientes`), con la etiqueta "Por enviar"; el proveedor nuevo aparece también en Compras y en Cuentas por pagar. Cuentas por pagar, sin conexión o con algo sin enviar, arma la página en la PC (`deudasConPendientes` y `paginaDeDeudas`) desde la copia `base-local`: suma las deudas nuevas, las de recepciones o compras directas sin enviar con "Dejar pendiente de pago", los pagos (repartidos del vencimiento más viejo al más nuevo) y las anulaciones. La fecha de hoy es la del servidor según la PC.
- **Precarga**: con conexión, al entrar y cada 10 minutos, el shell guarda la lista de proveedores y, si el rol ve Cuentas por pagar, la copia de deudas y las opciones.
- **El servidor** (`parties/proveedor-sin-conexion.ts`, `supplier-payables/pagar-sin-conexion.ts`, `common/offline/registro-sin-conexion.ts`):
  - registra cada operación una sola vez (`OfflineOperation`); proveedor, deuda y pago creados sin conexión llevan como id la clave de la PC;
  - usa la hora real en el alta, la deuda, el pago y la anulación, y la anota en la auditoría (`origen: SIN_CONEXION`);
  - acepta nombrar la deuda por su id o por su clave (la de una deuda cargada sin conexión o la de una recepción), el pago por su id o su clave, y la compra vinculada por su id o por la clave de un pedido hecho sin conexión;
  - cada operación es una sola transacción, con su auditoría, sus avisos y la marca "sincronizada por otro";
  - una edición sin conexión sólo aplica los campos que se cambiaron y no pisa los que otra PC cambió después (se comparan con la auditoría, por su hora real);
  - avisos nuevos: `PROVEEDOR_INACTIVO`, `COMPROBANTE_REPETIDO`, `PAGO_SUPERA_SALDO` y `PAGO_YA_ANULADO` (además de `CONFIGURACION_PISADA`).
- **Rechazos**: una deuda exactamente repetida, o un pago o anulación cuya deuda o pago no existe en el servidor, responden 422 y quedan "Rechazada" en el panel. No se usa 404/409, que en la bandeja significan "queda para su dueño" y frenarían el resto de la sucursal.
- **Caja**: proveedores y cuentas por pagar no mueven Caja, así que lo pendiente de ellos no bloquea el cierre.
- Migración `20261110100000_offline_payables`: tipos de operación y de aviso.

## Base de medicamentos en la PC (SISTEMA-69)

- La PC guarda la base de medicamentos completa (~18.000 productos, 4,3 MB) y los exhibidores (`lib/base-medicamentos-local.ts`). La baja con conexión al entrar, al volver internet y cada 10 minutos, pero sólo si cambió: `GET catalog/medicine-references/base-local?version=` responde `items: null` si la PC ya tiene esa versión. Así entra la actualización de precios de las 9 y las 17.
- Sin conexión, buscar medicamentos (por nombre, droga, laboratorio o código), buscar por código y leer exhibidores usan esa copia, en todas las pantallas. La búsqueda es la misma que la del servidor.
- Un exhibidor armado sin conexión se usa enseguida y se manda solo al volver. Si el servidor lo rechaza, se descarta, porque la compra ya llevó sus unidades.
- Crear productos del catálogo sin conexión: SISTEMA-79 (productos e inventario sin conexión).
- El nginx de producción no comprime JSON. Con `gzip_types application/json` la descarga bajaría a ~0,7 MB.

## Rendimiento sin conexión (SISTEMA-74)

- **Sin conexión no se sale a la red**: con la falta de conexión ya detectada, `apiFetch` responde con la copia de la PC sin intentar la red (y las escrituras quedan en la bandeja enseguida). Antes cada pantalla intentaba primero la red; si la red colgaba los pedidos en vez de rechazarlos, se acumulaban y todo se volvía cada vez más lento. Volver a conectarse lo detecta el sondeo de `/health`. Con conexión, cada pedido tiene un tiempo máximo de 30 s.
- **Bandeja en memoria**: se lee de una vez (`valores` del almacén) y se reutiliza hasta que cambie, en esta pestaña o en otra.
- **Stock por partes** (SISTEMA-77): la copia del stock sin conexión son las partes que guarda `lib/copia-por-partes.ts`, igual que el catálogo; si todavía no hay partes guardadas se usa la copia del stock entero.
- **Catálogo por partes**: la copia del catálogo sin conexión son las partes que guarda `lib/catalogo-local.ts` (antes, una respuesta de más de 8 MB no se guardaba y con catálogos grandes no había catálogo sin conexión). Ver `RENDIMIENTO.md`.

## Cómo probarlo

El service worker no corre con `pnpm dev`: se prueba con la versión compilada.

```powershell
# Con la API local corriendo (Iniciar Gestion - Pruebas.cmd)
$env:VITE_API_URL = "/api/v1"
pnpm --filter @gestion/web build
pnpm --filter @gestion/web exec vite preview --port 4173
```

Abrir http://localhost:4173, entrar y pasar por Ventas e Inventario. Para
cortar: cerrar la API, o DevTools → Network → Offline. Recargar: la app abre
con los datos guardados y el aviso. Volver a levantar la API: en hasta 15
segundos dice "Reconectando…" y vuelve a la normalidad. La copia y el service
worker se ven en DevTools → Application.

## Ofertas sin conexión (SISTEMA-103)

- Las ofertas activas y programadas (`GET offers/vigentes`) quedan en la copia local; la precarga de Ventas las baja con conexión.
- La venta sin conexión las aplica con el mismo motor de la API y manda el ahorro cobrado por renglón (`expectedOfferDiscountMinor`) y las ofertas aplicadas (`appliedOffers`). El ticket provisorio muestra cada oferta y el ahorro.
- Al sincronizar se respeta lo cobrado. Si la oferta ya no correspondía a la hora de la venta (por ejemplo, se finalizó antes), queda el aviso `OFERTA_DISTINTA`; si se pasó el stock de oferta, `TOPE_OFERTA_SUPERADO`. Ver OFFERS.md.
- Crear y editar ofertas necesita conexión.
- Mascotas (veterinarias, SISTEMA-202) necesita conexión: no guarda copia en la PC.
- Trabajos (ópticas, SISTEMA-206) también, y sin internet no se cobra un trabajo: se avisa al confirmar.

## Con la API en Docker y dos copias (SISTEMA-106)

Revisado el 14/11/2026 al separar la API en procesos (`DOCKER.md`). La web, el
service worker y la copia local no cambiaron; lo que sigue es cómo convive el
modo sin internet con el servidor nuevo.

- **Sincronizar con dos copias**: cada operación sin conexión se registra una
  sola vez en PostgreSQL por su id (`OfflineOperation`, `clientOperationId`).
  Un reintento puede caer en la otra copia y recibe el mismo resultado: la
  exclusión está en la base, no en la memoria de un proceso.
- **Claves de la PC y sesiones**: están en la base (`OfflineDeviceKey`,
  `AuthSession`); cualquier copia las valida.
- **Publicación con pausa** (hay migraciones): nginx responde 502 y la web pasa
  a sin conexión, como con el servidor caído. Se sigue vendiendo y se
  sincroniza al volver. **Publicación sin pausa**: se reinicia de a una copia y
  la web no lo nota.
- **nginx no reenvía ventas**: sólo pasa a la otra copia cuando no llegó a
  conectar. Un pedido de escritura cortado a mitad vuelve como error y la web
  lo reintenta con el mismo id. No agregar `non_idempotent` a
  `proxy_next_upstream`.
- **Hora**: la web sigue tomando la hora del encabezado `Date`. Las dos copias
  están en el mismo servidor y comparten reloj. Si algún día hay más de un
  servidor, todos tienen que sincronizar la hora (NTP) o la tolerancia de la
  hora de las ventas sin conexión daría avisos falsos.
- **Facturas de ventas sin conexión**: la web sigue pidiendo el envío a la API
  al sincronizar; la cola que reintenta corre ahora en el `worker`. Si el
  worker está detenido, las facturas quedan en espera, no se pierden.
- **Límite de login**: al volver la conexión, quien entró sin internet con su
  contraseña inicia su sesión real con **un** intento (no hay reintentos en
  bucle). Si ese correo está bloqueado por 8 fallos, la web pide ingresar de
  nuevo y hay que esperar hasta 5 minutos; las ventas pendientes quedan en la
  PC y se envían después. Renovar una sesión abierta no pasa por el login y
  nunca se bloquea.
- **Cambio de dirección de la web** (dominio propio): la copia local, la app
  instalada y las ventas sin enviar están atadas a la dirección. Sincronizar
  todo antes y hacerlo una sola vez (`ESCALABILIDAD.md`).

Sin verificar: `scripts/probar-sin-conexion.mjs` contra la API en contenedores.
Correrlo en el pase a test, antes de producción.

## Cortes de pocos segundos (SISTEMA-194)

Un microcorte ya no pasa la pantalla a la copia de la PC: se espera hasta 4 s y la conexión se
vuelve a probar al segundo. Ver «Sin titileos» en `RENDIMIENTO.md`.

## Si la respuesta se pierde (SISTEMA-216)

El corte puede llegar justo después de que el servidor guardó: la PC no se entera, cree que no salió y la vuelve a
mandar. Antes, un ingreso de stock, un ajuste, una devolución al proveedor, un movimiento de caja, una transferencia o
un alta podían quedar **dos veces**.

- Cada operación tiene **una sola clave**, la misma con conexión y en la bandeja de la PC. En la web la da
  `conClaveDeOperacion` (`lib/clave-de-operacion.ts`): si falla, el reintento de lo mismo dentro de los 10 minutos usa
  la misma; si sale bien, la próxima carga igual es otra.
- En la API, el inventario usa `unaSolaVezConClave` (`common/offline/registro-sin-conexion.ts`), que anota la operación
  en el mismo registro que las de sin conexión. En productos, clientes, proveedores, movimientos de caja y puntos la
  clave es el id de lo que se crea. Repetida, devuelve lo que ya había; con otros datos, se rechaza.
- **Una operación nueva que mueva stock o plata lleva su clave**, y si puede quedar en la PC, la guarda con esa misma.

## Estado de la primera copia (SISTEMA-181)

Al entrar con conexión, la copia se actualiza en segundo plano sin mostrar
texto, porcentaje ni iconos en el menú. La medición interna pondera por igual
stock, catálogo y fichas de venta según los permisos del operador para esa
sucursal. El 100 % sólo confirma esas copias. Caja, clientes, cuentas y recursos descargables se actualizan
por separado. Si se interrumpe la conexión antes de terminar, puede faltar
información para operar. La actualización se reintenta al reconectar y en
el ciclo periódico.

Catálogo y stock mantienen cada uno su último índice confirmado mientras
se actualizan. Si una transacción de la tanda falla, no se publica el índice
nuevo. Las fichas actualizan productos e índices de búsqueda por partes.
Para usar la ficha como fuente de precios se exige que haya terminado la
copia y que sea la misma generación durante toda la lectura. Si se corta en
medio, puede hacer falta recuperar internet para volver a calcular precios.

Las copias nuevas de la ficha de venta agrupan hasta 128 productos de una
misma parte por registro. El primer id ordenado es la clave del bloque.
Los índices de código y comienzo de palabra señalan bloques candidatos.
Cada coincidencia se verifica sobre el producto, antes de devolverlo.
El reemplazo de la parte y su versión comparten una transacción. Si falla la
escritura, se revierte incluso el borrado de los registros anteriores.

El usuario, empresa y sucursal se identifican con un número interno asignado
en una transacción y sin reutilizar números de copias eliminadas. Los bloques
tienen sus propios metadatos. Las copias anteriores de una fila por producto
mantienen su formato y no necesitan una descarga al instalar esta versión.
Al borrar los datos de un operador se limpian ambos formatos en todas sus
sucursales. El catálogo armado en memoria se conserva para una sola sucursal
a la vez. El cambio de sucursal conserva las demás copias en disco.

Los selectores pueden usar la copia de nombres de listas sin leer los precios
de todos los productos. Para editar sin conexión se usa la copia completa.
El listado completo de precios de una empresa se guarda como un único
`Blob` de hasta 64 MiB por operador y empresa. Las respuestas anteriores en
texto siguen siendo legibles. La precarga no interpreta el JSON de todos
los precios. Las otras respuestas mantienen el límite general de 8 × 1024 ×
1024 caracteres. Si una respuesta excede el tope, la copia no se actualiza.
La medición interna de las tres copias no certifica la disponibilidad de este listado.

Ver las [mediciones y pruebas de reingreso](SISTEMA-181.md).
