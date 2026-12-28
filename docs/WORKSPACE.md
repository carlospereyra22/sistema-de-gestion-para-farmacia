# Interfaz y navegación del sistema

## Permisos por módulo (08/11/2026)

El editor de roles presenta los permisos bajo los mismos apartados del menú lateral.
Cada apartado se despliega para elegir sus acciones y muestra cuántas tiene
seleccionadas. Los permisos compartidos aparecen en cada módulo afectado, con una
nota que indica los demás módulos; marcar uno actualiza todas sus apariciones y
guarda un solo código de permiso. Inicio no tiene un permiso propio: está disponible
para los usuarios de la organización y cada dato respeta los permisos de las fuentes
que consulta. Buscar productos, clientes o stock forma parte de sus permisos de
lectura existentes. Esta reorganización no crea permisos ni cambia el control de
acceso de la API.

Administración muestra su título e icono en la barra superior, igual que Caja. Las
pestañas de Usuarios y Roles y permisos quedan en una franja compacta dentro del
contenido, sin repetir el título ni reservar espacio vacío arriba.

Roles y permisos (SISTEMA-83): a la izquierda, tarjetas de rol con código, descripción, usuarios activos y los módulos habilitados (tres y "+N más"); a la derecha, el panel del rol elegido o de uno nuevo (nombre, código, descripción, "X de 28 permisos" y permisos por módulo). En escritorio el panel se mide para entrar entero en la pantalla: solo scrollea la lista de permisos y Guardar rol se ve sin bajar la página. El rol OWNER se ve pero no se edita; el código no se cambia después de crear el rol. La API edita nombre, descripción y permisos con `PATCH /organizations/:id/roles/:roleId` (auditoría `ROLE_UPDATED` o `ROLE_PERMISSIONS_UPDATED`).

Usuarios (SISTEMA-83): mismo esquema. Tarjetas con iniciales, nombre, email, estado, roles y sucursales, y "Editar usuario"; el panel edita nombre, roles, sucursales y estado (activo o desactivado) y restablece la contraseña; en el alta pide email y contraseña. El email de ingreso no se cambia. Cada usuario puede cambiarse el nombre, pero no sus propios roles, sucursales ni estado, y la farmacia conserva siempre un dueño activo. `PATCH /organizations/:id/users/:userId` acepta `displayName` opcional, corre en una transacción y audita `USER_UPDATED` con el antes y el después.

Documento consolidado; conserva las decisiones de implementación de cada apartado. El catálogo externo y sus imágenes se documentan en [EXTERNAL_PRODUCT_CATALOG.md](EXTERNAL_PRODUCT_CATALOG.md).

## Pantalla completa

El menú de cuenta ofrece «Pantalla completa», antes de «Cerrar sesión». Usa la Fullscreen API nativa sobre `document.documentElement`, no zoom, ventanas nuevas ni un modo visual que simule ocultar el navegador. No cambia datos ni recarga la aplicación.

Al estar activo muestra «Vista normal». El título al pasar el mouse conserva la explicación completa de cada acción. Esc y las salidas iniciadas por el navegador se sincronizan mediante `fullscreenchange`; no se bloquea el teclado. La solicitud se inicia directamente desde el clic y no se activa automáticamente ni se persiste tras recargar. Si el navegador no lo permite o rechaza la solicitud, muestra una notificación sin modificar el estado de trabajo. No intenta controlar el modo independiente de pantalla completa iniciado con F11.

El documento completo incluye los diálogos y notificaciones; los diseños adaptables existentes siguen respondiendo al espacio disponible. El menú conserva el cierre de sesión y su confirmación de venta pendiente. El desplegable tiene 208 px de ancho tanto en escritorio como en notebook, alineado a la derecha del control de cuenta, con textos cortos para evitar espacio vacío innecesario.

Referencia: [Fullscreen API — MDN](https://developer.mozilla.org/en-US/docs/Web/API/Fullscreen_API/Guide).

Verificación local (10/10/2026): 339 pruebas web, lint, tipos y build aprobados. Continúa el aviso no bloqueante de tamaño del bundle. Prueba de navegador Edge headless con el componente real y CSS de la aplicación: entrada nativa por clic, salida desde el menú, sincronización tras salida externa mediante `document.exitFullscreen()`, aviso con API deshabilitada y conservación de un campo sin guardar. Captura del menú a 1366 px en `.cache/fullscreen-menu-notebook.png`. No se probó Esc físicamente, otros navegadores ni una venta autenticada completa. La página temporal se retiró; no se publicó en producción.

## Vista compacta para notebook

La adaptación usa ancho disponible en píxeles CSS, no detección del equipo: una notebook con monitor externo grande conserva escritorio, y una ventana pequeña de escritorio activa la vista compacta.

- Desde 1800 px se conserva el diseño amplio: menú de 252 px y encabezado de 82 px. La vista de 1920 px no cambia.
- Por debajo de 1800 px el menú es una columna de iconos de 72 px. Los botones conservan nombres accesibles y muestran una etiqueta flotante al pasar el cursor o enfocar con teclado. Una sola etiqueta a la vez, fuera del contenedor desplazable; desaparece al salir, hacer clic, pulsar Escape, desplazar o redimensionar. Se respeta la preferencia de movimiento reducido y no se duplica con el título nativo.
- Íconos propios del menú lateral (SISTEMA-110, 19/11/2026): las imágenes están en `apps/web/src/assets/iconos/menu-lateral/` (ver el README de esa carpeta) y se conectan en `src/lib/iconos-menu-lateral.ts`. Se dibujan como máscara con el color del texto (`IconoImagen`): gris, verde en la sección activa y claro en modo oscuro. Administración (Usuarios, Roles y permisos, Organización) también; sólo Preventa sigue con el de `lucide-react`.
- Marca y botón del menú (SISTEMA-110, 19/11/2026): el logo, "Sistema de Gestión" y la sucursal son la parte de arriba del menú lateral (mismo ancho y fondo; cerrado queda sólo el logo). El botón para ocultar el menú va a la derecha del nombre; con el menú cerrado aparece sobre el logo al pasar el mouse, y en pantallas táctiles tocar el logo lo abre. Cada usuario encuentra el menú como lo dejó con ese botón en esa PC (`lib/menu-lateral-preferencia.ts`, almacenamiento del navegador); sin elección, abierto desde 1800 px. Esa preferencia vale desde 1440 px.
- Menú en pantallas chicas (SISTEMA-182, 21/12/2026): por debajo de 1440 px (celular incluido) el menú siempre arranca replegado, también si el usuario lo había dejado abierto, y se repliega solo al achicar la ventana. Con el botón se despliega igual, pero flota sobre el contenido con un velo (no le quita lugar a las tablas), se cierra al tocar afuera o al elegir una sección y no se guarda como preferencia. Corte compartido: `SIDEBAR_CHICA_QUERY` en `use-workspace-sidebar.ts` y `@media (max-width: 1439px)` en `index.css`.
- Tabla de Productos según el lugar (SISTEMA-182): las columnas se acomodan al ancho de la tabla (`@container` de `DataTable`), no al de la ventana, así responden también al menú abierto o cerrado. Con menos de 1440 px de tabla, Código de barras pasa abajo del nombre y las acciones quedan en Editar + «⋯» (`MenuAcciones`); con menos de 1240 px, también Laboratorio. Con menos de 1100 px la tabla desplaza de costado dentro de la pantalla, con la barra a la vista. En la barra de filtros, con poco lugar los botones dicen «Filtros» y «Limpiar».
- Logo al recargar (SISTEMA-144, 13/12/2026): la cabecera recuerda en el navegador el último logo de cada farmacia (`lib/logo-recordado.ts`, `gestion:logo:<organización>`) y lo muestra al instante mientras llega el de la API, que siempre gana y se vuelve a guardar. Antes se veía unos segundos el logo por defecto. Sin logo recordado (primera vez en esa PC) se ve un recuadro gris mientras carga, nunca el logo de otra farmacia; el de siempre queda sólo para la farmacia que no cargó ninguno.
- Ícono de la pestaña al recargar (SISTEMA-145, 13/12/2026): mientras se recupera la sesión todavía no se sabe qué farmacia es, y la pestaña mostraba el ícono de siempre unos segundos. Ahora se guarda el último ícono (`gestion:favicon`) y un script de `index.html` lo pone antes de pintar. Al cerrar sesión se borra, y al salir de la farmacia vuelve el de siempre (`data-original`).
- Entre 1024 y 1799 px el encabezado mide 56 px. La cuenta muestra avatar y flecha; el menú desplegado mantiene su ancho de 260 px con organización, sucursal y cierre de sesión. La sucursal también sigue disponible en el selector de la página.
- En ese mismo rango, la franja compartida por todas las secciones usa título de 20 px, acciones y selector de 36 px y separaciones reducidas. Actualizar referencias conserva su fecha; la descripción de Listas de precios se compacta sin ocultarla. Las acciones pueden pasar a otra línea si no caben. Las reglas sólo afectan controles directos de la franja, no formularios o ventanas abiertas desde ellos. Ventas aprovecha los 16 px recuperados de altura.
- Desde 1024 px Ventas usa dos columnas iguales: catálogo y Venta actual (ver «Ventas» más abajo). Entre 1024 y 1799 px se reduce espacio exterior y la grilla del carrito, sin escalar la página. El caso de 1606 px queda incluido en esta vista y ya no activa prematuramente el menú ancho.
- Entre 1024 y 1199 px (incluido zoom elevado) el catálogo oculta la columna Categoría según el ancho de la propia tabla y el carrito oculta miniaturas. En pantallas aún menores se apila.

No cambia cobros, impuestos, permisos, precios ni comportamiento del escáner. Pruebas automatizadas cubren nombres accesibles y límites declarados del CSS; no sustituyen la validación visual con zoom y hardware reales.

### Altura de Venta actual

Desde 1200 px de ancho y hasta 950 px de alto disponible, Venta actual reduce relleno del encabezado, contexto y pie, y el botón Cobrar baja a 48 px (nunca menos de 44 px). Conserva tamaños de texto e importes. A mayor altura se conserva el espaciado original.

## Ventas (SISTEMA-16, 01/11/2026)

Rediseño «Propuesta E». Plan y referencia visual en `docs/ventas-rediseno/`.

- **Catálogo (izquierda):** un único buscador (lector y F2) con filtros Categoría y Con stock (apagado por defecto). Tabla con Producto, Categoría, Stock y Precio; stock bajo (≤ 5, `lib/stock-level.ts`) con punto ámbar y «Sin stock» como chip. Sin búsqueda muestra todo el catálogo, también sin stock, con un tope de 200 filas. Debajo, el detalle del producto elegido con cantidad, Agregar (Enter) y Limpiar (Esc). Los productos sin stock se pueden elegir pero no agregar.
- **Venta actual (derecha):** cliente y lista de precios, líneas con cantidad, precio, descuento y subtotal, marca «Recién agregado» en la última línea, conceptos manuales en el menú «…». El pie en una sola fila tiene descuento general (% o $), el único total grande y Cobrar (Ctrl + Enter).
- **Ventana de cobro:** una sola columna compacta para que el caso normal entre sin scroll: total destacado arriba (subtotal, descuento, avance y pagos ya cargados en el mismo recuadro), medios de pago en una fila, tarjeta de importe con el vuelto al lado (o «Faltan» en ese mismo lugar), comprobante y pie fijo; el aviso de caja va en el encabezado. Alto según el contenido; si la pantalla no alcanza, solo el cuerpo hace scroll. Medios 1–4 (cuenta corriente sólo con cliente habilitado), comprobante Ticket / Factura, importe con formato mientras se escribe (`1000` → `1.000,00`), botón Exacto, montos rápidos en efectivo, vuelto a entregar y, si el importe no alcanza, «Faltan $ X. ¿Con qué medio se completa?». Enter con importe parcial registra ese pago y precarga lo que falta. Los errores se muestran dentro de la ventana y el reintento conserva el mismo `clientOperationId`.
- **Venta confirmada:** Imprimir ticket es la acción principal (Enter); después de imprimir, Nueva venta pasa a ser la principal (Enter, Enter). Esc o la X cierran. Muestra cliente, comprobante interno, vuelto y, a pedido, la vista previa del ticket de 80 mm con la misma plantilla de impresión.
- **Encabezado:** pastilla de caja: «Caja abierta», «Sin caja · el cobro queda pendiente» o «Sin caja abierta».
- **Atajos:** F2 buscar; escribir en cualquier lugar inicia la búsqueda; ↑ / ↓, Enter, doble clic y Esc en el catálogo; + / − suman o restan en la última línea fuera de campos; Ctrl + Enter abre el cobro o lo confirma; 1–4 eligen medio dentro del cobro fuera de campos. Se bloquean con venta inactiva, venta por retomar, envío en curso o ventana abierta.

Todo cálculo de la web (vuelto, montos rápidos, porcentaje) es vista previa: el backend sigue validando precios, stock, pagos y comprobantes.

## Adaptación del escritorio

El diseño se adapta al ancho disponible en píxeles CSS, no a las pulgadas del
monitor. No se aplica `zoom` ni se bloquea la ampliación del navegador.

- Desde 1600 px se conserva el menú lateral de 252 px y las proporciones de la
  vista de referencia de 1920 px.
- Entre 1440 y 1599 px el menú ocupa 184 px; por debajo, una barra de iconos de
  72 px conserva los nombres accesibles y las ayudas al pasar el cursor.
- Ventas usa catálogo y Venta actual en dos columnas iguales desde 1024 px; el
  cobro se hace en una ventana. El carrito y sus encabezados usan la misma
  cuadrícula.
- El área de ventas tiene un mínimo de 620 px de alto. En ventanas bajas se
  permite desplazamiento vertical; catálogo y líneas tienen scroll propio.
- Por debajo de 1024 px Ventas se apila (catálogo arriba, venta abajo) y el pie
  con Cobrar queda fijo al pie de la pantalla.
- Monitores de 19" y zoom (SISTEMA-137, revisado en 1920, 1440, 1366, 1280,
  1175 y 1024 px):
  - El pie de Venta actual va en una fila si entra. El total y Cobrar son un solo
    bloque que, si no entra, baja entero de renglón: Cobrar nunca queda recortado
    por el borde del panel.
  - La tarjeta del producto elegido se adapta a su propio ancho (container query
    `detalle`). Angosta, oculta las teclas Enter/Esc de los botones (el atajo
    sigue andando). Muy angosta, oculta la miniatura. Las pastillas (ofertas,
    Prospecto, Equivalentes, la presentación vinculada y «Abrir caja») van en
    chips iguales (`lib/chip-venta.ts`: mismo alto, borde y letra de 12 px; neutras para consultar, del color de la farmacia para actuar, rosa para ofertas), con una rayita entre lo que se consulta y lo que se hace. Con la tarjeta de 44 rem o más, el precio (más grande) y la cantidad van a la derecha, junto a Agregar, y el nombre y las chips a la izquierda; más angosta, precio y cantidad debajo del nombre. Con la tarjeta de menos de 52 rem la presentación vinculada y «Abrir caja» se juntan en «Suelto ▾» (ver BOX_SPLIT.md); de menos de 32 rem, Prospecto queda con su ícono y relacionados con el número. Así entran siempre en un renglón; si igual no entran, bajan y la tarjeta crece en vez de cortarlas.
  - Las líneas del carrito usan como máximo cuatro renglones: nombre (hasta dos),
    «presentación · N disponibles» y las etiquetas juntas (oferta, sin oferta,
    recién agregado).
  - La fila de filtros del catálogo (buscador, categoría, Con stock, Gen.) va en
    una sola fila desde 1175 px (container query `filtros`): el buscador cede
    lugar, la categoría se angosta, «Con stock» pasa a «Stock» y se ocultan la
    tecla F2 y el ícono del escáner (los dos siguen andando). A 1024 px, el
    buscador a todo el ancho y debajo el resto.
  - En Ventas el asistente con IA es un botón de la barra de arriba y su
    ventanita termina por encima del pie de cobro.
- Los cuatro filtros de Productos se disponen en columnas desde 1024 px.
- La adaptación es transversal: los hijos de cuadrículas pueden contraerse,
  los campos no exceden sus contenedores y las tablas con desplazamiento lo
  conservan dentro de su panel. Esto incluye Inicio, Categorías y laboratorios,
  Caja y Reportes, además de Productos, Ventas y Listas.
- Inventario, Compras, Clientes, Proveedores, Usuarios, Roles y Organización
  comparten `workspace-split`: listado flexible y formulario lateral de al menos
  280 px desde 1024 px; en escritorio amplio el lateral ocupa 360 px. Por debajo
  se apilan sin ocultar controles.
- **Transferencias** (SISTEMA-203 y 209, pedidos del usuario): la lista ocupa todo el ancho
  y arriba está siempre **«Nueva transferencia»**, que abre una ventana amplia. Antes se
  armaba en un panel angosto al costado y quedaba todo apretado.
  - **La lista** muestra estado, fecha, de dónde sale y a dónde va, qué lleva y su botón;
    si no hay nada para hacer acá, qué falta («Falta que la reciban»). De este lado dice sólo la
    sucursal; del otro, también la empresa si es otra. Lo que no se terminó va primero.
    Al tocar una se ven todos los productos, su lote y qué le fue pasando.
  - **La ventana**: arriba a dónde va; a la izquierda los productos con stock, cada uno con
    foto, cuánto hay y su botón **«Cargar»**; a la derecha «Productos que vas a enviar», con el lote, la
    cantidad (−, +, escrita o «Todo») y cuánto te queda en el renglón de cada uno. El que ya
    está dice «Cargado» y al tocarlo lleva a su cantidad. En el celular ocupa toda la
    pantalla, una parte debajo de la otra, y «Preparar» queda siempre a la vista.
  - Un solo campo busca por nombre, laboratorio o código y recibe el lector, que carga solo;
    escanear otra vez suma uno, también con el cursor en una cantidad. Se ven hasta 40
    productos: para otro se escribe.
  - Se propone el lote que vence antes, y con «Sumar otro lote» un producto se reparte en
    varios. Hasta 200 renglones.
  - Lo que se está armando queda al cerrar la ventana o ir a otra pantalla: el botón pasa a
    decir «Seguir la que dejaste (2)». «Descartar» pide confirmación.
  - Despachar a otra empresa y cancelar confirman con un resumen. «Recibir» lo que
    manda otra empresa abre una ventana donde se elige a qué producto entra cada uno:
    resumidos, y abiertos sólo los que piden una decisión.
  - «Cuánto se pasaron», arriba junto a Historial, está sólo si el dueño tiene más
    de una empresa y la persona ve costos.
  - El selector de sucursal activa sólo ofrece las sucursales asignadas al usuario;
    el destino puede ser otra sucursal activa, aunque quien prepara el envío no
    tenga acceso para recibir allí.
- Si hay una venta pendiente, cambiar de sucursal o cerrar sesión pide confirmación
  en un diálogo del sistema. Cancelar conserva el carrito y la sucursal; confirmar
  descarta el borrador y completa la acción elegida.
- Cuentas corrientes usa un selector de clientes proporcional al espacio
  disponible, con mínimo de 200 px, y un panel de detalle flexible.

### Validación visual pendiente

Comprobar en navegador 1920×1080, 1536×864, 1366×768, 1280×720 y 1024×768
(dimensiones del viewport), además de ventana reducida por debajo de 1024 px.
Revisar carrito vacío y con nombres largos, cantidades e importes grandes,
pagos múltiples, cuenta corriente, navegación por teclado y listas con cambios
pendientes. Confirmar que el documento no requiere desplazamiento horizontal
y que se puede alcanzar Confirmar venta. Las pruebas unitarias y la compilación
no sustituyen esta comprobación visual.

Repetir la comprobación en todas las entradas del menú, incluyendo Usuarios,
Roles y permisos y Organización. Usar nombres largos de productos, clientes,
proveedores y sucursales, correos extensos y tablas con suficientes registros.

## Navegación y actualización visual

- La primera vez que se entra a un módulo o sección principal se ve desde arriba; al volver desde el menú o con Atrás, a la altura en la que se había quedado, con su página, filtros y pestaña (23/12/2026, SISTEMA-194: ver «Ir a otra pantalla y volver» en `RENDIMIENTO.md`). Antes el scroll se reiniciaba siempre. Se acomoda antes de pintar la pantalla. Un acceso que abre algo puntual (una compra, un chat) entra desde arriba. Se desactiva la restauración automática del navegador mientras está montado el workspace; se restaura su configuración al salir.
- Renovar la sesión o recuperar foco no reinicia el scroll. Se conserva la renovación de credenciales y sus controles de expiración.
- Inicio queda montado después de la primera visita, oculto al cambiar de apartado. Al volver revalida resumen y ventas sin borrar el contenido anterior. No se consulta desde Inicio oculto. El contexto organización/sucursal cambia la identidad y descarta su contenido anterior; no existe caché global ni persistente.
- Reportes queda montado después de la primera visita, oculto al cambiar de apartado (01/11/2026). Oculto no consulta. Al volver revalida opciones y Resumen sin mostrar el esqueleto si los filtros son los mismos; con filtros distintos (por ejemplo, porque la URL de otro apartado no los arrastra) carga de nuevo. Los gráficos no se recrean. Cambiar de organización descarta el contenido anterior.
- Últimas ventas conserva filas durante la reconsulta y sólo presenta datos del contexto vigente. Respuestas de efectos cancelados no reemplazan datos nuevos. Los errores se informan sin vaciar el último resultado.
- La campana deja de usar el token como identidad React: conserva estado al renovar credenciales, pero cambia de identidad por usuario/organización/sucursal.
- Historiales de inventario, compras y transferencias conservan filas al reconsultar el mismo contexto. Detalle de compra en cuentas corrientes conserva su resultado por organización/sucursal/cliente/movimiento. No se omiten consultas ni comprobaciones del servidor.
- El buscador de medicamentos ya no cancela una búsqueda en curso sólo porque se renueva el token; sigue cancelándose al cambiar de organización o desmontarse.

### Verificación

Recorrido de navegador con WorkspaceShell real y API simulada con demora de 700 ms: Inicio desplazado → acceso a Clientes, regreso a Inicio, renovación de token y eventos de foco/visibilidad, Ver historial, Atrás y cambio de sucursal. Se verificó scroll inicial al navegar, scroll conservado al renovar sesión, identidad DOM de Inicio/filas conservada y descarte del resultado de la sucursal anterior. Ninguna escritura ni credencial real en la prueba.

Auditoría adicional de cargas: logo de organización ya conserva resultado por contexto; cuentas corrientes y paneles de vencimientos ya conservan montaje; ventas conserva borrador y su flujo de revalidación. No se mantienen todos los módulos montados indiscriminadamente ni se modifica autorización, operaciones comerciales o configuración fiscal para ocultar estados de error.

Esto no garantiza ausencia de cualquier parpadeo en todos los equipos: la primera carga necesita red y los cambios de contexto requieren datos nuevos. Queda pendiente validar minimizar/restaurar físicamente la ventana en el equipo del usuario y el recorrido productivo tras publicar.

## Barra lateral

El margen entre navegación y contenido es compartido por todos los apartados: 12 px en escritorio/tablet y 8 px en móvil. Se aplica tanto con el menú abierto como comprimido, sin alterar su ancho ni el padding interno de las tarjetas. El margen derecho se conserva.

El botón de la cabecera alterna la navegación completa (252 px) y el riel de íconos (72 px), sin desmontar el contenido ni descartar formularios. Usa aria-expanded, aria-controls y un nombre accesible. Los íconos conservan nombres y ayudas al pasar el mouse o enfocar, también en escritorio cuando se contrae manualmente. Se mantienen las dimensiones y separaciones anteriores; se oculta solamente el indicador de scroll del lateral, conservando desplazamiento con rueda, gestos y teclado. Las demás barras del sistema siguen visibles.

Se conserva el umbral existente de 1800 px CSS: al entrar, escritorio amplio expandido y resoluciones menores contraídas. Al cruzar ese umbral se restablece el modo correspondiente; dentro del mismo rango se respeta la elección manual. (Desde SISTEMA-110 se recuerda la elección de cada usuario y desde SISTEMA-182, por debajo de 1440 px, expandir superpone el lateral sobre el contenido, con fondo para cerrarlo: ver «Marca y botón del menú» y «Menú en pantallas chicas».)

La cabecera permanece visible. ResizeObserver mide su altura real (incluidas filas adicionales) y el lateral ocupa el resto de 100dvh, con desplazamiento propio, espacio al pie y acceso a los últimos botones. El tooltip se posiciona fuera del contenedor desplazable. No cambia rutas, permisos, selección de sucursal ni datos comerciales.

Verificación en Edge headless con una página temporal usando los componentes reales: 1920×1080, 1366×768, 1024×600, 768×900 y 390×700; valores predeterminados, alternancia, altura al pie del viewport, acceso al último elemento y scroll de página. La página temporal fue retirada. Captura local: `.cache/sidebar-expanded.png`.

### En el celular (23/12/2026, SISTEMA-194)

Debajo de 768 px el menú no ocupa ancho: el botón de la izquierda de la barra de arriba lo
abre encima del contenido (hasta 280 px) y se cierra al elegir una sección o tocar afuera.
Entre 768 y 1439 px sigue el riel de íconos.

- **Barra de arriba**: menú, título, avisos y cuenta en un renglón. Lo propio de cada
  pantalla (caja, historial, pestañas) va en `.workspace-header-propio`, un segundo renglón
  que sólo existe si hay algo para mostrar.
- **«Volver a Preventa»** está en esa barra: flotando abajo tapaba Cobrar y el asistente.
- **Venta actual**: con menos de 460 px de ancho cada producto va en dos renglones (nombre y
  subtotal; cantidad, precio y descuento).
- **Pestañas**: `pestanas-deslizables` las deja en un renglón que se desliza y
  `usePestanaALaVista` mantiene a la vista la elegida.

Prueba: `node scripts/probar-titileos.mjs --modo anchos` (1920 a 360 px) y
`--modo adentro --ancho 390` (ventanas y pestañas con ancho de celular).

## Legibilidad de Listas de precios (06/11/2026)

Listas de precios usa las proporciones de Clientes, Proveedores y Cuentas por pagar: tabla en texto base, encabezados y datos secundarios en texto chico. Los selectores de lista, Categoría y Laboratorio usan `ProductFilterSelect` completo, con buscador y botones de la misma altura; los de Editar lista y Ajuste de precios usan la versión `compact`, y Categoría y Laboratorio del Ajuste (listas largas) son `SearchableSaleSelect`, que busca al escribir. No cambian reglas ni precios.

### Diseño (27/12/2026, SISTEMA-209)

- **Encabezado**: pestañas Listas y Para revisar con Exportar PDF, Ajuste masivo y Nueva lista en la misma fila (`BarraDeSeccion`). No hay panel lateral: los datos de la lista van en la tarjeta de arriba, con los filtros.
- **Tabla** (`lista-de-precios-tabla.tsx`): sobre `DataTable`, con foto y la columna **Cambio**, que muestra cuánto sube o baja cada precio antes de guardar. Con menos lugar, categoría y laboratorio (o marca) pasan debajo del nombre.
- **Cambios de la lista**: la barra está siempre, para que la tabla no salte, y queda fija al bajar sólo si hay productos elegidos o cambios sin guardar.
- **Ajuste masivo**: la vista previa muestra los productos y su precio actual apenas se abre y mientras se filtra; el precio nuevo aparece al poner cuánto ajustar.
- **Para revisar**: numerito de lo que falta ver, también en el menú (ámbar; ya visto, gris con lo pendiente), un producto por renglón y «Ajustar otras listas» con interruptor y su explicación en el «?».
- Las ventanas usan `Dialogo`.

La paginación común muestra su resumen en texto chico (14 px) en todas las pantallas y agranda las flechas. Dentro de una tarjeta de listado va con `integrated`.

## Lugar en pantalla (23/12/2026, SISTEMA-191)

- **Tesorería y Contabilidad**: pestañas y botones en una sola fila (`BarraDeSeccion` de `finanzas/piezas.tsx`). Si no entran, los botones secundarios quedan en ícono con su explicación al pasar el mouse (`soloIcono` de `Boton`); recién si tampoco alcanza bajan a otro renglón, con texto.
- **Cuentas por pagar**: Actualizar y Registrar deuda van con el saldo; los cuatro filtros, en una fila. Con menos lugar la emisión pasa abajo del comprobante y, en el celular, cada deuda es una ficha.
- **Usuarios**: se desplaza todo el formulario y no sólo los roles; el título y los botones quedan fijos.

## Selector de empresa (20/12/2026, SISTEMA-178)

En el menú de la cuenta, arriba de Sucursal, **Empresa** aparece sólo si la persona entra a más de una.
Cambiar vuelve a armar la pantalla completa con los colores, permisos, módulos y sucursales de la otra, y
avisa si hay una venta a medio cargar. Ver `EMPRESAS.md`.

## Una pantalla que falla no deja todo en blanco (28/12/2026, SISTEMA-216)

Cada pantalla se dibuja adentro de `Contencion` (`src/contencion.tsx`; `PantallaDeFondo` ya la trae). Si algo falla al
dibujarse, en ese lugar aparece «No se pudo mostrar esta pantalla» con **Reintentar** y el menú, la caja y la venta en
curso siguen andando. Al ir a otra pantalla y volver se prueba de nuevo. Si falla dos veces, o la pestaña quedó con la
versión anterior del sistema, **Reintentar** recarga la página. Una pantalla nueva en `workspace-shell.tsx` va adentro de
`Contencion`: lo exige `contencion.test.tsx`. El catálogo tiene la suya (`apps/catalogo/src/contencion.tsx`): la página,
el mapa y el chat fallan por separado.
