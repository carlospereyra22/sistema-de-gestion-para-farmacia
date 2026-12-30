# Decisions

## DECIDED

- 27/12/2026 (SISTEMA-207): un usuario puede tener varias cajas abiertas a la vez (pedido
  del usuario). Reemplaza la decisión del 06/11/2026 (SISTEMA-42) de una caja por usuario,
  que buscaba que compartir un usuario no reemplazara pagar otro: el cobro sigue siendo por
  usuario activo y por sucursal, pero la caja ya no lo hace cumplir. Cada caja conserva su
  sesión, su efectivo y su cierre. Con varias propias abiertas ninguna se elige sola.

- 26/12/2026 (SISTEMA-206): la óptica es un rubro más, con un módulo propio (Trabajos). El
  trabajo se cobra con una venta común enlazada, y no con un cobro aparte: así Caja, stock,
  factura, reportes y anulaciones no se duplican. La seña es esa misma venta con una parte a
  cuenta corriente; por eso se permite aunque el cliente no tenga crédito, con tope en lo
  acordado. La obra social es un cliente, con su cuenta. Ver `OPTICA.md`.

- 24/12/2026 (SISTEMA-203): pasar mercadería entre empresas del mismo dueño (pedido del
  usuario) es la misma transferencia de siempre con una empresa destino, y no una venta en
  una y una compra en la otra. Pasa al costo y las dos lo anotan en su contabilidad: así no
  se cuenta dos veces en los reportes ni deja una ganancia que no existió. Quiénes son «del
  mismo dueño» sale del rol Dueño, sin una lista de empresas. El PVP viaja con el producto,
  aunque la empresa no use la base (decisión del usuario), y lo que va bajo receta a una que
  no es farmacia sólo avisa (decisión del usuario). La factura entre CUIT distintos no se
  emite desde la transferencia hasta que lo confirme el contador. Ver `EMPRESAS.md`.

- 24/12/2026 (SISTEMA-202): la veterinaria es un rubro más del mismo sistema, con un
  módulo propio (Mascotas) y no un sistema aparte. La mascota cuelga de un cliente y usa
  los permisos de Clientes. Una vacuna, un control y un baño son el mismo registro
  (`MascotaAtencion`) con una próxima fecha opcional, en vez de una tabla por cosa. Los
  módulos de un solo rubro se declaran en `MODULO_SOLO_DE`. Ver `MASCOTAS.md`.

- 22/12/2026 (SISTEMA-184): cada talle y color es un producto común agrupado bajo un
  modelo, en vez de una tabla de variantes con su propio stock. Así ventas, compras, stock,
  códigos y reportes no cambian. El nombre completo lo arma el sistema, porque tickets y
  reportes muestran sólo el nombre. Ver `TALLES_Y_COLORES.md`.

- 22/12/2026 (SISTEMA-184): las reglas de redondeo se aplican al vender en Ventas y no al
  guardar el precio. La primera versión pisaba el precio guardado y apagar la regla no lo
  devolvía (lo rechazó el usuario). La cuenta está en la web (también sin conexión) y en la
  API, que manda al cobrar. Ver `REDONDEO.md`.

- 22/12/2026 (SISTEMA-183): los productos sin lote usan un `ProductLot` interno por
  costo (y por vencimiento, si vencen), en vez de stock sin lote. Ventas, transferencias, catálogo y reportes
  siguen igual, y la ganancia histórica no cambia: los reportes usan el costo actual del
  lote, así que un único lote para todo la habría alterado con cada compra.

- 14/12/2026 (SISTEMA-152): permisos detallados (pedido del usuario, después de un
  relevamiento de todo lo que cada permiso dejaba hacer). Son códigos nuevos en la
  tabla `Permission`, no un esquema nuevo: la API pide el detallado en cada acción y
  la migración se los da a quien tenía el amplio. Una venta sin conexión no se rechaza
  por ellos. Roles sugeridos Cajero y Encargado. Ver `BUSINESS_RULES.md`.
- 14/12/2026 (SISTEMA-152): planes Farmatec Gestión, E-commerce e Intelligence
  (pedido del usuario, con el folleto comercial). El plan define precio, cupos y qué
  módulos tiene: el catálogo online y la IA se prenden y apagan con el plan, en vez de
  una tabla de módulos aparte. La 2ª sucursal cuesta distinto que las siguientes y cada
  sucursal trae 3 usuarios. La promoción de alta es editable y cada farmacia copia la
  vigente al darse de alta. Estándar queda para lo existente. Ver `PLATFORM.md`.
- 11/12/2026 (SISTEMA-138): el PVP vive en una sola base y la corrida de las 09:00 y 17:00
  lo aplica a todas las farmacias desde PostgreSQL, una vez por remedio y sólo a lo que
  cambió. Cada farmacia sigue guardando su precio de venta (caja, fraccionado, recargo o
  manual): calcularlo en cada lectura obligaba a tocar ventas, catálogo y preventa. Ver
  `PRODUCTS.md`.
- 15/11/2026 (SISTEMA-107): el catálogo online (con sus ofertas) es un módulo aparte
  que el superadmin habilita por farmacia desde el panel de plataforma; no viene por
  defecto (pedido del usuario). Apagarlo oculta y bloquea, no borra.
- 15/11/2026 (SISTEMA-107): ofertas en el catálogo online con el mismo motor de Ofertas
  y un canal por oferta (mostrador, catálogo o ambos), en lugar de un sistema aparte. Las
  existentes quedan en mostrador y Ventas no cambia. La de medio de pago es sólo de
  mostrador; el tope total es compartido entre canales. El servidor calcula precios y
  descuentos del carrito y del pedido. Ver `OFFERS.md` y `CATALOGO_ONLINE.md`.
- 15/11/2026 (SISTEMA-107): catálogo online (pedido del usuario). Sitio público
  aparte, `apps/catalogo` (`<sitio del catálogo>/<slug>`, su propio sitio de Netlify), para
  que el link que recibe el cliente no lleve a la gestión ni cargue su código; la API sólo
  acepta ese origen en `/api/v1/catalogo/...` (`CATALOGO_ORIGIN`) y su proxy sólo reenvía esas rutas,
  con usuarios del portal atados a un cliente y sesión propia en la base (no `User`). Los
  medicamentos bajo receta no se publican. El pedido no mueve stock, caja ni cuenta
  corriente: la farmacia lo confirma y lo vende después en Ventas. Sin permisos nuevos:
  configurar y dar usuarios pide `ORGANIZATION_MANAGE`; ver pedidos `SALE_READ` y
  resolverlos `SALE_MANAGE`. Un switch decide si se muestran los productos sin stock de la
  sucursal elegida. Ver `CATALOGO_ONLINE.md`.
- 11/11/2026 (SISTEMA-90): al cambiar un filtro, el Resumen de Reportes conserva lo que se
  ve (atenuado, con "Actualizando…") hasta que llega la respuesta, en vez de volver al
  esqueleto; así números y gráficos pasan de lo anterior a lo nuevo. Reemplaza lo de
  SISTEMA-11 de mostrar el esqueleto con filtros distintos. Con error o de otra organización
  no se muestra lo viejo. Los KPI cuentan en 2,3 s con `easeOutPower` y cada widget anima su
  entrada al verse por primera vez (`docs/REPORTS_PLAN.md`). Sin librerías nuevas.
- 11/11/2026 (SISTEMA-87): Reportes tiene una entrada animada (pedido del usuario): los
  números de los KPI suben desde 0, las tarjetas y los paneles aparecen de a uno, la línea
  de evolución se dibuja y las barras crecen. Sólo la primera vez que se abre Reportes en la
  sesión del navegador (`sessionStorage`), para que no se repita en cada entrada; después
  todo aparece directo y al cambiar un filtro los gráficos hacen una transición corta.
  Nunca anima sin conexión, con la copia guardada ni con "reducir movimiento"
  (`lib/animacion-reportes.ts`). Sin librerías nuevas: CSS, `requestAnimationFrame` y la
  animación de ECharts.

- 11/11/2026 (SISTEMA-86): Inicio funciona sin conexión. A diferencia de Reportes (copia
  del servidor), Inicio muestra "lo de hoy en esta sucursal": las ventas parten de la copia
  y suman las de la PC sin enviar, y los demás KPI se calculan con las copias de la PC con el
  mismo criterio que el servidor (`lib/inicio-sin-conexion.ts`). El buscador de medicamentos,
  sin conexión, consulta la base de medicamentos de la PC en lugar de AlfaBeta (pedido del
  usuario). Se hizo sobre el rediseño de Inicio de SISTEMA-85.

- 11/11/2026 (SISTEMA-81): Asignar cobros pendientes de caja deja de ser "sólo con conexión"
  (decisión del 09/11/2026): asignar caja, incorporar a una sesión y quitar la caja son
  operaciones de caja sin conexión (`cash/offline`, tipos `COBRO_DESTINO`,
  `COBRO_INCORPORAR` y `COBRO_QUITAR`). Ante un choque no se mueve plata: queda aviso
  (`COBRO_YA_ASIGNADO`, o `CAJA_CERRADA` si la sesión ya se cerró). La incorporación con y
  sin conexión comparte el mismo código (`incorporarCobro`). También: la creación de
  productos en tanda desde una factura de Compras funciona sin conexión, y una compra con un
  producto creado sin conexión espera en la PC detrás de su alta. Una escritura automática
  que la pantalla hace al abrirse (preparar las categorías por defecto en Productos) no se
  intenta sin conexión: su error aparecía como aviso en otras pantallas.

- 10/11/2026 (SISTEMA-80): Categorías y laboratorios y listas de precios funcionan sin
  conexión con el mismo circuito que productos (`catalog/offline`, nuevos tipos de
  operación); la regla de choques es la de productos: el cambio más reciente gana, dato por
  dato y precio por precio. La vista previa de un ajuste de precios sin conexión la calcula
  la PC con la misma fórmula que el servidor. Reportes deja de ser "sólo con conexión"
  (decisión del 09/11/2026) pero no se calcula en la PC: los reportes suman lo de todas las
  PCs y sucursales, y recalcularlos en el navegador duplicaría la lógica del servidor con
  datos incompletos. Sin conexión se muestra la copia guardada del servidor con la hora de
  los datos (decisión del usuario); la PC guarda cada 15 minutos los períodos habituales.

- 10/11/2026 (SISTEMA-79): Productos e inventario funcionan sin conexión con el mismo
  circuito que los demás módulos: la operación queda en la bandeja de la PC, firmada, y se
  registra al volver con `OfflineOperation` (rutas `catalog/offline` e `inventory/offline`
  de la sucursal, más `/firmada`). Reemplaza la decisión del 09/11/2026 que los dejaba sólo
  con conexión. Reglas de los choques en `BUSINESS_RULES.md` (decisiones del usuario). Para
  saber si otra PC cambió el mismo dato de un producto, la edición con conexión pasa a dejar
  en la auditoría (`PRODUCT_UPDATED`) qué datos cambió; antes no quedaba registro. Un lote
  creado sin conexión no tiene id: las operaciones lo nombran por producto y número, que es
  único en la sucursal. Los métodos del catálogo y del inventario se separaron en
  validación y trabajo dentro de la transacción (`crearEnTx`, `editarEnTx`, `recibirEnTx`,
  `ajustarEnTx`, `devolverEnTx`) para registrar la operación sin conexión en la misma
  transacción. Las listas de precios, la pantalla Categorías y laboratorios y la búsqueda de
  datos en internet siguen necesitando conexión.

- 10/11/2026 (SISTEMA-78): Costos de inventario por partes, como el stock
  (`GET inventory/costs/versiones` y `costs/partes`): una venta no cambia ningún costo y no
  se vuelve a bajar nada. El estado de cuenta se pide sólo para lo que se imprime
  (`customerId`, `desde`; el saldo anterior lo calcula la base) y ya no se precarga entero
  cada 10 minutos (11,5 MB por PC). Sin conexión se arma con los movimientos guardados de
  cada cliente: alcanza con los clientes con saldo y los que se abrieron en esa PC
  (decisión del usuario); un cliente saldado que nunca se abrió no aparece.

- 10/11/2026 (SISTEMA-77): El stock de la sucursal se sincroniza por partes, como el
  catálogo (`GET inventory/stock/versiones` y `inventory/stock/partes`): la parte de un lote
  es la de su producto. La versión resume también las cargas y devoluciones por proveedor
  de cada lote, los proveedores y si se ven costos, porque cambian lo que se devuelve. La
  copia por partes de la web es un módulo común (`lib/copia-por-partes.ts`) para catálogo y
  stock. Lo que depende del día (vencido, por vencer) no se guarda: se calcula al armar.
  Prueba de carga con 10 PCs y 60.000 productos: de 16 s a 1 s por actualización y de
  2.829 MB a 4 MB en 5 vueltas (ver `RENDIMIENTO.md`).

- 10/11/2026 (SISTEMA-76): El worker del lector de PDF (facturas de Compras y pedidos de
  Distribución) se crea desde una copia en memoria (blob) de su código, cargado como parte
  de la app con `?raw`, y no desde su dirección: pdf.js lo pide por red cada vez que lee un
  PDF y sin conexión fallaba si el navegador no lo tenía guardado. Se descartó pedirlo con
  `fetch` (en desarrollo Vite lo devuelve modificado y no anda como blob) y correr pdf.js en
  la pestaña sin worker (traba la pantalla con PDF grandes).

- 10/11/2026 (SISTEMA-75): Cuentas corrientes con saldos calculados en el servidor
  (decisión del usuario). `GET customer-accounts` devuelve cada cliente con su saldo, la
  cantidad de movimientos y el último cobro (sin contar anulaciones), sumados en
  PostgreSQL, y ya no sus movimientos: con 3.000 clientes de 20 movimientos bajó de 27 MB y
  1,4 s a 1 MB y 0,14 s. Los movimientos de un cliente se piden al abrirlo
  (`GET customer-accounts/:customerId/movements`). Para no contar dos veces lo que la PC
  envió y el servidor ya registró, la web pide los movimientos sólo de los clientes con
  operaciones pendientes en la bandeja. La precarga guarda los movimientos de los clientes
  con saldo (los mismos que ya guardaban sus artículos) y sólo los vuelve a pedir si
  cambiaron el saldo o la cantidad; los movimientos nunca se borran, así que alcanza con
  eso.

- 10/11/2026 (SISTEMA-74): Rendimiento con catálogos e historiales grandes (60.000
  productos o más). El catálogo se sincroniza por partes: 256 partes por los dos primeros
  caracteres del id, cada una con una versión que resume su contenido
  (`GET catalog/products/versiones` y `catalog/products/partes`); la PC las guarda en
  IndexedDB y sólo pide las que cambiaron. Se descartó invalidar todo el catálogo con una
  versión única (la corrida de precios y cada edición forzaban bajar 46 MB) y llevar
  historial de cambios por producto (las eliminaciones y los cambios de códigos no dejan
  rastro). Las relaciones de Prisma con claves de varias columnas no se usan para listados
  grandes: arman una condición por fila que PostgreSQL rechaza con unos miles. Compras e
  historial de Inventario traen por defecto los últimos 90 días (Compras, además, los
  pedidos abiertos); para lo anterior se eligen fechas (decisión del usuario). Sin conexión
  conocida la web no sale a la red y responde con la copia; con conexión cada pedido tiene
  un tiempo máximo de 30 s. nginx comprime el JSON menos en `/auth/`. Detalle y mediciones
  en `RENDIMIENTO.md`.

- 10/11/2026 (SISTEMA-73): Proveedores y Cuentas por pagar funcionan sin conexión, con el
  mismo circuito que los demás módulos: la operación queda en la bandeja de la PC, firmada,
  y se registra al volver con `OfflineOperation` (rutas `suppliers/offline` y
  `supplier-payables/offline`, más `/firmada`). Reemplaza la decisión del 09/11/2026 que las
  dejaba sólo con conexión (Reportes sigue sólo con conexión). Para ver Cuentas por pagar sin
  conexión la PC guarda una copia (`GET supplier-payables/base-local`: todas las deudas con
  saldo y las últimas 100 saldadas) y arma el listado con el mismo cálculo y los mismos
  filtros que el servidor; con conexión y sin nada pendiente se sigue usando el listado del
  servidor. Proveedor, deuda y pago creados sin conexión usan la clave de la PC como id, y el
  servidor acepta nombrar una deuda por su clave (`operationId`), así también se paga la
  deuda de una recepción sin enviar. Los rechazos definitivos de estas rutas sin conexión
  responden 422 y no 404/409, porque esos códigos significan "queda para su dueño" en la
  bandeja y frenarían el envío del resto de la sucursal.

- 07/11/2026 (SISTEMA-58, arreglos de la prueba): El menú muestra solo las pantallas cuyo
  permiso de lectura tiene el rol, con el mismo permiso que pide la API al cargarlas
  (`lib/workspace-permissions.ts`). Categorías y Listas de precios piden administrar el
  catálogo, y Transferencias, administrar inventario. Una pantalla sin permiso pedida por la
  dirección muestra Inicio. La API sigue siendo la autoridad: esto evita ofrecer lo que después
  se rechaza. Al iniciar sesión con usuario y clave se entra siempre a Inicio; recargar la
  página conserva la pantalla. Los costos de los productos tienen permiso propio
  (`COST_READ`), controlado en la API: la consulta de stock no manda el costo y la de costos
  se rechaza. Antes los veía cualquiera que consultaba stock; la migración se lo da a esos
  roles, menos al Empleado, para que nadie pierda lo que veía. Las ganancias ya tenían el suyo
  (`REPORT_PROFIT_READ`) y solo aparecen en Reportes.

- 07/11/2026 (SISTEMA-58): El corte se aplica con un interceptor global y no con un guard por
  controller, para que ninguna ruta nueva quede afuera por olvido: lo exceptuado se marca, y un
  test fija la lista completa. Ante cualquier duda deja pasar, porque cortar a quien pagó es
  peor que dejar pasar a quien debe. Responde 402 con código, que la web distingue de un error
  común. El aviso va en el encabezado y no en una franja arriba del sistema: la franja empujaba
  el punto de venta y escondía el botón Cobrar. Al terminar una prórroga, el atraso se cuenta
  desde la deuda real y no desde la prórroga, a pedido del usuario: si no, cada prórroga
  regalaba otros 10 días de gracia y corría todo el corte.

- 07/11/2026 (SISTEMA-57): El cupo se valida dentro de la transacción con un bloqueo sobre
  la suscripción, también desde el panel, para que una ampliación no quede sin cobrar. El
  código de sucursal deja de pedirse: se genera del nombre y la API sigue aceptándolo
  porque la web se publica a mano y puede quedar atrás. El catálogo externo se habilita por
  una lista separada por comas en la variable que ya existía: el valor actual de producción
  sigue siendo válido y no hace falta migrar nada. Sumar una farmacia es un cambio de
  configuración en el servidor, a propósito: hoy el catálogo es de Juncos y darlo a otra
  farmacia es una decisión comercial, no algo automático del alta.

- 07/11/2026 (SISTEMA-56): Las suscripciones se cobran mes adelantado. Los pagos no se
  imputan en una tabla: una función pura los reparte del cargo más viejo al más nuevo
  cada vez que hace falta, porque así anular un pago no tiene nada que deshacer y
  `paidThrough` no puede desincronizarse. Esto reemplaza a la tabla de imputaciones
  prevista en el plan. El cálculo corre en la misma transacción que el pago y también
  genera lo que falte, para que un pago reactive al instante y no dependa del proceso
  programado. Una farmacia bloqueada que salda su deuda recibe condonados los meses que
  pasó sin servicio, porque si no quedaría bloqueada sin nada que pagar.

- 07/11/2026 (SISTEMA-55): El estado comercial de una farmacia se calcula por fechas y no
  se guarda, para que el corte no dependa de un proceso programado y un pago reactive al
  instante. El día comercial cambia a las 06:00 de Argentina. El plan nace sin importes:
  los precios se cargan desde el panel y no quedan escritos en el repositorio.

- 06/11/2026 (SISTEMA-54): Recibir mercadería y pagar a proveedores tienen permisos
  propios (`PURCHASE_RECEIVE`, `PAYABLE_PAY`). Antes venían junto con comprar y con
  cargar facturas, así que no se podía delegar una tarea sin dar la otra. La migración
  se los da a quienes ya tenían el permiso anterior, para que nadie pierda acceso.
  Quien solo recibe no ve costos: se quitan en la API, no en la pantalla. Las farmacias
  nuevas arrancan con un rol `EMPLEADO` de mostrador porque `USER` no tiene permisos.
  Listar las sucursales propias y leer el encabezado del ticket ya no exigen
  `ORGANIZATION_READ`: toda la web depende de eso y sin ello un rol de mostrador no
  podía entrar.

- 06/11/2026 (SISTEMA-50): El superusuario de plataforma es una tabla propia
  (`PlatformAdmin`), no un `Permission`, porque `roles.service.ts` acepta cualquier
  código y una farmacia podría asignárselo. Se otorga solo por comando en el servidor,
  sin endpoint. Las rutas `/platform` responden igual que una ruta inexistente a
  cualquiera que no sea administrador, también sin sesión. El segundo factor es TOTP
  con `node:crypto`, sin dependencia nueva, y el bloqueo por intentos va en el paso del
  código: en la clave, cualquiera con el correo podría dejarnos afuera del panel.

- 06/11/2026 (SISTEMA-49): El cambio obligatorio de contraseña se controla en
  `JwtAccessGuard` y no solo en la web: al consultar la sesión en cada pedido ya tiene
  el dato, y cubre todas las rutas sin marcar cada controller. Solo las rutas con
  `@AllowPendingPasswordChange` pasan. Restablecer la clave de otro usuario desde
  Administración activa el cambio obligatorio, porque quien la restablece la conoce.

- 06/11/2026 (SISTEMA-48): El rol OWNER cuenta como administrador de su farmacia,
  igual que ADMIN, para archivar cierres de caja y cambiar el estado de productos por
  sucursal. Antes esos puntos exigían ADMIN y el dueño creado por el alta, que solo
  recibe OWNER, quedaba sin esas capacidades. Se corrige en el chequeo y no asignando
  ADMIN en el alta, porque eso no arreglaría a los dueños que ya existen. El panel de
  plataforma y el cobro a farmacias se planifican en `docs/PLATFORM.md`.

- 06/11/2026 (SISTEMA-42): El servicio se cobra por usuario activo y por sucursal.
  La caja no es unidad de cobro. Para que compartir un usuario no reemplace pagar
  otro, cada usuario tiene una sola caja abierta por organización (reemplazado el
  27/12/2026: puede tener varias). No se vincula un
  usuario fijo a cada caja: complicaría los cambios de turno y no agrega control.
  La regla no impide usar un mismo login en varias PC sobre una caja; eso, los
  planes y sus topes siguen en la epic Planes, suscripcion y cobro.

- 04/11/2026 (SISTEMA-26): Los medicamentos pasan a una base propia dentro de la
  base principal, no en `catalogo_juncos_external`, porque la actualiza la corrida
  de las 09:00 y 17:00 y el rol de esa base es de sólo lectura. La corrida toma de
  ahí los precios y lee Remedios y AlfaBeta por link guardado, sin buscar por
  nombre. Solo entran productos con precio y link; el resto se revisa en un Excel.
  Los dados de baja del padrón siguen publicados con precio en la web oficial:
  toman ese precio y quedan marcados.
  Ver MEDICINE_CATALOG.md.

- 02/11/2026 (SISTEMA-22): Las tablas del sistema pasan a un estilo único
  (`apps/web/src/data-table.tsx`): 14 px dato principal, 12 px encabezados y
  secundarios, números alineados a la derecha, estado con punto y texto y
  acciones con botones de ícono. Productos es la primera; el resto se migra en
  tareas siguientes. En Productos se quitan los indicadores Total y Activos (no
  indicaban nada que hacer) y quedan Sin stock, Stock bajo, Por vencer y
  Vencidos, que filtran la tabla. Los filtros adicionales dejan de estar en una
  ventana aparte. Estado y Próx. venc. siguen el orden de lotes acordado (por
  vencer, normales, vencidos) y respetan los filtros de stock y vencimiento.
  Sin cambios de API ni de base. Ver PRODUCTS.md.

- 02/11/2026 (SISTEMA-21): Las fuentes de medicamentos se consultan una vez
  para todo el SaaS y se guardan en una copia local compartida
  (`MedicineReferenceSnapshot`, sin organizationId: información pública) en la
  base comercial, no en la base separada del catálogo externo, porque la
  actualiza la propia API y la usan precios, búsqueda y escaneo. La corrida
  sigue a las 09:00 y 17:00 de Argentina (horario elegido por el negocio).
  Sigue dentro del monolito (sin worker ni servicio nuevo); la exclusión entre
  instancias es un índice único parcial en PostgreSQL. Sin umbral de salto de
  precio por ahora. Resincronizar, deshacer y pausar se hacen con un comando
  de servidor hasta que exista un rol de administrador de plataforma. Ver
  PRODUCTS.md.

- 02/11/2026 (SISTEMA-20): El código de barras es único por organización, no en
  toda la base: dos farmacias (organizaciones) pueden cargar el mismo EAN y las
  sucursales de una farmacia comparten el catálogo. `ProductBarcode` lleva
  `organizationId` con FK compuesta `(productId, organizationId)` e índice único
  `(organizationId, code)`. Se suma el tipo de código: `PACKAGE` (envase),
  `INTERNAL` (SG de etiquetas) y `EQUIVALENT` (EAN de un envase importado del
  mismo medicamento, asociado al producto nacional). Un GTIN cuenta igual con o
  sin ceros a la izquierda al buscar duplicados. Se descartó un catálogo de
  códigos compartido entre organizaciones: cada farmacia tiene su propio
  producto (precio, nombre, stock) y sus propias equivalencias. Ver PRODUCTS.md.

- 01/11/2026 (SISTEMA-17): Comprobante A4 por farmacia, aparte del ticket térmico
  de 80 mm (que no cambia). Una plantilla única que cada organización personaliza
  con logo a color (JPEG ≤ 60 KB), color de acento y pie libre; usa los datos del
  encabezado del ticket y, si es factura, los fiscales (CAE, QR). Se imprime desde
  el navegador (impresora o «Guardar como PDF»). El formato predeterminado
  (TICKET/A4) se define por organización y cada sucursal puede usar uno propio;
  sin configurar queda TICKET. El A4 no calcula importes y muestra sólo la forma
  de pago (sin recibido ni vuelto). Lectura con ORGANIZATION_READ o SALE_READ,
  cambios con ORGANIZATION_MANAGE y auditoría. Ver THERMAL_TICKETS.md.

- 01/11/2026 (SISTEMA-16): Rediseño de Ventas: catálogo + Venta actual
  protagonista en dos columnas iguales y cobro en una ventana. Se elimina la
  columna fija de cobro. El descuento general admite % o $, pero siempre se envía
  como importe en centavos. Los cálculos de la ventana (vuelto, montos rápidos,
  formato del importe) son vista previa y la API sigue validando. En Venta
  confirmada, imprimir es la acción principal; la vista previa del ticket es
  sólo visual y a pedido, y la impresión sigue por envío directo RAW. Sin cambios
  de API, Prisma ni contratos. Ver WORKSPACE.md y `docs/ventas-rediseno/`.

- 01/11/2026 (SISTEMA-10): un solo repositorio y una sola rama `main`, sin ramas
  por ambiente. Entre ambientes viaja un commit de `main` identificado con un tag
  `vX.Y.Z`; produccion se publica desde el tag ya probado en test. El ambiente hoy
  llamado "preprod" funciona como test; renombrarlo y agregar una preproduccion
  real quedan pendientes. Ver la skill `publicar-ambientes`.

- 01/11/2026: preproducción se instala en base, servicio, credenciales y sitio
  Netlify separados; no se clona producción ni se mezcla su información comercial.
  Validar una versión allí no publica ni habilita emisión fiscal productiva. Ver
  PREPRODUCCION.md.

- Login y recuperación de acceso (01/11/2026, SISTEMA-7): nueva pantalla de ingreso (`login-screen.tsx`) con panel de producto y tarjeta de acceso, paleta verde azulado intermedia entre el teal del sistema y el azul del logo. Email y contraseña, sin selector de sucursal (se elige después de entrar). «¿La olvidaste?» explica pedir una nueva al administrador, que puede restablecerla (ver BUSINESS_RULES). La recuperación por email queda para la epic Cuentas y seguridad (requiere servicio de correo). «Pedí una demo» y «Volver al sitio» usan `VITE_LANDING_URL`; sin esa variable en producción no se muestran. Nombre provisorio Farmatec.
- Reportes interactivos (31/10/2026, SISTEMA-2): las definiciones de cada metrica viven en `docs/REPORTS_PLAN.md` y los tipos en `packages/contracts/src/reports.ts`; todas las pestanas y exportaciones las comparten. Importes como centavos en string. Ventas por medio de pago restan el vuelto al efectivo (la pantalla anterior no lo hacia). Devoluciones se restan en la fecha en que ocurren. Costo y margen son estimados por costo de lote. "Todas las sucursales" se ofrece solo con 2 o mas sucursales autorizadas y se calcula en cada consulta. Umbrales por defecto editables: stock bajo 5, sin movimiento 30 dias, vencimientos 90 dias. Permisos nuevos `REPORT_PROFIT_READ` y `REPORT_EXPORT`.

- La opción «Descartar venta» del aviso de venta pendiente descarta directamente el borrador, sin segunda confirmación. No anula ni elimina ventas registradas; reemplaza la confirmación adicional acordada inicialmente.

- 20/09/2026: la venta pendiente se conserva en memoria al navegar entre apartados o Historial dentro de la misma sesión/sucursal. Al volver al punto de venta se ofrece continuar o descartar con confirmación. No se crea venta ni se reserva stock al suspender; el backend sigue validando al confirmar. Se advierte antes de recargar/cerrar pestaña, cambiar de sucursal o cerrar sesión; no hay recuperación persistente después de recargar. La organización/sucursal delimita el estado para impedir mezclar ventas.

- 20/09/2026: se incorpora Publicar Produccion.cmd como despliegue asistido. Usa una copia aislada, checks locales, release separado en Linux, verificación de migraciones históricas, respaldo con restauración de prueba y health antes de preparar SUBIR-A-NETLIFY. Reutiliza secretos y servicio existentes; Netlify sigue manual. No ejecuta seed/reset ni rollback automático de datos. Ver PUBLICAR_PRODUCCION.md. Crear/probar el lanzador no implica desplegarlo.

- 20/09/2026: se amplía la densidad seleccionable a 1–8, manteniendo 4 por defecto, según el rango mostrado por el controlador Xprinter del usuario. API y agente 1.0.4 validan este rango. La equivalencia física de cada nivel con el controlador sigue pendiente de prueba; no se extiende la compatibilidad a otros modelos.

- 20/09/2026: Tickets y comprobantes permite ajustar densidad 1–4 del perfil Xprinter XP-80 (4 por defecto). Se guarda por organización en ticketHeader, validada por API y agente, usando permisos/auditoría existentes; ventas y cobros usan el valor al cargar el documento. No modifica el diseño ni garantiza compatibilidad con otras impresoras. Requiere agente 1.0.3-pilot o posterior; actualizado en esta PC, pendiente prueba física y producción.

- 20/09/2026 (posterior a la prueba en papel): se rechazó la adaptación HTML por calidad. Se restaura RAW y se prueba un agente local instalable desde la web en cada PC. El piloto tiene selector de impresora, runtime incluido e inicio por usuario con WScript, sin consola permanente; V21 es el perfil físico y no significa Cloud V24 instalado. Ver LOCAL_PRINT_AGENT.md. No se modificó producción.

- 20/09/2026: el flujo solicitado es impresora/controlador en cada PC e impresión desde el navegador, sin agente ni Print Box. El botón compartido abre directamente el diálogo del navegador. Se adapta el formato V24 con sus bitmaps originales y medidas físicas, preservando datos reales. La equivalencia física queda pendiente de comparar papel; no se promete fuente ROM, densidad RAW ni corte controlados por CSS. Ver BROWSER_PRINT_V24.md. No habilitar Cloud V24 ni publicar el paquete anterior como si incluyera este cambio.

- Organización tiene un espacio independiente (`?pagina=organizacion`) con Datos generales, Sucursales y Tickets y comprobantes. Ya no comparte pestañas con Usuarios/Roles. Los enlaces anteriores a Administración/branches siguen abriendo Sucursales. No se agrega Configuración general ni controles para modificar el formato físico del ticket.
- Datos generales y Tickets editan la misma fuente persistida de identidad/encabezado (nombre comercial, logo, dirección, ciudad, provincia, CUIT y teléfono); no hay copias ni datos de ejemplo. El editor conserva cambios al alternar las secciones. Los nombres de atención usan la edición existente por usuario/organización.
- Sucursales incorpora dirección, ciudad, provincia y teléfono opcionales. Crear, editar, desactivar, reactivar y eliminar requieren ORGANIZATION_MANAGE y registran auditoría. La eliminación es lógica (`deletedAt`) y se admite solo sin registros comerciales/cajas vinculados; las sucursales con historial pueden desactivarse y reactivarse. No se elimina historial ni se reutiliza su código. Se conserva al menos una sucursal activa y se deben cerrar sus cajas antes de desactivarla. El selector operativo muestra solo activas y conserva la selección mientras siga válida.
- Despliegue: ejecutar las migraciones versionadas antes de iniciar la nueva API y regenerar Prisma al construir. `20260920010000_branch_details` agrega columnas con valores vacíos para sucursales existentes. Aplicada únicamente en gestion_dev local el 20/09/2026, junto con la migración pendiente de la cola V24 (solo esquema; la cola continúa deshabilitada). No se desplegó al VPS.

- El encabezado presenta un menú de cuenta con iniciales, nombre configurado (o nombre del comercio) y sucursal activa. El correo y Cerrar sesión quedan dentro del desplegable. Usa los datos existentes de auth/me; no modifica autenticación ni permisos. Escape y clic exterior cierran el menú; los atajos de búsqueda de Ventas se suspenden mientras está abierto.

- Productos muestra 10 resultados por página, usando el mismo componente visual de paginación que el historial de ventas. La búsqueda y los filtros se aplican al catálogo cargado completo antes de paginar; cambian a la primera página y se ajusta la página al reducirse los resultados. No cambia la API ni las operaciones del catálogo.

- Los cobros de cuenta corriente muestran un diálogo de confirmación con el diseño de ventas y las acciones Cerrar / Imprimir ticket. El ticket identifica el recibo, pero omite los códigos internos de venta debajo de los artículos; esos vínculos se conservan en el sistema y en auditoría. La reimpresión sigue disponible en Historial.

- Node.js 24, TypeScript strict, pnpm workspaces, React/Vite and NestJS REST.
- PostgreSQL plus Prisma remains the data platform.
- The initial operational model is Organization to Branch with UUIDs.
- The application begins as a modular monolith.
- Fase 1 uses email and password authentication with Argon2id hashes, a 15-minute access JWT and a revocable seven-day refresh session in an HttpOnly cookie.
- Users are global identities. Membership, roles and branch assignments are organization-scoped through `UserOrganization`, `UserOrganizationRole` and `UserBranch`.
- The initial roles are `OWNER`, `ADMIN` and `USER`. Only the first two receive the initial user and role administration permissions.
- Products do not require an internal code initially; barcodes remain an independent, multi-value relation.
- Catalog prices use Argentine pesos stored as integer minor units. The first release keeps a current price per product and price list; dated price validity is deferred.
- `Sistema_Gestion_Farmacia_Especificacion_Funcional_v1.pdf` is the functional reference for the MVP. Its priorities are operational integrity, traceability by lot and branch, and auditable commercial documents; fiscal, prescription and external integrations remain post-MVP.
- La V2 funcional/visual y su especificación técnica externa (`Sistema_Gestion_Farmacia_Diseno_Funcional_Visual_V2.pdf` y `Sistema_Gestion_Farmacia_Implementacion_Tecnica_V2.md`) guían la evolución incremental. Cuando entren en conflicto con `BUSINESS_RULES.md`, se registra la discrepancia antes de alterar una regla comercial.
- La API expone OpenAPI en `/api/docs`; cada respuesta de error tiene un formato consistente y un `requestId` para trazabilidad. Las rutas operativas por sucursal requieren asignación explícita del usuario a esa sucursal.

- Las referencias externas de medicamentos y precios se integrarán mediante adaptadores autorizados (API o archivo con licencia). Sus datos son sugerencias editables: nunca modifican por sí solos el catálogo ni los precios comerciales históricos.

- Al confirmar un producto creado desde una referencia externa, el laboratorio sugerido se vincula si ya existe o se crea dentro de la misma transacción. Seleccionar una referencia por sí solo no crea registros internos.

- Al abrir Productos se preparan de forma idempotente las categorías iniciales (Medicamentos, Dermocosmética, Perfumería, Accesorios, Suplementos e Higiene). Elegir una referencia externa asigna Medicamentos; el operador puede cambiarla antes de guardar.
- La unidad de venta se guarda por producto como caja, blíster o unidad. No se convierten cantidades entre presentaciones hasta definir una equivalencia comercial por producto.
- 11/11/2026 (SISTEMA-103): la equivalencia comercial entre presentaciones se modela como **dos productos vinculados**: la caja (ej. x100) se abre en N unidades de otro producto del catálogo (blíster x10), con `Product.splitTargetProductId` y `splitFactor`. Se descartó contar el stock de un mismo producto en fracciones: cada presentación conserva su código, su precio del padrón y su stock. Abrir es una operación explícita (Inventario, Productos o al recibir la compra), nunca automática en la venta, y conserva lote y vencimiento. Ver [BOX_SPLIT.md](BOX_SPLIT.md).

- Los cierres de caja conservan efectivo esperado, contado y diferencia calculados desde el fondo inicial, los cobros en efectivo y los movimientos manuales. El motivo de una diferencia permanece opcional por ahora; el historial y los reportes se consultan por rango, día y mes en horario de Argentina.
- Los productos vinculados explícitamente a una referencia externa se revisan automáticamente a las 09:00 y 17:00 de Argentina (UTC-3). El proceso actualiza únicamente el precio de referencia sugerido y su fecha de comprobación; el precio comercial de venta sigue siendo una decisión manual.

- Cuenta corriente: saldo por cliente y organización, con sucursal de origen en cada movimiento. Crédito deshabilitado por defecto; límite cero no permite nuevas compras. Las ventas financiadas validan el límite dentro de una transacción serializable y no generan vuelto.
- Los cobros admiten efectivo, tarjeta o transferencia; no pueden superar la deuda. Cada recibo tiene una clave idempotente. Efectivo exige caja abierta de la sucursal y registra el ingreso en la misma transacción. Deshabilitar el crédito no impide cobrar saldos anteriores.
- Anular una venta compensa su deuda mediante un crédito, sin borrar movimientos; si ya hubo cobros puede quedar saldo a favor. Las devoluciones físicas conservan su circuito previo de recepción sin reintegro financiero automático.

- En Ventas, seleccionar Cuenta corriente prepara automáticamente el saldo restante como financiación, conserva otros pagos y no duplica el importe al repetir la selección. La venta se registra únicamente al pulsar Confirmar venta; la API mantiene la validación del crédito.

- Modo sin internet (07/11/2026, epic "Modo sin internet"): la farmacia sigue operando sin conexión y sincroniza al volver. Decisiones del usuario: las ventas hechas sin conexión que choquen al sincronizar (precio cambiado, stock que no alcanza, límite de crédito) se registran con el precio cobrado y quedan "a revisar", sin stock negativo; la factura C pedida sin conexión se emite con CAE al volver; el Ticket nunca va a ARCA; un cobro de cuenta corriente mayor a la deuda deja saldo a favor y aviso; una PC puede trabajar sin conexión hasta 24 h desde la última sincronización. Abrir/cerrar caja, compras, recepciones, transferencias y catálogo siguen necesitando conexión. Primer paso (SISTEMA-62): la app abre sin conexión en modo consulta. Ver `OFFLINE.md`.

- Cola fiscal automática (07/11/2026, SISTEMA-61): las facturas y notas de crédito que quedan en cola o por confirmar se envían y concilian solas cada minuto, dentro del proceso de la API, sin servicios ni colas externas. Reemplaza la decisión anterior de "no hay worker". Es la base para facturar ventas hechas sin internet (epic "Modo sin internet"). Las facturas de ventas ya hechas se emiten aunque la farmacia esté bloqueada por falta de pago. No activa emisión productiva: en producción sólo corre con la bandera habilitada.

- Envío de operaciones de otro usuario de la PC (11/11/2026, SISTEMA-87, prueba completa con dos PCs): "queda para su dueño" se decide por una señal explícita de la API (`code: "PARA_SU_DUENO"` en el 409 de la clave no registrada) o por un 403 de quien manda, no por el número de estado. Los 404/409 de negocio (conflictos de la operación) son rechazos definitivos: frenar la sucursal por ellos trababa todas las ventas de la PC hasta que volviera a entrar quien las hizo.

- Soporte desde el panel de plataforma (11/11/2026, SISTEMA-89, decisión del usuario): el superadmin puede entrar como cualquier usuario de una farmacia y operar igual que él, para reproducir y arreglar problemas, sin que la farmacia lo vea. Reemplaza la decisión del 06/11 de no entrar como una farmacia (`PLATFORM.md`). Límites: la sesión dura hasta volver al panel (tope de 7 días, sin renovación), sin ARCA producción, registro sólo en la auditoría de la plataforma. Conviene que los términos de servicio contemplen el acceso del soporte.

- Mensajes de error en castellano (11/11/2026, SISTEMA-91): los mensajes de la API que llegan a la pantalla (ventas, devoluciones, stock, transferencias, catálogo, usuarios, sesión) pasan del inglés al castellano rioplatense. Los internos que nunca ve el usuario (transporte con ARCA, bóveda de credenciales, configuración) quedan como estaban. La web no compara textos de error, así que no cambia nada más. Quedan como estaban, por decisión del usuario, el login sin límite de intentos y el costo del lote que vuelve a entrar por Compras (conserva el primero, `PURCHASES_V2.md`).

- Sesión de otro usuario en otra pestaña (11/11/2026, SISTEMA-92): la sesión sigue en una sola cookie httpOnly por navegador, pero una pestaña nunca cambia de usuario sola. Al renovar manda el usuario con el que empezó; si la cookie es de otro, la API responde 409 `SESION_DE_OTRO_USUARIO` (con el email del otro en `details`), sin token nuevo y sin revocar la otra sesión. Sin el campo responde como antes. La pestaña se pausa sin desmontar la pantalla, para no perder la venta a medio cargar, y deja de mandar pedidos. Desde la pausa se vuelve a entrar con la contraseña propia en el lugar, en vez de ir a la pantalla de ingreso, por el mismo motivo. Las pestañas se avisan al entrar y salir con `BroadcastChannel`. Ver `OFFLINE.md`.

- Vencimiento y control de sesiones (11/11/2026, SISTEMA-93, decisiones del usuario): la sesión vence si no se usa durante `SESSION_INACTIVITY_DAYS` (7 días por defecto, nunca menos de 72 h, para que sobre margen sobre las 24 h sin internet). La cookie dura ese plazo y se renueva con cada uso, en lugar de 400 días fijos. Cada renovación rota la clave en una transacción con bloqueo de la fila. La anterior vale 2 minutos, por varias pestañas o un reintento, y en ese margen se entrega el token sin rotar ni cambiar la cookie. Una clave vieja fuera del margen, o una de las 5 retiradas, se toma como cookie copiada: se revoca la sesión y se audita `SESSION_REUSE_DETECTED`, y el usuario vuelve a entrar con su contraseña. Desde SISTEMA-101 la clave nueva se deriva de la anterior con un secreto del servidor. Así, si la respuesta de una renovación se pierde (Wi-Fi que se corta, pestaña que se cierra) y la PC reintenta con la clave anterior dentro del margen, recibe la misma clave nueva y la sesión sigue. Antes, pasado el margen, se cortaba como si la hubieran copiado. Las pestañas que renuevan a la vez también quedan con la misma cookie. No hay cambio de contraseña periódico. "Sesiones abiertas" está en el menú de la cuenta, y el administrador ve y cierra las de su farmacia con `USER_READ`/`USER_MANAGE` y auditoría `SESSION_REVOKED_BY_ADMIN`, con las mismas reglas que restablecer la contraseña. Desactivar a un usuario sin otra farmacia activa le cierra las sesiones. Las sesiones existentes conservan el acceso: la migración les pone el último uso en el momento de publicarla.

- Panel de plataforma atado a la pestaña (11/11/2026, SISTEMA-94, riesgo de seguridad alto): el código del panel ya no queda en la sesión del navegador, que comparten todas las pestañas. Al ingresarlo se entrega un token de plataforma que la web guarda sólo en memoria y manda en `X-Plataforma`. Vence a los 30 minutos sin uso y como máximo a las 8 horas, y la guardia lo exige del mismo usuario y sesión. La sesión del superadmin usa una cookie no persistente, con vencimiento a las 12 horas y a la hora sin uso. Ver `PLATFORM.md`. El usuario eligió la cookie separada (SISTEMA-100): el superadmin usa `gestion_plataforma`, así que entrar al panel no reemplaza la sesión de la farmacia en ese navegador. Ver `PLATFORM.md`.

- 14/11/2026 (SISTEMA-106): escalabilidad y Docker. Decisiones del usuario: dejar lista la API en contenedores con procesos separados, apuntar a más de 100 farmacias y seguir por ahora en el servidor gratuito de Oracle, sabiendo que hoy hay una farmacia real. No se construye de más: se hace ahora lo barato hoy y caro con clientes (empaquetado, separación de procesos, límite de login, tope de conexiones, documentación) y el resto queda por etapas con su disparador en `ESCALABILIDAD.md`.
  - Una sola imagen y varios roles (API x2, worker, migraciones), no microservicios. En la etapa 1 PostgreSQL y nginx quedan nativos y los contenedores usan la red del servidor: no cambian `DATABASE_URL`, el firewall ni la vuelta atrás a systemd.
  - Límite de intentos de login sin dependencia nueva (se descartó `@nestjs/throttler` para no sumar un paquete ni tocar el lockfile): 8 fallos por correo en 5 minutos, en memoria de cada copia. Se cuenta por correo y no por IP porque detrás del proxy de Netlify todas las farmacias llegan con la misma IP. Riesgo aceptado: alguien que conozca un correo puede bloquearle los inicios nuevos durante 5 minutos (se eligió un bloqueo corto porque es un punto de venta); las sesiones abiertas no se cortan.
  - La imagen incluye la CLI de Prisma (más pesada) para que la misma imagen aplique las migraciones, sin instalar nada en el servidor.
  - Netlify se mantiene para la web; lo que se va a quitar es el proxy de la API, cuando haya dominio. La mudanza de dirección se hace una sola vez porque reinicia la app instalada y la copia sin conexión.
  - Integraciones futuras con obras sociales, PAMI y recetas electrónicas: módulos del monolito con el patrón de Fiscal y reintentos en el worker; no se diseñaron todavía.
  - Nada se aplicó en el servidor. El pase a Docker se hace primero en test y requiere autorización. Ver `DOCKER.md`.

- **Vitrina del catálogo online (SISTEMA-124, 28/11/2026).** Se trae lo que se
  hizo en el sistema de droguerías (DRO-20 y los avisos y destinos de DRO-25),
  adaptado a farmacias.
  - Los banners se guardan en la base (`CatalogBanner.content`, JPEG de hasta
    300 KB y 2000 × 1200 px), como las fotos de producto y el logo: no hay
    almacenamiento de archivos aparte y la copia de la base los incluye.
  - La imagen viaja en el JSON. El límite de cuerpo de Nest (100 KB) no alcanza,
    así que sólo las rutas de alta y edición de banners aceptan 600 KB, con un
    `json({ limit: "600kb" })` de `express` que se registra antes que el de Nest.
    El resto de la API sigue con 100 KB. Por eso `express` pasa a ser
    dependencia directa de la API, con la misma versión que trae
    `@nestjs/platform-express` (5.2.1).
  - Banners y avisos los ve quien puede ver el catálogo: sin sesión cuando el
    catálogo no pide ingresar. La imagen del banner sigue la regla de acceso de
    las fotos de producto. Las ofertas (destacadas, filtro, "todas las
    ofertas") sólo con precios a la vista.
  - Un producto de venta bajo receta no puede ser destino de un banner: la regla
    de no publicarlos no cambia.
  - El filtro "Con stock" sólo aparece si la farmacia muestra también los
    productos sin stock.
  - El mismo día el usuario sumó a la tarea el resto de las ramas de la
    droguería (DRO-18 a DRO-27). Decisiones del usuario: **no** traer las
    cotizaciones (DRO-19) ni la cuenta corriente y ficha del cliente de la
    droguería (DRO-18: "no tocar Cuentas corrientes"); **sí** "Mi cuenta" para los
    clientes con cuenta corriente, el carrito lateral y el pedido mínimo. Quedan
    afuera por no existir en farmacias: remitos, hoja de preparación, entrega
    completa con remito y el rediseño del detalle del pedido de preventa (el de
    la droguería está armado sobre su circuito de remitos). Tampoco se cambia
    "Tarjeta" por "Cheque" ni "Envío a domicilio" por "Envío a la farmacia".
  - Paquetes nuevos sin lógica de negocio: `@gestion/documentos` (diseño único
    de documentos A4, `DOCUMENTOS.md`) y `@gestion/tema` (paleta de 10 colores
    por farmacia, `COLORES.md`). La letra Inter se usa sólo en los documentos
    (`@fontsource-variable/inter`, anda sin internet); la de la pantalla no cambia.
  - Errores 500 al log con ruta y `requestId`; sin bóveda, el código del
    superadmin responde 503 con un mensaje claro y `docker-local.ps1` crea la
    clave local si falta.

- **Puntos de clientes (SISTEMA-129, 30/11/2026).** Decisiones del usuario:
  - Módulo aparte que habilita el superadmin; la farmacia elige dónde vale
    (farmacia, catálogo o los dos) y puede pausarlo todo o un canal.
  - La configuración va en Organización › Datos generales y no en el catálogo
    online: también la usa el POS y una farmacia puede no tener catálogo. No hay
    módulo Nest nuevo ni ítem de menú: el libro de puntos vive en `accounts/`,
    junto a la cuenta corriente.
  - Forma de sumar a elección: porcentaje de lo cobrado o 1 punto cada $X; el
    valor del punto al canjear va aparte.
  - Sólo clientes cargados (nunca Público general), un saldo para todas las
    sucursales, la cuenta corriente suma al cobrarse.
  - Canje como descuento (no como medio de pago): la factura de ARCA sale por lo
    cobrado.
  - En el catálogo los puntos se apartan en el pedido y se aplican al venderlo en
    el POS (los pedidos no son ventas); el carrito dice cuántos va a sumar.
  - Vencimiento configurable. Preventa no suma en esta versión.
  - El pedido del catálogo lleva forma de pago elegida por el cliente (efectivo,
    transferencia o cuenta corriente) y al marcarlo Entregado se registra la venta,
    como Preventa. El cobro va a la caja abierta; sin caja, a Cobros pendientes.
    Ver `PUNTOS.md`.

## OPEN

- Credential recovery policy for production.

## DEFERRED

- Docker/WSL execution queda diferido como alternativa de entorno, porque esta computadora usa PostgreSQL nativo para evitar problemas de estabilidad.
- JSON contract for monetary BigInt values is deferred until money is needed.

# Tickets de cobro de cuenta corriente

14/09/2026 (decisión vigente): se recupera RAW V21 con envío directo en un clic, sin vista previa ni diálogo del navegador. Componente administrado por tarea por usuario y supervisor con recuperación; indicador en Gestión. No se reenvían automáticamente resultados inciertos. Esta decisión reemplaza el cambio a HTML registrado abajo; se mantienen encabezado configurable, nombre del empleado y alineaciones corregidas.

14/09/2026: por pedido del usuario se reemplaza la impresión RAW principal por plantilla HTML e impresión del navegador integrada, sin iniciar ni consultar al agente. Se conserva el código RAW como legado. Nombre de quien atiende por organización en UserOrganization.displayName; nunca se imprime el email como fallback. Se retiran los ejemplos personales de los inputs de Organización. Esta decisión reemplaza la dependencia del agente descrita abajo. Ver THERMAL_TICKETS.md.

El encabezado común de tickets se configura en Administración → Organización: nombre del comercio (independiente del nombre administrativo), dirección, ciudad, provincia, CUIT y teléfono. Se guarda en PostgreSQL por organización, con permisos y auditoría. No se rellenan campos vacíos con datos del agente. Se retiran las dos líneas finales de operación/leyenda del papel y la vista previa sin alterar la naturaleza interna ni los identificadores guardados.

La impresión de ventas y cobros se unifica en V21, con agente local Windows RAW ESC/POS en 127.0.0.1:17890 y vista previa compartida. El contrato transporta centavos y consume importes persistidos, sin recalcular precios ni modificar operaciones. Cada envío usa requestId y reserva persistente para impedir repeticiones accidentales. Ver [THERMAL_TICKETS.md](THERMAL_TICKETS.md).

Se reutiliza el formato térmico de ventas (80 mm) para imprimir luego de cobrar y desde Historial. Los nuevos recibos guardan una instantánea inmutable en la auditoría transaccional existente, sin migración; reimprimir no modifica deuda ni caja. Incluyen importes efectivamente aplicados por artículo, no el total original de la venta. Para recibos anteriores sin instantánea no se inventa saldo histórico.

# Ofertas (12/11/2026, SISTEMA-103)

- Combinación: un renglón recibe como máximo una oferta, la de mayor ahorro para el cliente; sólo se suman si todas las que lo tocan son combinables, en orden de prioridad y sobre el precio ya ofertado. Se elige de a una oferta (mayor ahorro total; a igual ahorro, mayor prioridad y después la más antigua): es determinista aunque con grupos mixtos no siempre sea el óptimo global.
- El precio especial de la cajera reemplaza la oferta (se avisa en el carrito). El descuento general va después, sobre el subtotal ya ofertado.
- Los medicamentos con receta pueden tener oferta (decisión del usuario del 11/11/2026). Una oferta sobre una categoría incluye sus subcategorías.
- El motor es un archivo puro idéntico en la API y en la web (un test lo compara), en lugar de un paquete compartido con lógica: `packages/contracts` sigue siendo sólo tipos. La API es la autoridad; la web lo usa para la vista previa y la venta sin conexión.
- `SaleItem.discountMinor` sigue siendo el descuento total y `offerDiscountMinor` la parte de ofertas: factura C, notas de crédito, cuenta corriente y tickets no cambian su lógica. El ticket suma `offers`/`savingsMinor` sin cambiar el significado de `discountMinor`, para que un agente de impresión anterior imprima cuentas correctas.
- Estados guardados mínimos (borrador, publicada, pausada, finalizada, archivada); programada, activa y vencida se calculan con la hora, sin cron.
- Permisos nuevos `OFFER_READ` y `OFFER_MANAGE` (nombre alineado con los `*_READ`/`*_MANAGE` existentes).
- Fuera de esta versión: condiciones por cliente puntual, y crear o editar ofertas sin conexión.
- Por medio de pago (12/11/2026, decisión del usuario): es un tipo de oferta (`PAYMENT_METHOD`), no una condición sobre los otros tipos. Con pago mixto el descuento es proporcional a la parte pagada con esos medios; se puede elegir cuenta corriente. Va después de las demás ofertas y respeta «combinable». Dos ofertas por medio de pago no se suman: se aplica la de mayor ahorro (lo habitual es una sola). En el carrito sólo se sugiere; se aplica en el cobro y la API recalcula con los pagos. Ver OFFERS.md.
- «Todos los productos» (12/11/2026): `Offer.allProducts` con exclusiones, para cualquier tipo salvo combos.
- No combinables (12/11/2026, decisión del usuario «según combinable, pero gana la mejor»): si una oferta de toda la venta queda bloqueada por otra no combinable, el motor compara con el cálculo sin la que la bloquea y se queda con el de mayor ahorro total.
- Por monto de compra (12/11/2026, pedido del usuario): tipo `SPEND_THRESHOLD`, mínimo medido sobre lo que entra en la oferta ya con las demás ofertas, % o pesos una vez por venta, después de las ofertas por producto y antes de las por medio de pago; va la de mayor ahorro y respeta «combinable».
- La web no ofrece «Duplicar» (12/11/2026, pedido del usuario); el endpoint sigue.

# Historial de ventas paginado en el servidor (13/11/2026, SISTEMA-104)

- Problema: `GET sales` devuelve solo las últimas 200 ventas y la web filtraba y paginaba sobre esas. En una sucursal con 366 ventas, las 166 más viejas (por ejemplo, una del 17/10 que sí figuraba en el cierre de caja) no se podían ver, reimprimir, anular ni facturar desde el historial. Los datos nunca se perdieron.
- `GET sales/history` filtra y pagina en el servidor sobre todas las ventas de la sucursal: `page`, `pageSize` (hasta 100), `from`/`to` (días civiles de Argentina, inclusive, sobre `completedAt`), `status`, `documentType`, `method` (alguno de los pagos) y `q` (comienzo del código interno, buscado como rango de uuid sobre la clave primaria). Devuelve `{ items, total, page, pageSize }` y cada venta trae sus ofertas aplicadas (`SaleOffer` con sus renglones). Orden: `completedAt` descendente (nulos al final) e id.
- `GET sales` sigue igual (últimas 200) para el inicio, los avisos de facturas en espera y la copia local. El historial pide cada página; las ventas de la PC sin enviar van arriba de la primera página y, sin conexión, se filtra la copia local en la PC con las mismas reglas (`lib/historial-local.ts`). Exportar CSV recorre todas las páginas del filtro.
- Como `GET sales`, el historial lleva `@AllowOwnerWhenBlocked`: el dueño sigue viendo sus ventas con la farmacia bloqueada.
- No se agregó índice: alcanza el de `(organizationId, branchId, createdAt)` para acotar la sucursal. Si una sucursal llega a cientos de miles de ventas, evaluar un índice sobre `completedAt`.

# Horas en formato de 24 h (13/11/2026, SISTEMA-104)

- En `es-AR`, `toLocaleString` y `toLocaleTimeString` usan reloj de 12 h sin «a. m./p. m.»: una venta de las 20:14 se veía «08:14» y un cierre de caja parecía anterior a su apertura (00:31 se veía «12:31»). Toda fecha con hora lleva `hourCycle: "h23"` (37 lugares de la web y el agente de impresión). `lib/formato-hora.test.ts` falla si vuelve a aparecer una fecha con `es-AR` sin opciones.

# Modo oscuro (13/11/2026, SISTEMA-105)

- Pedido del usuario: switch claro/oscuro en el menú de la cuenta, recordado por navegador. Se guarda en `localStorage` de la PC (no en el usuario ni en la API): rige también en la pantalla de ingreso y no necesita migración. Por defecto, claro.
- Se implementa redefiniendo las variables de color de Tailwind y las propias bajo `:root.dark`, en vez de agregar `dark:` en cada componente (más de 4.000 clases de color en ~300 archivos). La paleta oscura la genera `apps/web/scripts/generar-tema-oscuro.mjs` invirtiendo la luminosidad en OKLCH; así las pantallas nuevas quedan bien sin trabajo extra.
- Los ~110 colores hex fijos de la web pasaron a tokens con nombre (`marca`, `petroleo`, `niebla`, `ambar`, `rosa`, `violeta`, `azul`, `verde` + luminosidad) o al color de Tailwind equivalente; se unificaron sólo los casi idénticos, el modo claro se ve igual. Un test impide volver a usar hex sueltos en clases.
- Tickets, A4 y etiquetas se siguen viendo en papel blanco; la impresión no cambia (el bloque oscuro es sólo `@media screen`). Ver `MODO_OSCURO.md`.
- 17/11/2026 (SISTEMA-108): preventa como módulo por farmacia (como el catálogo), dentro
  de la web de la gestión (no un sitio aparte): misma sesión, permisos y modo sin
  internet, con una versión celular a pantalla completa para quien sólo vende o reparte.
  La entrega es configurable por la farmacia (sólo registrar, descontar stock o
  registrar la venta), pedido del usuario. La venta la registra Ventas
  (`completeFromModule`, sin pedir `SALE_MANAGE` porque la preventa verifica sus propios
  permisos) y su cobro queda siempre en Cobros pendientes: el repartidor no tiene caja.
  Tres permisos nuevos (`PREVENTA_SELL`, `PREVENTA_DELIVER`, `PREVENTA_MANAGE`) y los
  roles Preventista y Repartidor al habilitar el módulo. El preventista da de alta
  clientes básicos desde la preventa (escribe en `Customer`). Ofertas: las de mostrador,
  con el mismo motor. Mapa con Leaflet + OpenStreetMap (dependencia nueva de la web,
  carga diferida). Ver `PREVENTA.md`.

- **Ficha del medicamento con dosis orientativa generada con IA (SISTEMA-108,
  18/11/2026).** El padrón oficial trae acción terapéutica y vía, pero no posología
  ni link al prospecto. Por pedido del usuario, uso y dosis habitual de adultos se
  generan con IA por principio activo (no por presentación), se guardan en
  `MedicineActiveGuide` con `dosageSource = "ia"`. La tarjeta no muestra una
  leyenda de la fuente, por pedido del usuario. Cambia el criterio anterior del buscador
  de Inicio de no mostrar información terapéutica. Ver `PRODUCTS.md`.

- **Dosis de marcas desde AlfaBeta, acotada (SISTEMA-108, 19/11/2026).** Decisión del
  usuario: para las marcas que el padrón no escribe con dosis ("ACTRON cáps."), se
  lee la composición de la ficha pública de AlfaBeta, **solo para las marcas que
  alguna farmacia tiene cargadas como producto**, una consulta cada 2 segundos y a
  pedido (`catalogo-medicamentos dosis-marcas`), no en la corrida diaria. Se guarda
  solo el dato de la dosis (`MedicineCatalogItem.doseText`, `doseSource =
"alfabeta"`), nunca el texto. Se acepta únicamente si el nombre de la ficha es
  exactamente el de la marca y la composición describe la misma forma de la
  presentación; ante cualquier duda no se guarda nada. Es una excepción acotada a la
  regla de no descargar masivamente AlfaBeta (`DASHBOARD_MEDICINE_SEARCH.md`).
- **Verificación de las dosis orientativas contra fichas oficiales (19/11/2026).**
  Los intervalos se cruzaron con la sección 4.2 (Posología) de las fichas técnicas
  de CIMA (AEMPS), mediante su API pública; las diferencias reales se corrigieron.

- **Dosis por forma y calculadora para chicos (SISTEMA-108, 19/11/2026).** La dosis
  guardada por principio activo no se muestra en una presentación de otra forma
  (ampolla, gel, colirio con la dosis de los comprimidos): se muestra la parte de su
  forma o se remite al prospecto. Por pedido del usuario se agregó la dosis infantil
  por kilo para los jarabes, gotas y suspensiones más comunes, tomada de la ficha
  oficial pediátrica, con un cálculo de ml por peso que respeta los topes por toma y
  por día. Ver `PRODUCTS.md`.

- **Cierre de caja: el esperado se ofrece, no se precarga (SISTEMA-109, 19/11/2026).**
  Decisión del usuario: el efectivo contado sigue arrancando vacío (arqueo a ciegas,
  para que un faltante no quede oculto si se confirma sin contar), pero debajo se
  muestra el efectivo esperado con el botón "Coincide", que lo completa con un clic,
  igual que "Usar" en el fondo inicial.

- **La API local se usa siempre en Docker (SISTEMA-111, 22/11/2026).** Decisión del
  usuario: en la PC se trabaja con `Iniciar Gestion - Docker.cmd`, con la base
  propia de Docker como datos de trabajo; no se copiaron los de `gestion_dev`. La
  API nativa (`Iniciar Gestion - Pruebas.cmd`) queda sin uso diario; además Windows
  empezó a bloquear su binario nativo de argon2 con Control de aplicaciones. Tras
  cambiar la API o bajar cambios hay que reconstruir la imagen (`-Reconstruir`).
  `gestion_dev` sigue para los tests de integración. Ver `DOCKER.md`.

- **Fidelidad de clientes y pieza central por pestaña (SISTEMA-117, 22/11/2026).**
  Pedido del usuario: Clientes mide si el cliente vuelve y cada cuánto, y cada pestaña
  tiene su propia visualización principal con colores que dicen algo. La frecuencia se
  mide en días distintos con compra; los segmentos usan la frecuencia de cada cliente
  (en riesgo = 1,5 veces su ritmo, mínimo 30 días). Sólo cuentan ventas con cliente
  identificado y la pantalla lo dice. Ver `REPORTS_PLAN.md`.

- **Pestañas de Reportes completas (SISTEMA-115 y SISTEMA-116, 22/11/2026).**
  Pedido del usuario: todas con KPIs y gráficos que den valor y el estilo del Resumen.
  Definiciones elegidas: "sin stock" cuenta sólo productos vendidos en los últimos 90
  días que hoy no tienen stock (contar todo el catálogo nunca comprado sería ruido);
  la antigüedad de saldos imputa el saldo de la venta más nueva a la más vieja (FIFO);
  el margen objetivo de la alerta es 20 %; la evolución del stock se reconstruye con
  los movimientos. Ventas y Resumen comparten consultas para dar las mismas cifras.
  Ver `REPORTS_PLAN.md`.

- **Aportes de las farmacias al catálogo externo (SISTEMA-112, 22/11/2026).**
  Decisión del usuario: lo que una farmacia carga y el catálogo no tiene se ofrece a
  todas, sin revisión previa, con la etiqueta "cargado por una farmacia" y por debajo
  de las tiendas. Se guarda en `aporte_farmacia` dentro de `catalogo_juncos_external`
  y lo junta el worker cada 10 minutos (no el alta del producto: así cubre altas sin
  conexión, fotos agregadas después y ediciones, y nunca frena una venta). Rol propio
  que sólo escribe ese esquema; las fichas de las tiendas siguen de sólo lectura. Cada
  fila lleva el ambiente porque test y producción comparten la base. Ver
  `EXTERNAL_PRODUCT_CATALOG.md`.

- **Prospecto de la marca y equivalencias sólo con dosis comprobada (SISTEMA-123, 23/11/2026).**
  La revisión de los 600 medicamentos de la demo encontró prospectos que no
  correspondían al producto (una guía por droga para todas sus formas) y 788
  equivalencias "confirmadas" sin dosis en ninguno de los dos productos. Pedido del
  usuario: que sea preciso y que no tenga que marcar nada a mano. Se toma la ficha
  publicada de cada marca en PR Vademécum Argentina (prospecto y composición), leída
  de páginas públicas que `robots.txt` permite, de a una por segundo; no se usa su
  buscador interno. Equivalente sólo con la misma dosis conocida en los dos, misma
  forma (y tipo en uso externo) y misma liberación; lo demás va a "Otros con la
  droga". Ver `MEDICINE_CATALOG.md` y `PRODUCTS.md`.

- **Fotos de las tiendas en medicamentos (SISTEMA-122, 23/11/2026).** Pedido del
  usuario: poner la foto de los medicamentos que coinciden con la base, para todas
  las farmacias y también en los productos ya cargados sin foto. Se usan todos los
  medicamentos de la base (no sólo venta libre) y sólo tiendas argentinas (sin
  Farmacorp). Las fotos viven en el catálogo externo, como las demás; el worker las
  copia a `ProductImage` por código exacto y una sola vez por producto
  (`Product.fotoTiendaEn`), así nunca pisa ni repone una foto que alguien quitó.
  Ver `EXTERNAL_PRODUCT_CATALOG.md`.

- **Pedidos del catálogo y de preventa en una sola pantalla, opcional (SISTEMA-119, 22/11/2026).**
  Pedido del usuario: quien tiene los dos módulos no debería mirar en dos lugares,
  pero tiene que poder elegirlo. Lo elige la farmacia (Organización → Datos
  generales), no la plataforma: es cómo trabaja, no algo que se contrata. La
  pantalla Pedidos sólo lee con los servicios de cada módulo y cada pedido se
  resuelve con las acciones de su módulo; no hay un pedido "nuevo" ni estados
  nuevos, sólo grupos para leerlos igual. La versión celular de preventa no cambia.
  Ver `PEDIDOS.md`.

- **Finales de línea de las migraciones fijados en `.gitattributes` (SISTEMA-114, 22/11/2026).**
  Prisma guarda la huella de cada migración con sus finales de línea, y el publicador
  empaqueta la carpeta de la PC. Con `core.autocrlf` de Windows, una migración que se
  aplicó en LF pasaba a CRLF y el publicador de test frenaba con "Migracion aplicada
  modificada". Todas van en LF salvo las 18 que test aplicó con CRLF (comprobado contra
  las bases de test y producción). Una migración nueva sale en LF.

- **Actualización mensual del catálogo externo en el servidor (SISTEMA-113, 22/11/2026).**
  Decisión del usuario: las 5 tiendas se vuelven a descargar solas una vez por mes en
  el servidor y se suman los productos nuevos. Como el servidor todavía no usa Docker
  y los descargadores son Python con navegador (Playwright), corre con un temporizador
  de systemd y `uv`, no en la imagen de la API (la agrandaría ~500 MB) ni como
  servicio. Instala sólo si los controles de cobertura y de "sólo sumar" dan bien.
  Las publicaciones de capturas se hacen sobre la base existente para no perder los
  aportes. Ver `EXTERNAL_PRODUCT_CATALOG.md` y `deploy/oracle/catalogo-mensual/`.

- **Íconos propios del menú lateral en 25 px (SISTEMA-111, 22/11/2026).** A 28 px
  se veían grandes; se achicaron a 25 px, con los de Administración también.

## Pantallas sin titileos (30/11/2026, SISTEMA-127)

- Al volver a la ventana (Alt+Tab, otra pestaña) la sesión se renueva sólo si el token tiene 10 minutos o más (`renovarAlVolver` en `lib/sesion-entre-pestanas.ts`). Un token nuevo hace que las pantallas vuelvan a pedir sus datos.
- Al recargar con datos en pantalla no se muestra "Cargando…" ni se vacía la lista: se actualiza en silencio. "Cargando" sólo cuando todavía no hay nada que mostrar.
- Una pantalla que se desmonta al salir recuerda lo último visto en memoria (por organización/sucursal) y lo muestra al volver mientras actualiza (Cuentas por pagar, Datos generales de Organización).
- Lo que llega tarde reserva su lugar (franjas, botones que dependen de permisos): nada empuja la tabla.
- Las animaciones de entrada de pantallas que quedan montadas y ocultas corren sólo la primera vez: el navegador las repite al volver a mostrarlas (Inicio).
- Los diálogos que se abren desde un botón propio escuchan `onClose` y se vuelven a abrir si se recrean estando abiertos.

## Sin titileos al renovar el token ni al volver a una pantalla (05/12/2026, SISTEMA-133)

Traído de la droguería (DRO-36) y adaptado. Se midió antes y después en Edge sin ventana (cambios del DOM, textos "Cargando", esqueletos y pedidos a la API).

- **Causa:** el token se renueva cada 12 minutos, al volver a la pestaña si está por vencer y cuando otra pestaña entra. Cada renovación llegaba a todas las pantallas como un token nuevo y volvían a pedir sus datos (unos 37 pedidos por renovación, 44 con un popup abierto en Clientes).
- **Decisión:** las pantallas reciben el token con el que empezó la sesión (`tokenDePantallas` en `app.tsx`), que sólo cambia con una sesión nueva. `apiFetch`, la base de medicamentos y el panel de plataforma mandan siempre el último token renovado de esa sesión (`apps/web/src/lib/token-vigente.ts`). Un token de otra sesión no se toca.
- Al volver a una pantalla se ve enseguida lo de la última vez y se actualiza por detrás: Inicio (último resumen de la sucursal), Clientes, Ofertas (listado sin filtros), Pedidos y Preventa, por sesión y organización. Inicio anima la entrada una sola vez por sesión de la página.
- **Avisos flotantes que quedaban abiertos:** un aviso que se abre al enfocar sólo se muestra si el foco es de teclado (`:focus-visible`, `lib/foco-visible.ts`); al cerrar un popup el navegador devuelve el foco al botón y el aviso quedaba pegado. También se cierran cuando la ventana pierde el foco.
- En el catálogo online, lo mismo por página (`apps/catalogo/src/lib/recuerdo.ts`): Catálogo, Ofertas, Productos, Mis pedidos, Mi cuenta, Puntos y Juegos no vuelven a los esqueletos de carga. La clave lleva la farmacia y el usuario.
- Reportes no se tocó: cambia al volver porque recalcula con el rango elegido.
- **La sesión se cortaba a los 15 minutos después de pasar por Inventario (23/12/2026, SISTEMA-194; estaba desde la v2.0.0).** Inventario prepara textos en los ratos libres del navegador y al salir cancelaba su tarea también con `clearTimeout`. Son numeraciones distintas: mataba el reloj con el mismo número, que era el de la renovación, y a los 15 minutos todas las pantallas decían «Tu sesión venció». Ahora el trabajo de fondo se pide y se cancela sólo con `enRatosLibres` (`lib/ratos-libres.ts`; una prueba impide usar las funciones del navegador a mano).
- **Segunda defensa:** si la API contesta 401 con la sesión abierta (PC suspendida, renovación que no llegó), `apiFetch` y el panel de plataforma renuevan y repiten el pedido una sola vez (`renovarTrasRechazo`). El 401 lo da la entrada de la API antes de hacer nada: repetir una venta no la duplica. Si la sesión se cerró de verdad, va al ingreso en el momento en vez de mostrar errores hasta la próxima renovación.

## IA del chat del catálogo y de la gestión (SISTEMA-135, 09/12/2026)

- Se trae de la droguería sin inventar: cada respuesta sale de un servicio que ya
  existe en farmacia; lo que farmacia no tiene (cotizaciones, remitos, reparto de la
  droguería) no se trae.
- La IA no registra nada: entiende y redacta; las operaciones son borradores que se
  confirman con los endpoints de siempre.
- Asistente de la gestión «tipo MCP»: herramientas según módulos de la farmacia y
  permisos del usuario. Venta (abre Ventas) y pedido de preventa (sólo con el módulo)
  son herramientas distintas.
- Precios: con PVP del padrón no se cambian desde el chat (el PVP es el precio de
  venta y lo actualiza el padrón); los de precio manual sí.
- El chat del catálogo es sólo para clientes con sesión iniciada.
- Servicios de IA gratuitos en cadena, sin SDK (`ia/ia-cadena.ts`); claves fuera de
  git.

## Mercado Pago en Ventas (SISTEMA-136, 10/12/2026)

- QR en pantalla primero; Point y catálogo online después, sobre la misma base (usuario).
- Cada farmacia cobra en su cuenta y la vincula con su permiso (OAuth), no pegando una
  clave (usuario). Una aplicación de Farmatec por ambiente.
- Mercado Pago es un medio de pago propio (`MERCADO_PAGO`) en caja, reportes y ofertas
  (usuario). Sólo existe respaldado por un cobro acreditado.
- Al anular se pregunta, con la devolución por Mercado Pago marcada (usuario).
- Con Mercado Pago el comprobante va solo a Factura y quien cobra puede cambiarlo
  (usuario): es plata que queda registrada fuera del sistema.
- Orders API con `fetch`, sin SDK; QR dinámico, una caja de Mercado Pago por sucursal.
- La venta se ensaya antes de mostrar el QR y el cobro guarda la venta completa: un pago
  nunca queda sin poder resolverse.
- La pantalla y el worker consultan el estado; los avisos firmados sólo lo adelantan.
- Los tokens usan la bóveda de las credenciales fiscales. Ver `MERCADO_PAGO.md`.

## Mejoras de la droguería DRO-48 y DRO-50 en farmacia (11/12/2026, SISTEMA-137)

- Pedido del usuario: llevar a farmacia las mejoras de DRO-48 a DRO-50 de la
  droguería (Compras, IA de la gestión, cadena de IA con Z.ai primero), adaptadas.
  DRO-49 era sólo de la demo de la droguería: no aplica.
- **Cadena de IA:** Z.ai (`glm-4.6v-flash`) primero y carrera con el respaldo a
  los 2,5 s; las claves de la PC son las mismas de la droguería, fuera de git.
- **Compras:** borradores en el servidor (`PurchaseDraft`, 7 días, del usuario y
  la sucursal), reconocimiento de productos de la factura por lo aprendido
  (`PurchaseProductAlias`), código, padrón y nombre, con IA como segundo paso
  (doble control, nunca vincula sola) y fotos de facturas con un modelo de visión
  (`VISION_IA_*`). Ver `PURCHASES_V2.md`.
- **Reportes:** el detalle de cada pestaña se adaptó a farmacia (decisión del
  usuario: «más detalles pero con datos importantes de la farmacia»): con factura
  o comprobante interno en lugar de remito, ganancia y compras por cliente, y los
  pedidos de preventa por preventista y estado sólo con el módulo Preventa
  (decisión del usuario). Los datos de la droguería que la farmacia no tiene
  (origen del pedido, modo de factura del pedido, fecha pactada, restos) no se
  portaron.
- **Asistente:** preguntas del negocio desde Reportes, compra y stock escritos en
  el chat, pedidos por estado, seguimiento de la charla y lo vencido en el saldo.
  La cotización escrita no se portó: la farmacia no tiene cotizaciones.
- **Cuenta corriente (decisión del usuario):** interruptor «Permitir seguir
  comprando con deuda vencida» por cliente. En farmacia el crédito se usa al
  vender (no al tomar un pedido, como en la droguería), así que lo que se frena es
  la venta a cuenta corriente y el pedido del catálogo a cuenta. Los clientes que
  ya existían quedaron permitidos; los nuevos empiezan sin permitir. Ver
  `BUSINESS_RULES.md`.
- **Chat del catálogo:** borrar los mensajes viejos (7, 15, 30 o 90 días, o
  nunca), sin tarea programada. Ver `CATALOGO_ONLINE.md`.
- **Reportes propios de farmacia (pedido del usuario: en todos los apartados, no
  sólo en Ventas):** canales de venta, bajo receta y venta libre, ofertas y
  puntos, margen perdido en descuentos, productos que se llevan juntos, pérdida
  por vencimientos y mermas, riesgo de vencimiento, aumento de costos por
  laboratorio, programa de puntos y uso del crédito.
  - Como los lotes vencidos no se registran con un movimiento propio, la pérdida
    se calcula con las unidades que tenía el lote el día que venció.
  - Ver `REPORTS_PLAN.md`.

## Finanzas: Tesorería y Contabilidad (14/12/2026, SISTEMA-151)

Pedido del usuario: Tesorería (cuentas, movimientos, cierres de caja) y Contabilidad (libro diario, sumas y saldos, plan de cuentas) que sirvan «como un contador de verdad». Decisiones del usuario:

- Cobros con tarjeta a una cuenta «Tarjetas a acreditar» y paso de liquidación con comisión y retenciones.
- Asientos generados por período (aviso de documentos sin asiento y botón Generar), no al vender: no se toca la escritura crítica de Ventas y Caja.
- La venta incluye el costo de mercadería vendida con el costo del lote; lo que falta se informa, no se inventa.
- Todo en un solo PR.

Decisiones técnicas:

- Tesorería copia a su libro lo que registran otros módulos (sincronización idempotente) en vez de escribir desde cada módulo, así un error de Finanzas nunca frena una venta.
- Contabilidad con criterio contable: partida doble con CHECK en base, plan con cuentas imputables y agrupadoras, numeración correlativa, meses cerrados, ejercicio con refundición a Resultado del ejercicio, sumas y saldos con saldo anterior, estado de resultados y situación patrimonial.
- La factura de proveedor va entera a Mercaderías: la farmacia emite factura C (monotributo) y el IVA de compras es costo. Para un responsable inscripto, el libro IVA compras separa después el crédito fiscal con un asiento propio (IVA_COMPRA), sin tocar Cuentas por pagar.
- Impuestos (pedido del usuario: «que vaya llevando el monotributo o responsable inscripto, que no se exceda con la facturación y muestre un aviso»): el control del monotributo usa lo facturado y lo vendido en 12 meses y avisa con lo mayor de los dos. La escala de ARCA se guarda por organización, sembrada con la vigente desde el 01/08/2026 y editable, porque cambia cada seis meses y no hay servicio oficial para consultarla. Cuota, IVA e ingresos brutos se registran como asientos al generar un mes terminado, con id determinístico por mes.
- Acceso del contador (pedido del usuario: «un link para pasar al contador, que vea sólo ese módulo y que nosotros decidamos si puede modificar o sólo ver»): link de invitación de un solo uso en vez de crear el usuario a mano, para que el contador elija su contraseña. Se guarda sólo la huella SHA-256 del código. Dos roles fijos (`CONTADOR_LECTURA` y `CONTADOR`) que se crean solos y se resincronizan con su definición, y que Roles no deja ampliar: así «sólo Finanzas» se cumple en el backend, no sólo en el menú. Un contador que ya tiene usuario en otra farmacia usa el mismo.
- Saldos: Tesorería no deja cuentas en negativo salvo los bancos (descubierto), porque un saldo negativo en caja, billetera o tarjetas a acreditar es siempre un error de carga.
- Recursos (pedido del usuario: la PC se trababa con Docker y «eso también se tiene que pensar para el VPS»): en el servidor, prioridades por servicio con drop-ins de systemd que instala cada publicación (producción con peso 1000, test 50 y tope de memoria, respaldo 20) y compilación con `nice`; producción sin tope de memoria, porque cortarla es peor que la lentitud. En la PC, `.wslconfig` con topes creado por el lanzador y contenedores locales que no arrancan solos con WSL. Va en SISTEMA-151 por pedido del usuario.
- Plan de cuentas: se agregan las cuentas que un contador usa en asientos manuales (amortizaciones con su regularizadora, préstamos, retiros del titular, intereses). Los planes ya creados las reciben solas, porque los códigos no se editan y las cuentas no se borran.

## BigInt en las respuestas de la API (SISTEMA-155, 14/12/2026)

El historial de inventario daba error 500 en preprod («Do not know how to serialize a BigInt»): devolvía el movimiento completo, con el costo `unitCostMinor` en `BigInt`. Pedido del usuario: «preprod no tiene que fallar».

- La API registra un `json replacer` en Express (`common/http/json-bigint.ts`): todo `BigInt` que llegue a una respuesta sale como texto, el mismo formato que ya usan los endpoints con `.toString()`. Un olvido en un endpoint deja de tirar la pantalla.
- Cada endpoint sigue eligiendo qué devuelve: la red no decide permisos. El historial de inventario ya no trae el costo (`omit`), porque sólo pide `INVENTORY_READ`.

## Precios para revisar cuando sube el costo (16/12/2026, SISTEMA-161)

- Se trae de la droguería (DRO-8/DRO-17) la tabla `PrecioParaRevisar` y su pestaña, sólo con el motivo `COSTO`: en farmacia el PVP ya se aplica solo y no hay Precio general editable sin conexión.
- Compras e Inventario escriben en una tabla del catálogo (`anotarCosto`, en la misma transacción de la recepción, antes de crear el lote), como en la droguería: el aviso tiene que quedar junto con el costo o no quedar.
- Se compara con el último costo **de la sucursal** (el que muestra el editor) aunque el precio sea de la organización.
- Sólo avisan los aumentos, por pedido del usuario. En vez del diálogo para elegir listas de la droguería, una sola casilla «Mover también las otras listas» (tildada).

## La IA responde siempre rápido: Groq primero (18/12/2026, SISTEMA-164)

- Pedido del usuario: la IA de la gestión y la del catálogo tienen que responder
  bien y **siempre rápido**, aunque un servicio gratis esté caído.
- Medición del 18/12/2026 con el mismo pedido: Z.ai gratis devolvía 429
  «sobrecargado» en todos los pedidos (`glm-4.6v-flash` y `glm-4.7-flash`;
  `glm-4.5-flash` tardaba 3 a 9 s). Groq contestó en 0,3 a 1 s, Gemini en 0,8 a
  2,7 s y Nemotron de NVIDIA (OpenRouter) en 5 a 10 s.
- **Orden de la cadena:** Groq (dos cuentas) primero, después Gemini, Z.ai y
  Nemotron al final. Reemplaza «Z.ai primero» de SISTEMA-137. El principal se
  elige midiendo, no por costumbre.
- **Tiempos:** relevo de 2,5 s a 1,5 s (`RELEVO_MS`); un mensaje del chat del
  catálogo o del asistente tiene un plazo de 10 s (`PLAZO_DEL_CHAT_MS`) en lugar de
  25 s. Compras y los documentos adjuntos siguen con 25 s (`PLAZO_DE_LA_IA_MS`):
  son tareas más largas.
- **Topes:** si todos los servicios están en su tope, el chat del catálogo contesta
  enseguida sin IA (antes el mensaje esperaba hasta 30 s a que se liberaran).
- **Nemotron sin razonar:** gastaba 360 a 480 tokens pensando y tardaba 7 s. Con
  `RAZONAMIENTO=no` y la URL de OpenRouter se manda `reasoning: { enabled: false }`
  (el `thinking` de Z.ai OpenRouter lo ignora): contesta en 1 a 3 s. Sólo en el
  chat; la lectura de fotos sigue razonando, para no perder calidad.
- **Que no falle (pedido del usuario: "tiene que poder responder todo... no pueden
  fallar"):** antes de dar por bueno el cambio se corrió la prueba con frases
  reales contra la IA de verdad (`prueba-ia-real.spec.ts`): entendió 117 de 117
  con Groq primero. Al probar contra la API aparecieron dos fallas, arregladas:
  - «precio del ibuprofeno 600» encontraba los ACTRON cargados aflojando la
    búsqueda a «ibuprofeno» y no miraba el padrón. Ahora, si sólo encontró con
    una palabra de la búsqueda (`busquedaAflojada`), muestra también el PVP del
    padrón de lo pedido y, aparte, lo cargado; ese texto va sin redactar porque
    la IA mezclaba los dos.
  - La redacción de la gestión borraba los precios («no hay precio disponible»)
    aunque los datos los tenían. Ahora, si los datos traen importes y la
    respuesta ninguno (`perdioLosImportes`), se le pide una vez que los ponga y,
    si no, va el texto del sistema. En el catálogo no se aplica: sus datos traen
    a veces importes que no hacen a la pregunta (la deuda en un saludo) y ya
    tiene `faltaLaLista`.

## Catálogo externo por novedades y puesta a punto del servidor (SISTEMA-164, 18/12/2026)

- **Sólo lo que no tenemos (idea del usuario).** La actualización mensual bajaba las 5
  tiendas enteras y exigía que respondieran todas: con Farmar (403) y Farmacorp (429)
  no se instaló nada. Ahora se lee a diario la lista de cada tienda, se piden sólo las
  fichas nuevas y se instala una vez por semana. Ver `EXTERNAL_PRODUCT_CATALOG.md`.
- **Farmar y Farmacorp por sus páginas públicas**, permitidas en su `robots.txt`, con
  nuestro nombre y despacio. Si una tienda también las cierra, se respeta: no se
  esquivan bloqueos y sus fichas instaladas se conservan.
- **Puesta a punto del servidor** en un script que se puede repetir
  (`deploy/oracle/servidor/afinar.sh`) y que sin opciones sólo revisa: swap, SSH, TLS,
  logs y PostgreSQL. Las consultas lentas se registran sin sus datos. Las API suman
  permisos mínimos de systemd (`deploy/oracle/recursos/`), primero en test.

## Dejar de leer Precios de Remedios (18/12/2026, SISTEMA-165)

El sitio detectó la lectura automática: responde 403 o filas inventadas. Se dejó de consultar en vez de disfrazar los pedidos: es la voluntad del dueño y, si volviera a detectarlos, podría entregar precios falsos verosímiles. La base de medicamentos se conserva. Lo reemplaza AlfaBeta (decisión siguiente). Ver MEDICINE_CATALOG.md.

## IOMA, SIAFAR y FEB antes que AlfaBeta (19/12/2026, SISTEMA-166)

El límite diario de AlfaBeta no alcanzaba para enlazar rápido lo que no está en el padrón. La
Confederación Farmacéutica Argentina publica cada día su lista completa en un PDF: un pedido,
sin captcha ni registro. El vademécum de IOMA también se baja entero y trae el precio al
público. El buscador de la Federación de Educadores Bonaerenses (FEB) cubrió casi todo el
resto: AlfaBeta pasó de 1.483 medicamentos a 16. Ninguna es una farmacia online, como pidió el usuario. Se usan sólo para subir o confirmar, porque algunos precios están atrasados. Los
sitios no publican condiciones de uso; si lo hicieran o pidieran no leerlas, se dejan de usar.

## AlfaBeta para lo que no está en el padrón (18/12/2026, SISTEMA-165)

El usuario necesita que todos los medicamentos se actualicen solos, dos veces por día, y
desde una guía de precios, no desde una farmacia online (se probó y descartó Farmaplus).
AlfaBeta permite en su `robots.txt` leer las fichas `/precio/` y publica un mapa con la
fecha del último precio de cada una: con un pedido se sabe cuáles cambiaron y se leen
sólo ésas, dentro de su límite diario. No se esquiva ningún límite ni bloqueo. El pie del
sitio prohíbe reproducir su contenido: se toma el precio para actualizar el propio y no
se republican sus fichas. Como la actualización es parte del servicio que se cobra, la
opción sin ese riesgo es su suscripción (Manual Farmacéutico Digital). Detalle en
`MEDICINE_CATALOG.md`.

## Catálogo online con varias sucursales (19/12/2026, SISTEMA-173)

Pedido del usuario: farmacias con varias sucursales (por ahora en Posadas) donde cada una tiene su
stock. Decidió: sin elegir, el cliente ve la mercadería de todas (stock sumado); el navegador pide
la ubicación al entrar y queda la sucursal más cercana; con una dirección escrita, la más cercana a
esa dirección; retiro en la sucursal que elija o envío desde la más cercana que llega, con **radio
en km por sucursal**; botón en el encabezado como el de las cadenas grandes ("Retiro en …", idea de
una captura que mandó, con diseño propio); y **una conversación por sucursal**, con avisos sólo para
quien trabaja en ella (`UserBranch`). Para las direcciones eligió Georef con un punto en el mapa;
al probar, Georef no tiene alturas para Posadas, así que se busca primero en OpenStreetMap
(Nominatim) y Georef queda de respaldo (las dos gratis y sin clave). Leaflet pasa a ser también
dependencia del sitio del catálogo (ya lo usaba la web en Preventa), con carga diferida. La sucursal
viaja en un encabezado de cada pedido del sitio y la API decide si vale. Detalle en
`CATALOGO_ONLINE.md`.

## Registro de clientes en el catálogo con correo y Google (19/12/2026, SISTEMA-172)

El usuario pidió que cualquier persona pueda crearse un usuario en el catálogo de una farmacia, sin
esperar a que la farmacia se lo dé. Decidió: **un solo SMTP de la plataforma** (variables `SMTP_*` del
servidor, el nombre del remitente es el de la farmacia), en lugar de que cada farmacia cargue el suyo;
**al confirmar el correo se crea solo un Cliente** de la farmacia (sin lista propia ni cuenta corriente)
y puede pedir enseguida, sin aprobación; y **Google en la misma tarea**, con Google Identity Services
(token firmado que la API verifica contra `GOOGLE_CLIENT_ID`, sin secreto). Cada farmacia prende el
registro en Configuración: viene prendido, también en los catálogos que ya existían (pedido del usuario), y se puede apagar. El correo no se dice en pantalla si ya tiene usuario (llega
un aviso por correo), y un ingreso con Google vincula al usuario que ya tenía ese correo porque Google
ya probó que es suyo. Detalle en `CATALOGO_ONLINE.md`.

## Empresas de cualquier rubro y varias por persona (20/12/2026, SISTEMA-178)

El usuario pidió poder crear desde el superadmin otros negocios además de farmacias (el caso: alguien con
una farmacia y una pañalera), con módulos predeterminados por rubro y la posibilidad de agregar más, pasar
de una empresa a otra desde el menú (arriba de Sucursal) y ver los reportes de todas juntas, por separado
o por sucursal. Aprobó que cada empresa quede **separada** (productos, stock, clientes, caja, CUIT y abono
propios) y que se comparta sólo el usuario. Se descartó meter la pañalera como una sucursal de la
farmacia: mezclaría catálogos, CUIT y cuentas. En la base se guardan los módulos **apagados** y no los
prendidos, para que las empresas existentes no cambien y lo nuevo del sistema les llegue solo. Con
Medicamentos apagado, Laboratorio se muestra como **Marca** en lugar de ocultarlo: el dato sirve igual. Los
reportes conjuntos suman sólo lo comparable (ventas, ganancia, cobros y caja). Detalle en `EMPRESAS.md`.

## Mínimo para volver a pedir por sucursal (20/12/2026, SISTEMA-178)

El usuario pidió definir cuánto stock es "poco" y distinguirlo por rubro: los medicamentos rotan rápido y
se compran de a mucho; la perfumería rota lento y se compra de a 2 o 3. Eligió configurarlo por producto,
categoría o laboratorio, **cada sucursal el suyo**, en Configuración y desde Imprimir productos. Orden
decidido: producto → laboratorio → categoría (la más cercana hacia arriba) → general de la sucursal → 5.
El laboratorio va antes que la categoría porque es la regla más específica de compra (se le pide a una
droguería por laboratorio). El servidor resuelve el mínimo en SQL (`stock-minimo.ts`) para búsquedas,
indicadores y avisos de 500.000 productos; la web recibe las categorías ya resueltas y aplica la misma
regla para los colores y sin conexión. Se quitó el mínimo "para la sesión" de la campanita: había dos
números distintos para lo mismo. Reportes conserva su umbral propio, editable en cada consulta.

## Fluidez igual con 10 que con 80.000 productos (20/12/2026, SISTEMA-180)

Con 60.000 productos la gestión respondía cada 10 segundos. El usuario pidió que todo funcione igual de
fluido con 10 productos que con 80.000, con y sin internet, sin perder funciones, y que "no pueda pasar
otra vez". Se decidió una prueba obligatoria en navegador real (`scripts/probar-fluidez.mjs`) que recorre
cada pantalla con 60.000 productos y 3.000 clientes, con y sin internet, con topes fijos: ningún
congelamiento de más de 200 ms y ninguna respuesta a un clic o una letra de más de 300 ms. Sin internet
se vende con la ficha y una copia liviana de lotes y vencimientos, bajada por partes (decisión del
usuario). Las pantallas piden sólo lo que muestran: los nombres de las listas sin sus precios, la caja sin
el catálogo. Detalle en `RENDIMIENTO.md`.

Con conexión (21/12/2026) la gestión ya no baja ni arma el catálogo y el stock enteros al entrar: cada
pantalla pide al servidor lo que muestra, y las copias de la PC (catálogo, stock y listas completas) se
ponen al día en segundo plano, unos segundos después de entrar, bajando sólo las partes que cambiaron y
sin armarlas en memoria. Al cortarse internet se arman una vez con lo guardado y todo sigue como antes.

## Ingreso y regreso a las pantallas (21/12/2026, SISTEMA-181)

La gestión puede mostrar la última página confirmada del contexto activo mientras vuelve a consultarla.
El cambio de sesión, usuario, empresa, sucursal o permisos descarta esa memoria. Inicio puede reutilizar
el resumen guardado del mismo día en Argentina durante cinco minutos, con permiso de reportes y una
indicación de que se está actualizando. En Ventas se exige la validación de precios y stock para operar.

Las consultas visibles tienen prioridad sobre la precarga. El avance de la copia local sólo representa
stock, catálogo y fichas de venta según permisos. Cada índice de stock o catálogo se publica después
de guardar sus partes. Una ficha a medio actualizar no sirve para calcular precios. Las demás copias,
como Caja y listas completas, se comprueban aparte.

Las nuevas copias de fichas de venta agrupan hasta 128 productos por registro de IndexedDB para
reducir la repetición de índices. Cada bloque pertenece a una sola parte y se verifica la coincidencia
individual al buscar. Las copias anteriores conservan su formato. Para operar sin red se arma el
catálogo por partes y se limita la retención en memoria entre sucursales. Ver [Rendimiento](RENDIMIENTO.md),
[Modo sin conexión](OFFLINE.md) y [pruebas de SISTEMA-181](SISTEMA-181.md).

## Producción sale de un tag probado en test, con catálogo e IA (22/12/2026, SISTEMA-186)

`Publicar Produccion` sólo publica desde un tag `vX.Y.Z`, con el árbol limpio y si ese commit
es el que está activo en test; deja `SOURCE_REVISION` y `VERSION` en la release del VPS. Antes
se podía publicar cualquier carpeta, incluso con cambios sin commit, y no quedaba registro de qué
commit había en producción. El mismo publicador compila y prueba el catálogo online en su copia
aislada (`SUBIR-A-NETLIFY-CATALOGO`, sitio de `e-commerce.cosmostec.com.ar`) y test reutiliza ese
compilado. El entorno de cada servidor (IA y después correo, Google y Mercado Pago) se copia
desde la PC con `scripts/sincronizar-entorno.ps1`, que compara por huella sin mostrar valores:
la IA tiene que ser igual en todos los ambientes. Ver [Publicar producción](PUBLICAR_PRODUCCION.md).

## Pase a Docker del servidor: listo para hacerse, con vuelta atrás sola (23/12/2026, SISTEMA-188)

Test y producción siguen en systemd. Lo preparado en SISTEMA-106 no funcionaba en el servidor
(faltaban archivos en el paquete, usuario equivocado para la clave fiscal, test sin su clave) y
cortaba la API mientras compilaba. Ahora un archivo, `/etc/<ambiente>/modo-docker`, dice si el
ambiente está en Docker y con qué versión; publicadores y herramientas lo miran, así cada ambiente
se pasa por separado. El pase usa la versión ya activa, sin migraciones, y vuelve solo a systemd si
falla. Las prioridades de SISTEMA-151 pasan a slices de systemd. Ver [Docker](DOCKER.md).

## Catálogo: imágenes guardadas en el navegador y logo con transparencia (23/12/2026, SISTEMA-189)

La API respondía `no-store` a todo por una regla de nginx, así que cada foto del catálogo se
bajaba entera cada vez. Ahora nginx respeta el permiso de la API sólo en las imágenes públicas
del catálogo; precios, stock y datos de clientes siguen sin guardarse nunca. El logo se sirve con
su tipo real (JPEG, PNG o WebP) para conservar la transparencia. La ficha del producto resigna
desenfoque, sombra y degradados a cambio de abrir sin tirones. Ver
[Catálogo online](CATALOGO_ONLINE.md).

## Producción con claves de IA propias (23/12/2026)

Producción usa sus propias cuentas (tres de Groq, tres de Gemini y tres de OpenRouter) para el chat del catálogo, el asistente de la gestión y Compras. Antes
compartía claves, y por lo tanto cupos, con la PC y con test. De OpenRouter
usa `particle-ai/particle-1:free`: el 23/12/2026 leyó 12 de 12 renglones de una factura borrosa y
contestó el chat en 1 a 1,5 s, mientras Nemotron VL y Gemma fallaban por saturación. En las fotos
va tercero, para no depender sólo de Gemini; en el chat, último. Z.ai queda sólo en la PC y en test. Reemplaza lo dicho en SISTEMA-186 sobre copiar la IA de la PC a producción.

## Catálogo: cuarto diseño "Tienda" y piezas nuevas opcionales (23/12/2026, SISTEMA-189)

El usuario pidió que cualquier negocio pueda tener un catálogo como el de una cadena de farmacias.
Se copió la disposición, no los textos, logos ni fotos, y cada pieza quedó como una opción del
editor. Todo es opcional en el documento del diseño, para que los que ya están publicados no
cambien. Los contactos del pie se guardan en una tabla propia y no crean clientes ni notas de
crédito: los escribe cualquiera desde una página pública. WhatsApp queda afuera hasta que se
implemente. Ver [Catálogo online](CATALOGO_ONLINE.md).

## Test y producción en Docker, y limpieza diaria de todo el servidor (23/12/2026, SISTEMA-189)

El usuario pidió pasar los dos ambientes juntos, aprovechando que nadie los usaba, en lugar de
esperar unos días entre uno y otro. Se usó la versión ya activa, sin migraciones; la emisión
fiscal de producción quedó igual que antes.

La limpieza dependía de cada publicación: lo que publica otro proyecto en el mismo servidor (la
demo de droguería) se acumulaba sin límite. Ahora la revisión diaria del disco limpia siempre y para
todos los proyectos, y avisa si el uso crece más de 15 GB en una semana. Ver [Docker](DOCKER.md).

## Cada rubro con lo suyo: Medicamentos es sólo de Farmacia (23/12/2026, SISTEMA-192)

La primera pañalera de producción tenía todos los módulos prendidos y por eso decía «Laboratorio» y «Es
medicamento», y no ofrecía Talles y colores. Pedido del usuario: no mezclar los rubros. Medicamentos pasa a
existir sólo en Farmacia, sin depender del interruptor. La base con PVP sigue en la pañalera, que la usa
para leches y cremas. El Inicio de la pañalera lleva su propio dibujo. Ver [Empresas](EMPRESAS.md).

## La base de medicamentos no depende de Medicamentos (23/12/2026, SISTEMA-193)

Al dejar Medicamentos sólo para Farmacia, la pañalera perdía dos cosas que dependían de ese módulo sin ser de
farmacia: buscar en la base al cargar una factura en Compras y el aviso de precios para revisar. Pasan a pedir
Medicamentos **o** la base con PVP. Los ajustes de un rubro valen para toda empresa nueva: hay una prueba que crea
una pañalera desde cero y los controla. Ver [Empresas](EMPRESAS.md).

## Dibujos propios donde falta una foto del catálogo (26/12/2026, SISTEMA-204)

Pedido del usuario: que los cuatro diseños se vean terminados, con imágenes acordes al rubro, antes de que el
negocio suba las suyas. Se hicieron con dibujos SVG propios y no con fotos generadas: no hay un servicio de
imágenes contratado, se adaptan a la paleta de cada negocio, no pesan y no pueden confundirse con un producto en
venta. La foto propia los reemplaza de a uno. Ver [Catálogo online](CATALOGO_ONLINE.md).

## El precio acompaña al PVP con su aumento (26/12/2026, SISTEMA-205)

Pedido del usuario: si el PVP es $ 2.352 y se vende a $ 2.500, cuando el PVP sube el precio tiene que subir en la
misma proporción. Hasta ahora cambiar el precio lo dejaba fijo. Se guardan los dos importes en lugar del
porcentaje: con un % de dos decimales el precio elegido no quedaba exacto. De paso se arregló que fuera de la
farmacia lo vinculado por unidad no seguía al PVP. Antes de publicar, `scripts/consultas/precios-que-van-a-seguir-al-pvp.sql`
(sólo lectura) lista qué precios van a cambiar. Ver [Reglas](BUSINESS_RULES.md).

## El diseño de la etiqueta es uno por empresa (26/12/2026, SISTEMA-208)

Se guarda en la base y no en cada PC, para que todas impriman igual, como la plantilla del Comprobante A4. La cambia
quien administra el catálogo, el mismo permiso que genera los códigos internos. El tamaño de letra va en porcentaje y
no en puntos: así un solo diseño sirve para las etiquetas chica, mediana, grande y a medida. Ver
[Productos](PRODUCTS.md).

## Facturas A y B: la letra la decide el sistema (27/12/2026, SISTEMA-207)

Pedido del usuario: que sirva para cualquier condición de IVA. La letra sale de quién vende y a quién, y no se
elige, porque una letra equivocada es una factura mal hecha. La cuenta del IVA y las leyendas están en
`packages/fiscal`, un paquete con lógica aparte de `contracts`: la misma cuenta la hacen el servidor, la web y, más
adelante, una PC sin internet. El IVA se guarda en cada renglón vendido y no se lee del producto, para que cambiarlo no
altere una nota ni un reporte. «No gravado» y 0 % quedaron afuera hasta que una empresa los necesite.

Quien entrega un pedido de preventa puede elegir Factura sin tener permiso de Ventas: es parte de entregar, y la factura
sale igual por la caja o por la cola. Ver [Facturación](FISCAL_BILLING.md).

## Las webs de test se suben solas a Netlify (27/12/2026, SISTEMA-215)

Pedido del usuario: no tener que arrastrar las carpetas después de cada publicación en test. Se usa la API de Netlify
desde un script propio, sin sumar su programa como dependencia. Como la clave no se puede limitar a un sitio, los dos de
test son una lista cerrada en el código y se comprueba a qué API apunta la carpeta antes de subirla. Producción sigue
siendo manual. Ver [Preproducción](PREPRODUCCION.md).

## Cada función se comprueba en cada ambiente (28/12/2026, SISTEMA-215)

Pedido del usuario: lo que se ve en la pantalla tiene que andar en test y en producción. Mercado Pago estaba habilitado
para una empresa y el servidor nunca tuvo la aplicación cargada; se descubrió usándolo. Las pruebas del código no lo ven,
porque lo que falta es configuración. Por eso hay una lista única de qué necesita cada función, se prueba contra el
servidor al publicar y el código no deja agregar una variable sin sumarla. Una cuenta sin cargar no frena la publicación,
pero se informa siempre. Ver [Preproducción](PREPRODUCCION.md).

## Los pasos de la facturación van arriba (28/12/2026, SISTEMA-215)

Pedido del usuario. A la izquierda ocupaban un cuarto de la pantalla y dejaban al formulario apretado. Ver
[Facturación](FISCAL_BILLING.md).

## Un lote vale hasta terminar el día de su vencimiento (28/12/2026, SISTEMA-215)

Había dos reglas. Reportes y los pedidos de preventa lo daban por bueno todo ese día; Ventas, Productos y el catálogo lo
comparaban con la hora UTC y lo vencían a las 21 del día anterior. Un pedido se tomaba con stock que después no se podía
entregar. Quedó una sola, `valeDesde`, con el día de Argentina. Ver [Reglas](BUSINESS_RULES.md).

## Dos operaciones a la vez se resuelven solas (28/12/2026, SISTEMA-216)

Con dos cajas cobrando en el mismo instante la base rechaza una, y a esa cajera le aparecía «Otra operación modificó
estos datos». Ahora el servidor la repite solo, hasta 8 veces, y el cartel queda para cuando ni así entra. La base ya
había deshecho todo lo de la operación rechazada, así que no puede quedar una venta doble. Lo que se sincroniza de una PC
sin conexión no se repite acá: ya tiene su propio reintento. Ver [Arquitectura](ARCHITECTURE.md).

## El servidor acepta lo mismo que la PC (28/12/2026, SISTEMA-216)

La API recibía archivos de hasta 10 MB, pero nginx cortaba en 1 MB: en la PC se podía mandar una foto de factura o un
comprobante y en test y producción no. Desde ahora cada publicación ajusta nginx sola
(`deploy/docker/tope-de-archivos.sh`) y el control de funciones manda 5 MB para comprobarlo. Por lo mismo, todo lo que
manda la gestión acepta 1 MB en vez de 100 KB (una compra muy larga o elegir miles de productos daba error interno) y la
lectura de una foto contesta antes de los 26 segundos en los que corta Netlify. Ver [Docker](DOCKER.md).

## Una operación, una clave (28/12/2026, SISTEMA-216)

Si internet se cortaba justo después de que el servidor guardara un ingreso de stock, la PC lo dejaba en su bandeja con
otra clave y al volver se sumaba de nuevo. Pasaba también en ajustes, devoluciones al proveedor, movimientos de caja,
transferencias y altas. Ahora la clave es la misma por los dos caminos y el servidor la reconoce. No hizo falta cambiar
la base: se usa el registro de operaciones sin conexión. Ver [Sin internet](OFFLINE.md).

## Lo que se tira también es una pérdida (28/12/2026, SISTEMA-217)

Los ajustes manuales de stock no llegaban a Contabilidad: Mercaderías quedaba más alta de lo que hay. Desde ahora una
baja va a «Mermas y diferencias de stock» al costo del lote. Una suma con costo cargado no lleva asiento: es mercadería
que entra. Los asientos salen al tocar «Generar», también para los meses abiertos; un mes cerrado no se toca. De paso,
Reportes no contaba los ajustes hechos desde la pantalla, sólo los viejos: ahora sí. Ver [Finanzas](FINANZAS.md).

## Contesta los mensajes quien atiende los pedidos (28/12/2026, SISTEMA-217)

Un empleado podía aceptar un pedido y no contestarle al cliente que preguntaba por él. Se usa el mismo permiso, sin uno
nuevo que el dueño tenga que prender. Enseñarle al asistente sigue siendo de quien administra: lo que aprende se lo
contesta a todos. Ver [Catálogo online](CATALOGO_ONLINE.md).

## «Exportar reportes» baja un Excel (28/12/2026, SISTEMA-217)

El permiso existía y no hacía nada. Se hizo el botón en vez de sacar el permiso. Es un Excel y no un CSV, para que los
importes y las fechas se abran bien. Lo arma el servidor, que vuelve a controlar permisos. Ver
[Reportes](REPORTS_PLAN.md).

## «Catálogo online» pasa a llamarse «Tienda online» (28/12/2026, SISTEMA-218)

Pedido del usuario. Cambia el nombre en el menú, los títulos, los permisos, los reportes, la plataforma y el asistente,
que entiende los dos. Adentro, «el catálogo» también es «la tienda». Sigue diciendo «Catálogo» la página con todos los
productos, dentro de la tienda, y el listado de productos de la empresa. En el código, las rutas, los permisos (`CATALOGO_ONLINE_MANAGE`) y los documentos se sigue
diciendo «catálogo»: renombrarlos no le cambia nada a nadie y rompería enlaces guardados.

## MODO y Payway: cada empresa con su cuenta (28/12/2026, SISTEMA-225)

La farmacia o la pañalera conecta su propia cuenta, como ya hace con Mercado Pago. Se guarda en una tabla común para los
proveedores que se conectan escribiendo claves y no en una por proveedor. Lo que se decidió:

- **La tienda primero, el mostrador después.** Una terminal de Payway cubre tarjetas, Naranja X y el QR de MODO, y es otra
  integración.
- **Se paga en la página del proveedor.** Ninguna tarjeta pasa por la tienda, y MODO ya no deja mostrar su QR adentro de
  otra página.
- **MODO cuenta como Tarjeta en Caja y Tesorería.** La plata llega con la liquidación del procesador, igual que una tarjeta.
  Un medio nuevo obligaba a cambiar cierres, reportes y asientos para decir lo mismo; el detalle de la venta dice con qué
  se pagó.
- **Las cuentas reales se prenden por servidor** (`COBROS_ONLINE_REALES`), para que una clave real cargada por error en
  test no cobre de verdad.
- **Payway se conecta, pero no cobra todavía.** Falta comprobar con sus claves de prueba cómo se sabe qué pedido se pagó.
  Hasta entonces la pantalla lo dice y no deja prenderlo.
- **Un solo lugar para conectar.** Mercado Pago, MODO y Payway van juntos en Organización → Medios de cobro, con las
  mismas pestañas que Tienda online → Configuración (pedido del usuario): una pestaña de Organización por proveedor
  llenaba la barra y crecía con cada medio nuevo.
- **Naranja X, sólo como tarjeta.** No tiene documentación pública para integrarse.

Ver [Pagos online](PAGOS_ONLINE.md).
