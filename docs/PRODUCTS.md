# Productos: operación y mantenimiento

Categorías adaptables (29/10/2026): crear o editar una categoría funciona normalmente, sin popup de coincidencias ni configuración de términos. Al completar una ficha del catálogo interno por código, el servidor consulta el árbol vigente de la organización y adapta su clasificación a las categorías y subcategorías actuales. Usa nombre, presentación y clasificación explícita de la fuente, con equivalencias conocidas y contexto de los padres. Una subcategoría específica puede ganar sobre una categoría general cuando todos sus datos coinciden. Ante ambigüedad entre ramas queda para revisión manual. Renombrar, mover o desactivar categorías se refleja en la próxima carga. No mueve productos comerciales ya guardados ni reescribe las fichas originales de las fuentes.

Marca y tipo de producto (26/10/2026): Marca es independiente de Laboratorio, editable y autocompletable desde una ficha externa confirmada. Se muestra debajo del nombre, participa en la búsqueda y puede filtrarse desde Filtros adicionales, junto con Medicamentos/Otros productos. No se deduce una marca del laboratorio.

El interruptor Es medicamento está en el encabezado, junto al cierre. Un alta comienza en modo automático: prioriza el tipo guardado para el código; si no existe, una referencia exacta del catálogo no medicinal tiene prioridad sobre el padrón. Sin referencia no medicinal se consulta el padrón y una coincidencia exacta única puede completar y vincular el medicamento. Cambiar el interruptor fija una decisión manual durante ese formulario; ninguna respuesta tardía la reemplaza. Los productos normales ocultan Laboratorio y receta, conservan Marca y Presentación, y ofrecen Unidad / envase completo o Caja / pack completo sin nuevas conversiones de stock. Las unidades existentes se preservan al editar. En fichas existentes, desactivar Es medicamento y guardar quita la vinculación medicinal y la receta, conserva los datos descriptivos y el precio actual (incluido fraccionamiento), y audita el cambio. La migración mantiene el comportamiento de los productos previamente vinculados, con receta o categorizados como Medicamentos; la revisión de clasificaciones existentes es explícita.

Genérico (29/11/2026, SISTEMA-127): con Es medicamento prendido, el switch "Genérico" aparece entre Categoría y Laboratorio, en una columna de ancho fijo (prenderlo no mueve los selectores). La API lo guarda al crear y editar, lo apaga si el producto deja de ser medicamento y lo audita en `PRODUCT_CLASSIFICATION_UPDATED`. En Ventas, el switch "Gen." (al lado de "Con stock", del mismo tamaño; dice "Genéricos" para lectores de pantalla) muestra sólo genéricos; apagado, se ven todos y la fila no marca nada (el genérico sirve sólo para filtrar). Funciona igual sin conexión.

Sin lote y Sin vencimiento (22/12/2026, SISTEMA-183): si no es medicamento, a la derecha de Marca aparecen estos dos switches, uno abajo del otro. Son independientes y arrancan apagados. Cada uno evita que se pida ese dato al recibir mercadería. Ver `BUSINESS_RULES.md`.

Costo (28/12/2026, SISTEMA-222): el campo se puede escribir siempre. Abajo dice de dónde sale: «Última compra», «A mano» (con el de la última compra al lado, si hay) o, vacío, a cuál vuelve. Ver «Costo editable» en `BUSINESS_RULES.md`. Código: `producto-costo-iva.tsx` y `lib/costo-producto.ts`.

Stock inicial (22/12/2026, SISTEMA-183): sección plegable debajo de Precio y venta, cerrada por defecto y sólo en Nuevo producto. Pide cantidad, proveedor y lo que el producto lleve (lote, vencimiento); usa el Costo del formulario, y quien no ve costos lo carga ahí. El botón pasa a «Guardar con N unidades». No aparece al crear desde Compras (la compra ya carga esas unidades), ni sin permiso de Inventario. «Crear proveedor», al lado del campo Proveedor, abre el alta sin salir del producto y lo deja elegido (SISTEMA-211; con permiso para administrar proveedores). Código: `product-stock-inicial.tsx` y `lib/stock-inicial.ts`.

Cargar stock al editar (26/12/2026, SISTEMA-205): si al crear el producto se olvidó el stock, la misma sección aparece al editarlo en Productos, cerrada y con el nombre «Cargar stock», mientras no tenga unidades en la sucursal. No aparece en un producto archivado, ni al asociar un envase importado, ni en el editor que se abre desde Listas de precios. Si ya tuvo compras, el costo se pone en la sección y viene con el de la última. Primero se guardan los cambios y después entran las unidades; si eso último falla, el aviso lo dice y se puede reintentar.

Documento consolidado; conserva las decisiones de implementación de cada apartado. El catálogo externo y sus imágenes se documentan en [EXTERNAL_PRODUCT_CATALOG.md](EXTERNAL_PRODUCT_CATALOG.md).

## Encabezado de Productos

El título y la última actualización permanecen en la cabecera global. Los cuatro indicadores se muestran en una franja blanca dentro de Productos, encima del buscador, con separadores suaves, números de 26 px e iconos lineales sobre fondos circulares suaves. Una línea superior identifica cada indicador: rosa para sin stock, ámbar para stock bajo, violeta para por vencer y rojo para vencidos, también cuando su valor es cero. Nuevo producto aparece al lado de los indicadores. En anchos menores la acción pasa a otra fila y los indicadores se distribuyen en dos columnas en móvil. La tabla conserva su desplazamiento independiente.

SISTEMA-22: se quitaron Total y Activos (casi siempre coincidían y no indicaban nada que hacer). Cada indicador es un botón que filtra la tabla con el mismo criterio que cuenta: deja su filtro como único filtro de Stock/Vencimiento y vuelve a Activos; tocarlo de nuevo quita el filtro. El indicador elegido queda resaltado. Cálculos en `lib/product-catalog-metrics.ts`.

- Sin stock conserva el criterio de Productos: activos sin existencias físicas. Los lotes vencidos siguen siendo stock físico (por eso aparecen en Vencidos y no en Sin stock).
- Stock bajo: activos con entre 1 unidad disponible para vender y su mínimo para volver a pedir, sumadas por producto. Desde el 20/12/2026 (SISTEMA-178, pedido del usuario: "los medicamentos rotan rápido y lo de perfumería lento") el mínimo lo define cada sucursal en Organización › Stock mínimo: un general (vacío = 5) y, si se quiere, uno por producto, laboratorio o categoría (ver `BUSINESS_RULES.md`). Antes era 5 fijo. Excluye cero, archivados y existencias vencidas no vendibles. Es un indicador, no una nueva regla de compra o bloqueo. El filtro Stock tiene la opción Stock bajo con el mismo criterio.
- Por vencer y Vencidos: activos con algún lote con cantidad positiva próximo a vencer (90 días) o vencido; usan el mismo estado que el filtro Vencimiento.

## Estilo único de tablas

`src/data-table.tsx` define el estilo de tabla del sistema; Productos es la primera que lo usa y el resto se migra de a poco. Escala: 14 px para el dato principal y 12 px para encabezados (mayúsculas), líneas secundarias y estado; una sola tipografía, números de ancho parejo (`numeric`) e importes y cantidades alineados a la derecha. El estado se muestra con punto y texto (`StatusLabel`). La columna Acciones usa botones de ícono (`RowIconAction`, mismo estilo que Categorías y laboratorios): en Productos, editar (lápiz, verde azulado), archivar/restaurar (caja, gris) y eliminar (tacho, rosa), con tooltip y nombre accesible; archivar y eliminar abren el diálogo de confirmación existente. Reemplaza el menú Gestionar. En Productos el código de barras usa la misma letra que el resto; los códigos equivalentes se resumen en una segunda línea "↳ N importado(s)" con los códigos al pasar el mouse. Vendibles (antes «Stock vendible total»; con ícono de ayuda "Qué incluye", el mismo `ReportHelp` de Reportes, vía `hint` de la columna) va alineado a la izquierda, junto al lote (excepción a los números a la derecha, porque el título es largo), y muestra sólo unidades vendibles (rojo sin vendibles, ámbar si está bajo); las unidades vencidas no se suman y se ven debajo como "N vencidas". La columna Lote, antes de Vendibles, muestra el lote principal (el primero del orden de abajo, el mismo de Próx. venc. y Estado; "—" sin lotes) (`product-lot-cell.tsx`). Con un solo lote no hay nada que desplegar. Si hay más de uno, al lado aparece "+N ⌄"; tocarlo, o cualquier parte de la fila salvo la foto y los botones, despliega debajo el detalle (lote, vencimiento, unidades y estado: por vencer, disponible o vencido no vendible) (`DataTableRow onToggle`, `DataTableDetailRow`, `product-lots-detail.tsx`). Se pueden abrir varios a la vez.

- Orden del detalle: primero los próximos a vencer, después los normales (los sin fecha al final del grupo) y por último los vencidos; dentro de cada grupo, el que vence antes primero (`visibleProductLots` en `lib/product-lots.ts`).
- Muestra 5 lotes de entrada y "Ver N lotes más" para el resto.
- Cada lote es una sola fila: Total, cantidad de movimientos y último costo, que es el de la recepción más reciente. Un clic en la fila abre un bloque por proveedor: sus unidades y, separados por una línea, sus recepciones, ajustes y devoluciones con costo, de lo más nuevo a lo más viejo. Un proveedor que ya no tiene unidades aparece en 0 si tiene historial. Los ajustes anteriores a elegir proveedor figuran en Sin proveedor. Inventario conserva sus renglones a la vista. Ajustes y devoluciones llevan signo y muestran su motivo al pasar por el ícono; los ajustes pueden tener costo. Incluyen los registros anteriores a este cambio. Ambas listas no están relacionadas fila a fila. Un proveedor sin unidades no se muestra.
- Lotes históricos: la API de stock sólo devuelve lotes con unidades, así que los lotes agotados nunca aparecen en Productos; su historia queda en Inventario (movimientos).
- Buscar por lote (a la derecha del buscador principal): muestra sólo los productos con algún lote con unidades cuyo número coincide, ignorando mayúsculas, espacios, guiones y barras (`lotNumberMatches`). Sirve, por ejemplo, ante un retiro de lote de ANMAT o del laboratorio. La columna Lote muestra el lote que coincide; si coinciden varios, el detalle arranca abierto con ellos y el usuario puede cerrarlo. Limpiar filtros también lo vacía.
- Con un filtro de Vencimiento el detalle muestra sólo los lotes que lo cumplen, y avisa cuántos quedaron fuera; Lote y "+N" cuentan sólo esos lotes. Los demás filtros son del producto y no cambian los lotes.

Estado y Próx. venc. usan sólo lotes con unidades y siguen el mismo orden que el detalle (`byLotOrder`, `leadingLot` y `productStockStatus` en `lib/product-lots.ts`): manda el primer lote (por vencer, si no el normal que vence antes, y sólo si no queda otro, el vencido). Estado: Archivado, Sin stock, Vencido (todos los lotes vencidos), Por vencer, Stock bajo o Activo; si además hay lotes vencidos detrás del principal, debajo se lee "N lote(s) vencido(s)" en rojo. Con un filtro de Vencimiento o búsqueda por lote, Estado y Próx. venc. se calculan sólo con los lotes filtrados (con Vencidos, el estado es Vencido). Con Stock = Stock bajo el estado dice Stock bajo; Sin stock y Archivados ya muestran su estado. Los filtros que no son de stock (categoría, laboratorio, tipo, foto, código, precio automático) no cambian el estado. Próx. venc. muestra la fecha de ese primer lote, en rojo si está vencido y en ámbar si está por vencer; la fecha se muestra en UTC, igual que Inventario, para no correrse un mes.

- La búsqueda agrega laboratorio y comparación sin acentos a nombre/código.
- SISTEMA-160 (pedido del usuario): también busca por droga (principio activo), concentración y presentación, y cada palabra se busca por separado en cualquier orden: «amoxicilina savant 500» encuentra FABAMOX 500 mg comp.x 80 de Savant.
- Vencimiento filtra por existencia de lotes con cantidad positiva: vencidos, próximos 30, 60 o 90 días (sin vencidos) o sin fecha. Usa el estado de disponibilidad existente de Inventario, no un criterio alternativo; 30 y 60 días acotan por fecha los lotes que Inventario ya marca como próximos a vencer.
- SISTEMA-22: no hay ventana de filtros aparte; los filtros están en la misma barra y se aplican al elegir. SISTEMA-25: para que la barra no ocupe tres filas, debajo del buscador se ven siempre los cinco principales (Categoría, Laboratorio, Estado, Stock y Vencimiento); Tipo, Precio automático, Foto y Código de barras se despliegan con "Más filtros", que está junto a Limpiar filtros, cuenta cuántos de esos cuatro están activos y arranca abierto si alguno lo está. Desde el 02/12/2026 (SISTEMA-132, pedido del usuario) Tipo pasa a la fila principal, junto a los cinco anteriores, y Lista de precios pasa a "Más filtros" (con una lista elegida arranca abierto y la cuenta). Precio automático distingue los productos vinculados al padrón ("Se actualiza solo") de los de precio manual. Limpiar filtros vuelve a la vista inicial (búsqueda vacía, Activos, sin filtros), indica cuántos hay activos y está deshabilitado si no hay ninguno. Cambiar filtros restablece la página; Estado conserva acceso a Archivados. Estos filtros sólo consultan datos ya cargados, sin operaciones comerciales ni cambios de catálogo. Desde el 20/12/2026 (SISTEMA-178, pedido del usuario) el botón "Con oferta vigente" pasa a ser el filtro Ofertas (Todos / Con oferta vigente) y ocupa el lugar de Estado en la fila principal; Estado (Activos / Archivados) pasa a "Más filtros" y cuenta como uno de ellos. En una empresa sin el módulo Medicamentos no hay filtro Tipo, y Estado vuelve a la fila principal para no dejar el lugar vacío. Antes de los indicadores Sin stock, Stock bajo, Por vencer y Vencidos está "Productos": cuántos productos activos hay en la sucursal (sin los archivados ni los borrados de la sucursal); con Estado en Archivados pasa a decir "Archivados" y cuenta esos. Lo calcula el servidor en la misma consulta que los otros cuatro (o la PC sin conexión). Tocarlo quita los filtros de stock y vencimiento.

## Imprimir: pedido de cotización (SISTEMA-178)

Pedido del usuario (20/12/2026): imprimir productos para mandarle a las droguerías y que le coticen. En la barra de filtros, entre "Buscar por lote" y "Más filtros", está **Imprimir** (los tres botones comparten el lugar de dos columnas). Abre una ventana con:

- **Qué productos**: Sin stock, Quedando sin stock (con su mínimo para volver a pedir o menos) y Lo que estoy viendo (la búsqueda y los filtros de la pantalla), cada una con cuántos hay. Se prenden y se apagan con un clic y se suman: la lista junta las prendidas, sin repetir y por nombre (pedido del usuario: "hago un click para seleccionar y otro para deseleccionar"). La ventana abre sin ninguna; con "Agregar otro producto" se suman a mano. Lo de una opción queda marcado al prenderla; se desmarca lo que no va. Cada renglón admite una cantidad (sin cantidad, la columna sale en blanco para completar a mano). Con permiso INVENTORY_MANAGE, debajo de las opciones está "Cambiar el mínimo para volver a pedir": abre el mismo panel de Organización › Stock mínimo para esta sucursal y, al guardar, Quedando sin stock y los indicadores se vuelven a calcular.
- **La hoja**: droguería (opcional; si se escribe, va arriba como "Para"), observaciones, mostrar código de barras (no por defecto), agrupar por laboratorio (o marca) y mostrar el stock actual (no por defecto). En cada producto, "A pedir": la cantidad que se necesita.
- **Ver e imprimir** abre la vista previa A4 de siempre (imprimir o guardar como PDF).

Con conexión, los productos los trae el servidor de a 100 (`/catalog/products/buscar`), hasta 500 por pedido (unas 20 hojas); si hay más, la ventana avisa y sugiere achicar con los filtros y usar "Lo que estoy viendo". Sin conexión se toman de la PC con el mismo criterio. La hoja es la del diseño único de documentos (`docs/DOCUMENTOS.md`), reducida a pedido del usuario (20/12/2026): la farmacia y la sucursal, el número de referencia por fecha y hora (sin título grande, para que el encabezado quede chico), la tabla (#, código si se pidió, producto, presentación, laboratorio, stock si se pidió, cantidad) y los totales de productos y unidades. Sin letra, recuadros, columnas de precio ni pie. No es una orden de compra: no lleva importes ni guarda nada.

- Los filtros usan controles propios con toda la superficie clickeable, lista blanca del mismo ancho del filtro, bordes suaves, resaltado verde y marca de selección. Admiten flechas, Inicio/Fin, Enter/Espacio, búsqueda por letras, Escape, Tab y cierre al pulsar fuera; listas largas conservan desplazamiento por rueda, gesto y teclado con barra fina verde grisácea y pista suave para señalar que hay más opciones. El espacio de la barra se reserva para evitar saltos del contenido.
- Los cuatro KPI conservan sus cálculos y no cambian al filtrar el listado. Nuevo producto mantiene el mismo formulario y validaciones.
- Crear, gestionar, archivar y actualizar precios mantienen los circuitos existentes. Ninguna operación comercial ni migración nueva.

## Fotos manuales de productos

Usuarios con `CATALOG_MANAGE` pueden subir, cambiar o quitar una foto al crear o editar un producto desde cualquier dispositivo compatible. `CATALOG_READ` permite verla solo dentro de su organización. El backend revalida permisos y pertenencia del producto; no hay URLs públicas ni búsquedas automáticas de imágenes. Única excepción (SISTEMA-122): los productos sin foto cuyo código coincide con la base de medicamentos reciben una sola vez la foto de una tienda argentina, ya guardada en el catálogo externo; nunca se reemplaza ni se repone una foto quitada. Ver `EXTERNAL_PRODUCT_CATALOG.md`.

Productos muestra Foto → Producto → Código de barras. La miniatura carga cuando se acerca al área visible y permite ampliar la foto. Los productos sin foto conservan un marcador neutro.

En Productos, tocar la miniatura (también el marcador sin foto) abre una ventana con imagen ampliada, Subir/Cambiar, Quitar, Deshacer y Guardar foto. El guardado desde el listado envía exclusivamente `imageDataUrl` al PATCH existente; no reenvía precios ni campos del producto. Cancelar, Escape o clic afuera descartan la edición de la ventana; durante procesamiento/guardado se bloquea el cierre. Los errores permanecen en la ventana para reintentar.

En nuevo/editar producto, una miniatura en el encabezado de datos abre la misma ventana. Aplicar deja el cambio pendiente hasta guardar el producto; cancelar el formulario no guarda la foto. No hay controles de foto debajo de la miniatura. En Ventas se conserva exclusivamente la vista ampliada, sin edición. La vinculación se despliega inicialmente en productos nuevos y comienza cerrada al editar, con estado y fuente visibles. Nombre, código, categoría, laboratorio, precio y unidad permanecen visibles. Detalles farmacéuticos y observaciones son secciones plegables: sus campos siguen montados y conservan los valores/autocompletado al cerrarlas. Guardar y Cancelar permanecen en el pie fijo.

Se aceptan archivos originales JPG/PNG/WebP de hasta 10 MB. El navegador los decodifica, conserva proporción, aplica fondo blanco si son transparentes y exporta JPEG (800 px como objetivo, reduciendo tamaño/calidad si hace falta). Al reexportar se eliminan los metadatos originales. No se almacena el original. El backend limita a 60 KB, comprueba base64 canónico, marcadores JPEG y dimensiones máximas de 1024 × 1024; no ejecuta contenido externo ni acepta SVG o HTML. Esta comprobación de estructura no equivale a una decodificación completa del JPEG en el servidor.

`imageDataUrl` en crear/editar: ausente conserva la foto; `null` en editar la quita; cadena reemplaza la foto. Producto, imagen y auditoría se guardan en la misma transacción, de modo que un código de barras duplicado no deja una imagen guardada por separado. La lista devuelve solo fecha de actualización de la foto, nunca los bytes. `GET .../products/:productId/image` devuelve el JPEG como data URL, con autorización y `Cache-Control: private, no-store`.

La migración `20260913000000_product_images` agrega una tabla y no altera registros comerciales existentes. Las fotos viajan en los respaldos PostgreSQL actuales. Para producción: ejecutar `prisma migrate deploy`, generar el cliente Prisma y desplegar backend y frontend. No hay bucket, claves externas ni carpeta local que copiar. Los clientes deben abrir la instancia de producción para compartir las fotos; la base local de pruebas sigue siendo independiente.

Validación local: probar subir y guardar, recargar, abrir desde otra sesión autorizada, reemplazar, quitar y cancelar sin guardar. No se presume que estas pruebas de navegador hayan sido realizadas solo porque TypeScript compile.

Actualización 24/10/2026: el popup de producto ofrece carga directa de foto dentro de Datos del producto, con miniatura, reemplazo y quitar. Se prepara como borrador y viaja en el mismo guardado transaccional existente; cancelar descarta la foto pendiente. No se requiere abrir otra ventana. La consulta por código conserva sus resultados al renovar la sesión al volver a la pestaña; un nuevo código o una búsqueda explícita sí vuelve a consultar.

### Varias fotos por producto (23/12/2026, SISTEMA-184)

- Cada producto lleva hasta 8 fotos. **La primera es la principal**: la que se ve en Productos, Ventas, Inventario y las tarjetas del catálogo online.
- La misma ventana («Ver y gestionar fotos») agrega varias de una vez, las ordena con las flechas o arrastrando, hace principal a cualquiera y las quita. Al quitar la principal, la siguiente ocupa su lugar.
- En un producto nuevo las fotos se guardan con el producto. Si alguna no se pudo subir, el producto queda guardado y la pantalla lo avisa.
- En Ventas y en el catálogo online se pasan con las flechas; en el catálogo también tocando la foto o deslizando el dedo.
- La principal sigue en `ProductImage`; las demás, en `ProductoFoto` con su orden. `GET` y `PUT .../catalog/products/:productId/fotos` leen y reemplazan la lista entera (`{ fotos: [{ id } | { imageDataUrl }] }`), con `CATALOG_READ` y `CATALOG_MANAGE`. Cada foto cumple los mismos límites que antes, así que ocho nuevas entran en un pedido de 1 MB.
- `imageDataUrl` en crear y editar sigue cambiando sólo la principal.
- Código: `fotos-producto.service.ts`, `fotos-producto.controller.ts`, `lib/fotos-del-producto.ts` y `product-image.tsx`.

### Descripción del producto (26/12/2026, SISTEMA-204; en toda la gestión desde el 27/12/2026, SISTEMA-207)

- «Descripción del producto» es un texto libre de hasta 2000 caracteres. Es opcional: vacía, no se muestra nada.
- Se lee al tocar la foto, debajo de los demás datos y con los renglones como se escribieron: en Productos, Listas de precios, Ventas (la lista, el producto elegido y los de la venta), Inicio, Compras, Nueva transferencia y los pedidos de preventa. En el catálogo online la lee el cliente, así que es pública.
- Sin conexión también se ve: viene en la copia del catálogo que guarda la PC.
- Se guarda en `Product.descripcionCatalogo`. En un producto con talles o colores vale para todas las combinaciones que se crean juntas.
- No es la nota «Indicaciones de la farmacia» (`description`), que es interna y no sale en el catálogo.

## Categoría y laboratorio desde el producto

Los formularios de alta/edición de Productos (incluido el editor abierto desde Listas de precios) permiten buscar categorías y laboratorios y crear una opción sin salir del borrador. El control conserva el tamaño del campo anterior. Muestra resultados acotados y una acción explícita «+ Crear “nombre”» cuando no existe un nombre equivalente entre las opciones cargadas. Enter selecciona una coincidencia o la opción recorrida con flechas, pero nunca crea ni envía el producto por accidente. Escape descarta la búsqueda; un texto pendiente sin elegir/crear bloquea la validación del formulario.

Crear usa los endpoints existentes de la organización, con su autorización CATALOG_MANAGE y validación de servidor. Se selecciona el ID devuelto por el servidor y se agrega a las opciones locales, sin recargar el formulario ni perder nombre, precio, código o imagen. No cambia stock, precios ni referencias externas. Las sugerencias de laboratorio de la vinculación conservan el comportamiento previo hasta que se elige otra opción.

Los nombres se recortan, se colapsan espacios y se validan entre 2 y 120 caracteres. La búsqueda ignora acentos/mayúsculas; para reutilizar una opción existente se compara el nombre completo sin diferenciar mayúsculas ni espacios redundantes. La unicidad persistida sigue siendo la del servidor por organización y nombre; no se altera el tratamiento de opciones archivadas.

El alta de una categoría/laboratorio se confirma al pulsar Crear y es independiente del guardado del producto: permanece disponible aunque después se cancele el producto. Mientras se crea, se evita el doble envío y se bloquea guardar/cerrar el producto. Ante error se conserva el borrador y se muestra el mensaje junto al campo. Sin cambios de esquema, migraciones, permisos ni endpoints.

Verificación local (10/10/2026): 350 pruebas web aprobadas, lint, tipos y build correctos; persiste el aviso no bloqueante de tamaño del bundle. Edge headless con el componente/CSS reales y altas simuladas verificó selección, creación explícita, IDs devueltos, bloqueo durante la espera, error/reintento, validación de texto sin confirmar y conservación de otros campos. Inspección visual en `.cache/catalog-inline-options.png`; página temporal retirada. No se crearon registros reales ni se hizo una prueba autenticada de punta a punta. No publicado en producción.

## Precios de productos vinculados

Productos ofrece un desplegable junto al botón Buscar para elegir Medicamentos (la base propia y el padrón oficial; predeterminado), AlfaBeta o FEB (SISTEMA-170). Precios de Remedios se quitó como opción en SISTEMA-165: sus fichas están en la base propia. Lo elegido en FEB se vincula a su ficha de la base, con el precio de la base, que es el que se actualiza todos los días; si el de FEB difiere, se muestra al lado. Lo que FEB publica y no se sabe qué ficha es no se ofrece ahí (sí en el buscador de Inicio). Lo elegido en AlfaBeta también se vincula a su ficha de la base si la tenemos (mismo nombre, presentación, laboratorio y droga; `fichaDeAlfaBeta`, SISTEMA-176); si no, queda vinculado a AlfaBeta. Al editar, se selecciona la fuente del vínculo guardado. La búsqueda de la tabla sigue filtrando el catálogo propio. En el formulario se elige un medicamento y su presentación exacta; se guarda la fuente del resultado seleccionado, no la del selector de búsqueda, junto con nombre y presentación en los campos existentes. Cambiar de fuente para explorar no modifica el vínculo hasta elegir un resultado y guardar. No requiere migraciones. Vincular no cambia el nombre de un producto ya existente ni borra su código de barras cuando la fuente no lo informa. El padrón completa principio activo y otros datos cuando están disponibles. Desde el 02/11/2026 (SISTEMA-19) elegir una referencia carga todos los datos que informa la fuente: si el código de barras está vacío se copia el EAN de la referencia (también desde la búsqueda por nombre) y se asigna la categoría Medicamentos (o Medicamento, sin distinguir tildes ni mayúsculas). Ese código no se vuelve a consultar mientras se escribe, porque ya corresponde a la ficha vinculada. Elegir una referencia de la lista reemplaza todo el medicamento: si la fuente informa un EAN, reemplaza el código cargado (copiado, escaneado o escrito) y, si era distinto, avisa ambos códigos para cotejar el envase. Si la nueva referencia no informa EAN, se borra sólo el código copiado de la anterior. Los datos que traía la anterior y la nueva no informa (precio, principio activo, forma, concentración, receta) se limpian. El padrón público no informa POTENCIA: la concentración se toma de la dosis escrita en la presentación o el nombre ("500 mg", "100 mg/5 ml", "4%"), nunca del tamaño del envase ("x 30 g"); si no figura, queda vacía. La búsqueda se ejecuta sola 600 ms después de dejar de escribir (mínimo 3 caracteres) y al cambiar de fuente; Buscar y Enter siguen consultando en el momento. El conector de AlfaBeta aporta nombre, laboratorio, presentación y precio, sin inventar campos ausentes. No se mezclan automáticamente las fuentes.

Cuando Es medicamento está activado o el producto ya está identificado como medicinal, la consulta por código utiliza únicamente el buscador medicinal; no llama al catálogo externo no medicinal. En modo automático sin tipo conocido, se consulta el catálogo no medicinal para clasificar el código y, si no hay coincidencia, el padrón medicinal.

La tarea de la API corre a las 09:00 y 17:00 de Argentina (12:00 y 20:00 UTC). Requiere la API encendida; no es un cron del sistema operativo. Si estaba apagada o se reinició a esa hora, hace la corrida perdida un minuto después de arrancar (SISTEMA-138). El botón de actualización usa el mismo servicio.

## Buscador del formulario de producto — SISTEMA-21

- **Un solo buscador arriba ("Buscar producto")**, siempre visible, para nombre o código (escrito o escaneado con el lector). Con 13 o 14 dígitos busca solo; 8 o 12, con Enter. Debajo explica dónde busca: por código, catálogo propio + padrón oficial + catálogo de perfumería; por nombre, catálogo propio + la fuente elegida en el selector.
- **El campo Código de barras de Datos del producto es sólo el dato guardado**: se corrige a mano y nunca busca ni cambia de producto.
- **Resultados en un desplegable** que no empuja el formulario: primero "En tu catálogo" y después la fuente externa. Elegir cualquier resultado cierra todo el desplegable.
- **Código o producto propio:** se abre para modificarlo con sus datos (y, si es medicamento vinculado, se precarga la presentación del padrón). **Resultado externo:** empieza un producto nuevo limpio (foto incluida), sin avisos de reemplazo. Sólo al editar un producto abierto desde la lista, elegir otra referencia cambia su vinculación y avisa si cambia el código.
- **Envase importado:** si el código no aparece y es medicamento, "¿Es importado? Asociarlo a un medicamento nacional" muestra el panel `importado → nacional` y se busca el nacional por nombre o código. Si el nacional ya está en el catálogo se abre ese producto con el código como "pendiente" en Códigos equivalentes y se guarda con "Guardar y asociar código"; si no, se crea con los dos códigos al guardar. Nada se asocia sin apretar el botón.
- **Códigos equivalentes en productos nuevos:** se cargan como pendientes y se envían con el alta en la misma transacción.
- Los campos del formulario usan `!text-sm` porque la regla global `input { font: inherit }` de `index.css` pisa las utilidades de tamaño de Tailwind.

## Copia local del padrón y actualización para todas las farmacias — SISTEMA-21

Desde SISTEMA-26 la corrida toma los precios de la base de medicamentos y Remedios y AlfaBeta se leen por link guardado; lo de abajo sigue vigente para lo que no está en esa base. Ver `MEDICINE_CATALOG.md`.

Antes cada producto vinculado de cada farmacia buscaba su precio por nombre en el padrón, en serie y sin caché (hasta ~588 consultas por corrida con 155 productos). Ahora:

- **Una sola descarga por corrida para todo el sistema.** La corrida de las 09:00 y 17:00 baja el padrón completo (`%%%`, ~16.000 presentaciones vigentes, ~16 MB) y reemplaza la copia local `MedicineReferenceSnapshot`, compartida por todas las organizaciones porque es información pública. Medido en local: 155 productos en ~10 s, de los cuales ~8 s son la descarga.
- **AlfaBeta** (Precios de Remedios ya no se consulta, SISTEMA-165) no se puede descargar completo: se busca una vez por medicamento distinto en toda la corrida (aunque lo tengan muchas farmacias), de a 2 búsquedas simultáneas, y el resultado se guarda en la copia local.
- **Botón de una farmacia:** aplica la copia local sin descargar el padrón. Para las otras fuentes usa lo guardado y sólo sale a internet si ese medicamento nunca se consultó.
- **Búsqueda y escaneo** del formulario consultan la copia local mientras tenga menos de 36 horas: responden sin internet y siguen funcionando con el padrón caído. Sin copia reciente vuelven a la fuente externa.
- **Protección:** si el padrón no responde se conserva la copia anterior; si devuelve menos del 60 % de las filas de la copia vigente se aborta la corrida sin tocar copia ni precios.
- **Aplicación en la base (SISTEMA-138).** Muchos productos apuntan al mismo remedio: se busca el PVP una vez por vínculo distinto (fuente, nombre, presentación y código) y PostgreSQL lo cruza con los productos de todas las farmacias (`catalog/propagar-precios.ts`). Sólo se escriben los que cambian, en tandas de 500 productos de una misma farmacia, cada una en su transacción con auditoría y registro de la corrida. Una tanda que falla se repite y, si sigue fallando, se parte hasta aislar el producto: los demás se actualizan igual. Nunca se arma una consulta con la lista de productos: Prisma admite 32.767 valores por consulta y, pasado ese total entre todas las farmacias, la corrida anterior fallaba entera.
- **A los que no cambian no se les escribe nada**: con muchas farmacias era lo que más tardaba y, al tocar `updatedAt`, cada PC volvía a bajar esos productos dos veces por día. La última revisión queda una sola vez en `PriceRefreshRun`; `externalReferenceCheckedAt` es la del último cambio o vinculación del producto.
- **Reintentos:** si el padrón no responde o falla la base, la corrida programada se repite a los 15 minutos, dos veces, y después cada hora hasta el próximo horario (SISTEMA-165). Mientras tanto siguen los precios anteriores.
- **Una corrida global a la vez**, aunque haya varias instancias de la API (índice único parcial sobre `PriceRefreshRun` en estado RUNNING). Una corrida colgada más de 45 minutos se cierra como FAILED.
- **Registro:** cada corrida queda en `PriceRefreshRun` (disparador, estado, filas descargadas, revisados, cambiados, errores) y cada precio cambiado en `PriceRefreshChange` con el antes y el después. La auditoría de cada cambio incluye el `runId`.

### Comando de servidor

Se corre en el VPS (o en local) con la API compilada:

```
pnpm --filter @gestion/api precios estado            # últimas 10 corridas y si hay pausa
pnpm --filter @gestion/api precios sincronizar       # descarga y aplica a todas las farmacias ya
pnpm --filter @gestion/api precios deshacer <idCorrida>
pnpm --filter @gestion/api precios pausar | reanudar
```

- **Deshacer** restaura precio de venta y referencia de cada producto que cambió esa corrida, salvo los modificados después (a mano o por otra corrida): esos se informan y no se tocan. Si la fuente sigue mal, conviene pausar antes de deshacer para que la próxima corrida no lo vuelva a aplicar.
- **Pausar** sigue descargando el padrón (la búsqueda queda al día) pero no cambia precios hasta reanudar. Se guarda en `PlatformSetting`.
- El rol de administrador de plataforma (para hacer esto desde una pantalla) queda para otra tarea.

Antes solo se actualizaba la referencia. Ahora también se reemplaza el importe de la lista «Precio general» para productos activos vendidos por caja. Se aplican aumentos y bajas, sin margen. Las demás listas y las ventas, deudas y costos históricos se conservan. No se convierten precios de caja a blíster/unidad.

Los vínculos anteriores mantienen su proveedor; no se reasignan automáticamente a AlfaBeta. Para cambiarlo, buscar la presentación en el formulario y guardar. AlfaBeta se resuelve por nombre exacto único y presentación exacta única, no por proximidad; si no hay coincidencia segura se conserva el precio. No se recorre todo el catálogo externo: se consultan los productos vinculados, reutilizando la caché existente. El conector público depende del formato del proveedor; no sustituye un acceso comercial acordado.

Las peticiones externas ocurren antes de la transacción. Dentro de ella se bloquea el producto, se comprueba que siga activo y con el mismo vínculo y se actualizan referencia, precio y auditoría juntos. Sin precio válido o ante fallo de consulta se conserva el importe y se registra una advertencia. El contador de actualizados incluye cambios de referencia o precio de venta; la fecha de revisión solo se avanza ante una referencia válida.

Implementación local: requiere desplegar frontend y backend para aplicarse en producción.

## Errores al guardar productos

Crear o editar un producto comprueba la disponibilidad del código de barras, conservando su unicidad existente. El código del propio producto no es un conflicto. Un duplicado responde HTTP 409 con el código y, solo dentro de la misma organización, el nombre del producto que lo tiene. Se controlan también colisiones concurrentes de la restricción única de código; otros errores no se reinterpretan como duplicados.

El formulario muestra el error en un diálogo modal nativo con estilo teal/ámbar, título y descripción accesibles. Permite cerrar con Escape, la cruz o «Volver al formulario», conserva los campos y devuelve el foco. No descarta ni guarda automáticamente datos y no permite reutilizar un código ocupado. No se modifica el esquema ni se eliminan productos para resolver conflictos.

## Categorías y laboratorios

La migración `20261016030000_expand_category_appearance` amplía las restricciones sin modificar selecciones guardadas: 23 iconos explícitos más Automático y 15 colores más Automático. Incluye bebés, termómetro, curaciones, inyectables, control médico, botiquín, salud bucal, ojos, oídos, gotas, manicura, protección solar, natural, nutrición y preparados. La grilla de iconos tiene altura limitada y scroll fino; la paleta y las acciones permanecen debajo sin alargar la ventana por cada icono nuevo.

Icono y color se eligen en el mismo diálogo con vista previa. Seleccionar opciones no guarda: Aplicar confirma ambos; Cancelar o Escape descartan. Al crear, Aplicar sólo prepara el formulario y Crear categoría persiste ambos. Colores permitidos: automático, turquesa, azul, violeta, rosa, ámbar, verde y gris. La migración aditiva `20261016020000_category_colors` guarda Category.color con valor inicial auto. La API valida la paleta y registra icono/color juntos en la transacción de actualización; clientes antiguos que omiten color lo conservan.

La pantalla presenta dos paneles con creación, búsqueda local, edición y baja mediante las confirmaciones existentes. Los contadores vienen de PostgreSQL y cuentan todos los productos asociados del catálogo organizacional (incluidos archivados), no el stock ni sólo la sucursal elegida. No se muestran fechas de actualización de precios ni alertas inventadas.

Las categorías permiten elegir un icono al crear y cambiarlo desde el botón Icono de cada fila. La opción Automático conserva la referencia según el nombre. La selección explícita se guarda en PostgreSQL y se comparte entre equipos; no cambia identificadores ni reglas comerciales. Los laboratorios sin logo muestran iniciales y un acceso para subirlo.

La migración `20261016010000_category_icons` agrega Category.icon con valor inicial auto y restricción de opciones válidas. Crear admite icon; PATCH `categories/:itemId/icon` exige CATALOG_MANAGE y categoría activa de la organización, y registra cambio y auditoría en una transacción serializable. El selector gráfico usa un diálogo para no quedar recortado por el scroll del listado.

Las claves React de Categorías, Listas de precios y Organización son distintas incluso para la misma organización: compartirlas provocaba duplicación de paneles y pérdida de la edición al reconciliar. Los campos capturan el valor del evento antes de actualizar estado. Los errores de carga muestran Reintentar y no quedan como Cargando indefinido.

Los identificadores de iconos se exportan directamente desde la entrada de contracts. Este paquete expone TypeScript fuente y un reexport de valores con ruta relativa sin extensión fallaba al arrancar Node, aunque los tests transformados y TypeScript pasaran. La prueba category-icons-runtime arranca un proceso Node independiente para cubrir ese caso. Verificar también health y recuperación de sesión con el servidor iniciado.

Pulsar la miniatura de laboratorio abre el editor de fotos existente: elegir JPG/PNG/WebP, vista previa, reemplazar, quitar, deshacer, cancelar y guardar. Reutiliza la optimización a JPEG, máximo 60 KB y 1024 px por lado, y la validación de estructura del backend descrita en PRODUCTS.md. No se buscan logos externos ni se almacenan en localStorage.

GET/PATCH/DELETE `organizations/:organizationId/catalog/laboratories/:itemId/logo` requieren autenticación, pertenencia a organización y laboratorio activo. Lectura exige CATALOG_READ; guardar y quitar, CATALOG_MANAGE. Lectura privada sin caché; el listado sólo devuelve logoUpdatedAt, no bytes. Guardado y auditoría son una transacción serializable. No modifica nombres, precios, productos ni stock. No se guardan bytes en auditorías.

La migración aditiva `20261016000000_laboratory_logos` agrega logo (BYTEA nullable, con límite en base) y logoUpdatedAt. Las imágenes quedan compartidas entre equipos de la organización y dentro de sus respaldos PostgreSQL. Antes de desplegar el nuevo backend se debe aplicar la migración y regenerar Prisma. No ejecutar migraciones productivas desde el frontend.

## Categorías y laboratorios

Cada fila permite editar el nombre o eliminar mediante un diálogo de confirmación. Los errores se muestran dentro del diálogo y no descartan lo escrito. Las operaciones requieren `CATALOG_MANAGE` y verifican organización e identificador en el backend.

Eliminar es una baja lógica (`active=false`), sin borrar registros. Se bloquea si hay productos asociados, incluso inactivos; antes debe cambiarse su clasificación. Renombrar conserva el identificador y los vínculos. Los cambios y su auditoría se escriben en una transacción serializable. Los nombres duplicados se informan como conflicto y no se fusionan registros.

Las categorías iniciales solo se crean si la organización aún no tiene ninguna, incluyendo las archivadas en esta comprobación. No se recrean ni se reactivan automáticamente al entrar a Productos después de renombrarlas o eliminarlas. Los registros archivados conservan la reserva de su nombre dentro del mismo nivel.

Categorías y Laboratorios se administran en pestañas independientes. Categorías muestra un árbol desplegable; el botón + de cada fila prepara una nueva subcategoría. Crear dentro de permite elegir cualquier nivel y Editar categoría permite cambiar su superior, excluyendo la propia rama. Los selectores muestran la ruta completa para distinguir nombres iguales. Buscar encuentra descendientes aunque su rama esté cerrada. Las categorías existentes permanecen como raíces hasta reorganizarlas explícitamente; no se reasignan productos automáticamente. Confirmar una referencia externa ya no crea categorías: sólo reutiliza una coincidencia única existente. Cada categoría muestra sus productos sumando los de todas sus subcategorías (SISTEMA-83): si "falopa" no tiene productos propios y su subcategoría "test" tiene 1, las dos dicen 1; un producto nuevo directo en "falopa" la lleva a 2 y "test" sigue en 1. El total se calcula en la web con los conteos de la lista ya cargada, así que funciona igual sin conexión. Al elegir una categoría en Crear dentro de, el título pasa a "Nueva subcategoría" con la ruta de la madre.

No requiere migraciones. Implementado en local, sin alterar datos de producción.

## Códigos internos y etiquetas

Acceso: Productos → Nuevo/Editar producto → **Códigos y etiquetas**, arriba del formulario, con el mismo popup. Si el producto tiene código de barras se elige entre **De barras** e **Interno** (SISTEMA-214): la etiqueta sale con el mismo diseño; abre con el interno si ya tiene uno y si no con el de barras. Consultar/reimprimir exige CATALOG_READ; generar exige CATALOG_MANAGE. Desde SISTEMA-164 (18/12/2026, pedido del usuario), generar muestra el código en el momento y permite imprimir las etiquetas antes de guardar, con el nombre y la unidad del formulario. Ese código es una propuesta: no se escribe nada en la base hasta guardar el producto. Cerrar sólo el popup lo conserva (se ve en el botón); cancelar el formulario o «Descartar código» lo elimina, y la ventana avisa que las etiquetas ya impresas no sirven. Los códigos ya guardados se reimprimen y no se eliminan al cancelar una edición; para esos, guardar primero los cambios de nombre/unidad. Sin conexión no se puede ver antes: queda pedido y se crea al guardar.

La API ofrece GET `organizations/:organizationId/catalog/products/:productId/internal-barcode` para consultar. POST `organizations/:organizationId/catalog/internal-barcode/propuesta` (CATALOG_MANAGE) devuelve `{ productId, code }` sin escribir: en un alta propone también el id del producto, porque el código sale de él, y el alta lo recibe en `productId` (sólo vale con `generateInternalBarcode`; un id ya usado da 409). Se retiró el POST que guardaba el código por separado: alta y edición reciben `generateInternalBarcode` opcional y generan dentro de su transacción, bajo bloqueo del producto, verificando pertenencia y actividad. Reutilizan el código existente o agregan un ProductBarcode secundario y auditoría PRODUCT_INTERNAL_BARCODE_CREATED. El identificador es estable (hash SHA-256 acotado, prefijo privado SG); una colisión con otro producto revierte el guardado completo, nunca se reasigna. La restricción única de base protege carreras. No requiere migraciones, no reemplaza el código principal ni convierte unidades de stock.

El editor carga exclusivamente el código principal en su campo editable para no sobrescribir accidentalmente un código interno secundario. Ventas e Inventario ya buscan en todos los códigos del producto.

## Códigos equivalentes (envases importados) — SISTEMA-20

Las droguerías a veces entregan un medicamento importado idéntico al nacional pero con otro EAN, que el padrón nacional no conoce. Ese EAN se guarda como código equivalente (`kind = EQUIVALENT`) del producto nacional: al escanearlo en Ventas, Inventario, Transferencias o Distribución se usa el mismo producto, con su stock, lotes y precio.

- Nuevo producto: si el código escaneado no se encuentra, el botón "Es importado: asociarlo a un medicamento nacional" lo reserva como equivalente, vacía el código principal y abre Vincular medicamento. Al elegir el nacional se copia su EAN como principal y, al guardar, el producto se crea con el equivalente en la misma transacción. Si el nacional ya está en el catálogo, se ofrece "Asociar el código a ese producto" y no se crea un duplicado.
- Editar producto: la lista "Códigos equivalentes (envases importados)" agrega y quita códigos al instante, sin esperar Guardar.
- API: `POST organizations/:organizationId/catalog/products/:productId/equivalent-barcodes` (`{ code }`) y `DELETE .../equivalent-barcodes/:code`; el alta acepta `equivalentBarcodes` (hasta 10). Requiere CATALOG_MANAGE, bloquea el producto, valida GTIN y audita PRODUCT_EQUIVALENT_BARCODE_ADDED/REMOVED. Quitar sólo afecta equivalentes, nunca el principal ni el SG.
- Un código identifica un solo producto dentro de la organización (otra organización puede usarlo). Un GTIN cuenta igual con o sin ceros a la izquierda. Si el código ya pertenece a otro producto se rechaza indicando cuál.

JsBarcode genera las barras localmente sin servicios externos: Code 128 para los internos y EAN-13, EAN-8 o UPC-A para los de los envases (SISTEMA-214). Vista previa e impresión HTML/SVG aislada en iframe, textos escapados, de 1 a 210 copias. Tamaño, datos y forma salen del diseño de la empresa (ver «Configurar la etiqueta»); arranca con una hoja completa. No corresponde a una plantilla comercial de papel autoadhesivo. El código interno no es EAN/GTIN ni reemplaza identificación sanitaria.

Imprimir al 100%, sin ajustar escala y sin encabezados/pies del navegador. Probar primero una etiqueta con el lector real. Las pruebas automáticas verifican generación estable, reutilización, permisos, aislamiento, colisión, escape HTML, Code 128 y paginado. La impresión física y lectura óptica requieren validación en el equipo del usuario. No se despliega producción automáticamente.

## Ficha del medicamento (SISTEMA-108)

En el editor de un medicamento, debajo de Detalles farmacéuticos, la tarjeta
"Ficha del medicamento" muestra **para qué sirve**, **cada cuánto se suele tomar**,
vía y principio activo (`GET catalog/medicine-references/ficha?q=&codigos=&principioActivo=`,
permiso `CATALOG_READ`). Se consulta sola al abrir un producto guardado.

- **Guía por principio activo** (`MedicineActiveGuide`, compartida): una fila por
  principio activo del padrón (unas 2.100). Acción terapéutica y vía son las más
  frecuentes entre sus presentaciones vigentes. Uso y dosis habitual de adultos
  salen de `apps/api/src/catalog/guias-dosis.data.ts`: un resumen orientativo
  generado con IA (`dosageSource = "ia"`). En pantalla no se muestra una leyenda de la fuente (pedido del usuario). Los oncológicos
  y de especialista dicen que la dosis la indica el médico.
- Cada medicamento de la base guarda el principio activo del padrón en
  `MedicineCatalogItem.guideKey`, vinculado por CLAVE o, si viene de otra fuente,
  por código. La guía se busca primero por ese vínculo (el `activeIngredient` de
  otras fuentes puede estar mal o abreviado distinto: Alikal figuraba como sulfato
  de magnesio), después por el principio activo del producto y por último por el
  texto de la base. Sin guía, se consulta el padrón en vivo.
- Se carga con `pnpm --filter @gestion/api catalogo-medicamentos guias` y se
  refresca sola en cada corrida del padrón (09:00 y 17:00). Para sumar o corregir
  dosis se edita el archivo de datos y se vuelve a correr el comando.
- Cobertura (18/11/2026): los 2.122 principios activos del padrón tienen uso y
  dosis, repartidos en `guias-dosis.data.ts` y `guias-dosis-2.data.ts` a
  `guias-dosis-8.data.ts`. Toda dosis se expresa con intervalo ("cada 8 h"; semanal,
  mensual o anual en días; "dosis única"), y un test lo obliga. Oncológicos y de
  especialista dan el intervalo y aclaran que la dosis la indica el especialista.
- Si no hay coincidencia por código ni principio activo, se busca el nombre exacto
  del producto en la base de medicamentos (solo si todas las coincidencias dan el
  mismo principio activo).
- **Ficha publicada de la marca (SISTEMA-123)**: si el medicamento está vinculado a
  su ficha de [PR Vademécum Argentina](https://ar.prvademecum.com) (`MedicineMonograph`,
  compartida), la tarjeta muestra el prospecto de esa marca: indicaciones, modo de
  uso (título "Cómo se usa (prospecto)", incluye la dosis de chicos), composición y
  el enlace a la fuente. La vía sale del modo de uso cuando lo dice sin dudas. La
  guía por principio activo queda para lo que no tiene ficha. Ver
  `MEDICINE_CATALOG.md`, "Fichas de PR Vademécum".
- La guía elige de su texto la parte de la forma del producto, también en "para qué
  sirve" ("Colirio: ojo seco. Crema o polvo: adhesivo dental."), y la forma se aclara
  con el nombre ("EVACARE CREMA VAGINAL"). "Sprays/Aerosoles" del padrón es para
  inhalar sólo si la presentación lo dice (inhal., dosis); si no, uso externo.
- "Buscar prospecto" abre una búsqueda web (el padrón no publica el link), e
  "Indicaciones de la farmacia" (campo `description` del producto) es una nota libre
  de cada farmacia.

## Equivalentes y productos relacionados (SISTEMA-108)

`GET organizations/:org/branches/:branch/catalog/equivalentes` (permiso
`CATALOG_READ` y acceso a la sucursal) devuelve, desde la base de medicamentos:

- **Equivalentes**: misma droga del padrón (`guideKey`), misma forma, misma dosis
  **conocida en los dos** y misma liberación (SISTEMA-123). En uso externo, además, el
  mismo tipo: gel, crema, pomada, loción… ("VOLTAREN EMULGEL" no equivale a una crema
  ni a "VOLTAREN 12HS EMULGEL"). "12 HS", "RETARD", "LP", "lib.prol." marcan
  liberación prolongada, y un comprimido efervescente, masticable, dispersable o
  sublingual no equivale a uno común.
  - Dosis: de la presentación o el nombre, con todos los componentes ("320/25 mg"
    ≠ "160/25 mg"), en mg o mg/ml para comparar ("1 g" = "1000 mg", "2%" =
    "100 mg/5 ml", "5 g/100 g" = "5%"), pegada al texto ("50mgcomp", "Ped.250 mg"),
    sin unidad al principio ("500 comp.") o como número del nombre ("SINDOL 600",
    "AMLODICORD 5"; nunca el envase: "x20", "4 x 4").
  - Si al elegido le falta la dosis, se toma de otras presentaciones con el mismo
    nombre **y la misma forma**, cuando todas dicen lo mismo.
  - Sin la dosis de los dos no hay equivalencia: desde el 23/11/2026 no se dan por
    iguales dos presentaciones sin dosis ni quedan "para confirmar" (pedido del
    usuario: no tiene que marcar nada a mano). La dosis que falta en el padrón sale
    de la composición de la ficha de la marca (PR Vademécum o AlfaBeta).
  - Si la dosis sale sólo del número del nombre (sin unidad), un "FORTE", "PLUS",
    "DUO", "PED." o proporción "14:1" en un solo nombre marca otra potencia.
- **Otros con la misma droga**: otra concentración, forma o liberación, o sin la
  concentración publicada para comparar; sin "Mejor $/u" ni porcentaje.
- Fórmulas abiertas ("+asoc.", multivitamínicos, minerales): no hay equivalentes,
  solo **Productos relacionados**. Categorías que no son una droga (cosméticos,
  accesorios, protectores solares, alimentos, fórmulas infantiles): sin alternativas.
- Marcas sin dosis en el padrón: si alguna farmacia la tiene cargada, `pnpm --filter
@gestion/api catalogo-medicamentos dosis-marcas` toma la dosis de la composición de
  la ficha de AlfaBeta (mismo nombre exacto y misma forma; si no, nada) y la guarda en
  `doseText`. Las equivalencias la usan como si estuviera escrita.
- Orden: por precio por unidad, como Previta. Stock: vendible de la sucursal (sin
  lotes vencidos), igual que en Ventas.

El medicamento se identifica por sus códigos; si no, por nombre y presentación
(comparada sin espacios ni puntos, para AlfaBeta) o por la droga de ese nombre. El
principio activo del padrón manda sobre el cargado en el producto. Cada fila marca si
la farmacia ya tiene el producto (precio de "Precio general" y stock de la sucursal).
Precio por unidad: "comp. x 20" → 20; "a. x 25 x 2 ml" → 25 ampollas; jarabes y cremas no se cuentan. Hasta 30 por grupo.

### Medicamentos cargados sólo por el nombre (SISTEMA-221, 28/12/2026)

Lo que se crea desde una factura sin coincidir con la base («DICLOFENAC 100 MG X 15 CAPS- VENT 3») quedaba como
producto común, sin prospecto ni equivalencias. Ahora se lee del nombre (`medicamento-por-nombre.ts`):

- **Al crearlo**, si nadie dijo qué es, entra como medicamento con droga, dosis, forma, categoría Medicamentos e IVA
  de medicamento. Lo decide el servidor, así que vale en los tres caminos de Compras (varios juntos, a mano con precio y
  «Nuevo producto»), aunque se guarde rápido o sin conexión: la ficha manda si es medicamento sólo cuando se eligió. Si
  ya viene marcado y falta la droga, se completa.
- **En la ficha**, al cargarlo a mano o al editarlo (`GET catalog/medicine-references/por-nombre`), se marca y se
  completa lo vacío. No se guarda hasta tocar Guardar. Si alguien lo desmarcó antes, no se lo vuelve a marcar.
- **Prospecto y equivalencias** usan la droga del nombre si el producto no la tiene.

Se lee de dos maneras, en este orden:

1. **Por la droga** (`medicamento-por-nombre.ts`): empieza por una droga de la base y trae la dosis con su unidad.
2. **Contra la base** (`medicamento-de-la-base.ts`): por la marca («TAFIROL 500 X 30 COMP»), sin la unidad («ENALAPRIL
   10 X 30»), sin la dosis («LORATADINA JARABE»), con la droga cortada («LEVOTIROX 100»), muy cortada si la dosis lo confirma
   («AMOXI 500», «DICLO 100 MG»), con dos drogas, con el laboratorio o la forma adelante, o con el laboratorio cortado
   al final («-SAVA»). Todo lo que coincide tiene que ser la misma droga, y no puede sobrar ninguna palabra
   que no sea el laboratorio o la presentación.

La base también trae leches, cosméticos, suplementos y accesorios: sólo cuenta lo que por su condición de venta y su
acción terapéutica es un remedio. Un nombre solo, sin dosis, cantidad ni forma, no alcanza. Una marca con receta que la
base trae sin droga, o una variante de una marca que es toda de remedios («ACTRON PLUS 600»), se marca como medicamento
con la droga vacía. Al editar, el IVA guardado no cambia. En un comercio sin
Medicamentos no hace nada.

**Ajustes de SISTEMA-222.** Las listas de lo que no es remedio se comparaban por pedazos de palabra y dejaban afuera
remedios: «glucemia» sacaba a todos los hipoglucemiantes (metformina, insulinas), «fibra» al ciprofibrato, «glicerina» a
la nitroglicerina. Al sumar una palabra ahí, buscar qué acciones y drogas de la base la contienen. Además, en «MAGNUS 50
COMP X 20» el 50 es la dosis y el 20 la cantidad, y «ROSUVASTATINA CALCIO» es la sal.

**Cómo medirlo:** contra todo lo de venta con receta de la base, sin filtrarlo con las mismas reglas que se prueban (la
primera medición lo hacía y no vio los antidiabéticos). El 28/12/2026, de 34.237 nombres escritos de cuatro formas
reconoció el 97 %; de lo que falta, más de la mitad son leches, nutrición, suplementos y cremas con receta, que no se
marcan a propósito. No encontró ninguna droga cambiada por otra, y no marcó ninguno de los 1.018 productos comunes de test y
producción.

### Medicamentos cargados a mano (SISTEMA-128)

Un genérico cargado sin código de la base (por ejemplo "Ketorolac" de Microsules
o dos "Omeprazol" de distintos laboratorios) también tiene ficha y alternativas:

- **Droga escrita en castellano**: `principio-activo.ts` compara lo cargado con
  las claves del padrón sin tildes ni mayúsculas, sin la vocal final
  ("ketorolaco" = "ketorolac", "atorvastatina" = "atorvastatin"), sin "ácido"
  ("ácido clavulánico" = "clavulanico,ac."), con abreviaturas del padrón
  ("hidroclorot."), combinaciones con "+" en cualquier orden y sinónimos
  (metamizol = dipirona, acetaminofeno = paracetamol, aspirina = AAS, sulfato
  ferroso = hierro). Las sales (sódico, potásico, clorhidrato, maleato…) no
  cambian la droga, pero dos sales distintas sólo quedan como relacionados.
  `ClavesDrogaService` guarda el índice de claves una hora. Lo usan la ficha
  (guía por principio activo) y las equivalencias.
- **Productos propios sin código del padrón**: entran con su precio y stock si
  tienen la misma droga (mismas reglas de forma y dosis). La forma se compara por
  categoría ("Comprimido" = "Comprimidos/Pastillas/Tabletas/Grageas") y la
  cantidad escrita a mano ("15 comprimidos") cuenta unidades, no es la dosis. El
  producto consultado (`productoId`) nunca aparece como alternativa de sí mismo.

Dónde se ve: Ventas (una pastilla junto al nombre del producto elegido, solo si hay
alternativas; abre un panel y permite elegir uno propio con stock, sin cambiar la
caja del producto), Productos (debajo de la Ficha del medicamento) e Inicio (botón
"Ver equivalentes" al desplegar un medicamento; consulta solo al pedirlo).

En Ventas, junto a esa pastilla, "Prospecto" abre la Ficha (para qué sirve, cada
cuánto se toma, vía, condición de venta), las indicaciones de la farmacia y el link
para buscar el prospecto completo; se consulta al abrirla. El cuadro del producto
mantiene a la vista el último agregado (con "N en la venta") hasta que se elija
otro, se escriba una búsqueda o se limpie (Limpiar, o Esc sin nada elegido). Tocar
el nombre de un producto del carrito, o elegir un equivalente, pone ese producto en el
buscador (con sus otras presentaciones, la elegida marcada) y en el cuadro; Enter con
la búsqueda vacía nunca vuelve a agregar el último solo.

Jarabes, gotas y suspensiones: la Ficha muestra la concentración ("50 mg/ml") y pasa
la toma de adultos a ml ("500 mg-1 g" → "10-20 ml por toma"). La concentración sale
del campo Concentración del producto, de la base (`doseText` "50 mg/ml" leído de
AlfaBeta) o del nombre ("IBUPIRAC 2%"); si no se conoce, no se calcula. Con fichas
de AlfaBeta que describen varias formas, cada presentación toma solo la parte de su
forma ("Solución oral (gotas): Cada 100 ml…" → 500 mg/ml para las gotas); "5.000 mg"
se lee como cinco mil.

Dosis según la forma (`dosis-por-forma.ts`): la guía es por principio activo, pero
cada presentación muestra solo la parte de su forma. La forma sale del padrón por
código o del producto (con la presentación aclarando "crema vag.", "spray nasal",
"colirio", sobres). La dosis puede tener partes con etiqueta ("Inyectable: …",
"Gel: …", "Colirio: …", "Óvulo: …", "Supositorio: …"); la parte sin etiqueta vale
para la vía del padrón (oral → comprimidos, jarabes, pastillas). Si no hay parte
para esa forma (ampolla con dosis oral, gel con dosis de comprimidos), la Ficha
dice "La dosis de esta presentación está en el prospecto" y la vía pasa a ser la de
la forma. Las etiquetas que son indicaciones ("Candidiasis vaginal:", "Niños:") no
cortan. Una marca combinada por el nombre (COMPUESTO, COMPOSITUM, DUO, PLUS) con la
guía de una sola droga tampoco muestra dosis. Las dosis por forma de los
inyectables, colirios, geles, óvulos y supositorios más comunes se verificaron
contra la ficha técnica oficial (CIMA) de esa forma.

Dosis para chicos (`dosis-pediatricas.ts`): en jarabes, gotas y suspensiones de
dipirona, paracetamol, ibuprofeno, amoxicilina, cefalexina, cefadroxilo,
cefuroxima, cefixima, azitromicina, claritromicina, eritromicina, metoclopramida y
domperidona, la Ficha muestra los mg/kg de la ficha oficial pediátrica y calcula con
el peso los ml por toma (con la concentración de la presentación), con los topes por
toma y por día. Desde 40 kg remite a la dosis de adultos. Sin concentración muestra
los mg y pide cargarla. Las combinaciones ("400/57 mg/5 ml") no se pasan a ml.

La dosis de la Ficha es la habitual de adultos; en presentaciones líquidas o
pediátricas (jarabe, gotas, suspensión, "PED.") se avisa que en niños va según el
peso. La Ficha muestra la acción terapéutica de la presentación
(`MedicineCatalogItem.therapeuticAction`, por CLAVE del padrón) cuando se conoce:
Aspirinetas → antiagregante plaquetario.

## Forma farmacéutica con un solo nombre (SISTEMA-156)

Forma farmacéutica sigue siendo texto libre, pero la API la guarda siempre con
el mismo nombre, venga de la carga a mano, de la factura de compra o de otra
pantalla: `comp`, `COMPR.` o `Comprimido` quedan `Comprimidos`; `cap`, `caps` o
`capsula` quedan `Cápsulas`; lo mismo con tabletas, grageas, ampollas,
inyectable, óvulos, supositorios, sobres, jarabe, suspensión, gotas, colirio,
inhalador, crema, gel y pomada (`catalog/forma-farmaceutica.ts`). Lo que no
reconoce, incluidas las formas del padrón (`Cápsulas/Softgels`), se guarda como
vino. Los productos ya guardados no se modificaron: se ordenan al editarlos.

## Imprimir: cotización o etiquetas (SISTEMA-184, 22/12/2026)

**Imprimir**, en Productos, pregunta primero qué se imprime. Es igual para todas las empresas.

La lista de cotización se filtra desde la misma ventana por **categoría** (incluye las de adentro) y, con
el módulo Medicamentos, por **Todos / Medicamentos / No medic.** El filtro arranca con el de la pantalla,
vale para Sin stock, Quedando sin stock y Lo que estoy viendo, y cambia sus cantidades. Lo agregado a mano
queda.

- **Lista de cotización**: el pedido de siempre.
- **Etiquetas**: de varios productos juntas en hojas A4. Lista los productos activos que ya tienen el código
  elegido; se eligen todos o algunos, y cuántas etiquetas de cada uno. No genera códigos nuevos.
- **Código** (SISTEMA-214, 27/12/2026, pedido del usuario): **De barras**, el del envase
  (`products/buscar?codigo=package`), o **Interno** (`codigo=internal`). Los dos usan el mismo diseño. Arranca en De barras y recuerda el último mientras no se cierra la sesión. Al pasar de uno al otro quedan los mismos productos
  elegidos, con sus cantidades; la ventana avisa cuántos no tienen ese código y no salen. Del envase se usa el principal, nunca un equivalente.
- Los del envase salen con sus barras de siempre (EAN-13, EAN-8 o UPC-A) si el dígito verificador está bien; con
  otro largo, letras o el dígito mal, en Code 128. Un código con tildes o eñe no se puede dibujar y no se lista. Si un
  código es largo y sus barras quedan de menos de 0,25 mm, la ventana avisa.
- Con más de 2.000 productos se muestran los primeros por nombre y lo que se escribe se busca en todo el catálogo.
- **Con stock** (SISTEMA-205): switch, apagado al abrir. Prendido, se listan, se eligen y se imprimen sólo los que
  tienen unidades en la sucursal, con el mismo criterio que el filtro Con stock de Productos. Lo elegido sin stock no
  se imprime mientras esté prendido y vuelve al apagarlo.
- **Categoría** (SISTEMA-208, 26/12/2026, pedido del usuario): filtra los productos por categoría, con las de
  adentro, y arranca con la de la pantalla. Sólo cambia lo que se ve: lo elegido en una categoría queda al pasar a
  otra y se imprime todo junto; el contador avisa cuántos hay elegidos fuera de la lista. Si hay más de 2.000 con código, los
  de la categoría se piden aparte para que no falte ninguno.
- Tamaños: Chica (80 por hoja, la que viene elegida), Mediana (44) y Grande (21). La chica es el límite: su barra
  más fina mide 0,25 mm, y más angosta muchos lectores no la leen. Hay que imprimir al 100 %.
- Hasta 2.000 etiquetas por vez. Sin conexión usa el catálogo guardado en la PC.

### Configurar la etiqueta (SISTEMA-208, 26/12/2026)

Pedido del usuario: que la etiqueta sea totalmente personalizable. **Configurar etiqueta**, arriba en
Imprimir etiquetas, abre el diseño con vista previa. Es uno por empresa, igual en todas las PC y para todos los rubros.

- **Qué lleva**: logo, nombre de la empresa, nombre del producto, presentación, marca, código de barras, número del
  código, precio y un texto propio (60 letras). Cada uno se prende o apaga, se sube o baja, y lleva su tamaño de
  letra (50 a 300 %; en barras y logo, el alto), negrita y alineación. Dos en «medio renglón» seguidos van uno al
  lado del otro. El nombre ocupa de 1 a 4 renglones.
- **Precio**: el general del producto al momento de imprimir. Si no tiene, la etiqueta sale sin él y la ventana avisa
  cuántos son. **Dónde va** lo pone de un clic arriba, bajo el nombre, junto al número o abajo. Los centavos se ven si el precio los tiene; en los redondos se elige. Una etiqueta ya impresa no
  cambia cuando cambia el precio.
- **Medida y estilo**: Chica, Mediana, Grande o **A medida** (ancho, alto, margen y separación en mm, para planchas
  autoadhesivas A4), borde y tipo de letra. El tamaño guardado es el que viene elegido.
- El **logo** es el del Comprobante A4 y, si no tiene uno propio, el de los tickets y la cabecera.
- **Diseños listos**: doce, dibujados en chico con el producto y el color de la empresa. Hay rectos (Clásica, la de
  siempre; Con precio; Completa), con puntas redondeadas (Encabezado, Góndola) y con otra forma (Hoja, Cápsula,
  Cupón, Colgante, Óvalo, Redonda, Sello). Después se cambia lo que se quiera.
- **Con tu logo**: seis diseños más que lo llevan (Marca, Vidriera, Vale, Boutique, Medalla, Insignia).
- **Logo y nombre de tu empresa**: separados, juntos en el mismo renglón o el logo arriba del nombre. Juntos se mueven y
  se destacan como un solo dato; al logo se le saca el blanco de afuera (`lib/logo-sin-fondo.ts`);
  si son letras sueltas, sobre un color va en un recuadro blanco para que se vea.
- **Forma y color**: ocho formas. Si con la forma elegida las barras quedarían muy finas, toma la medida de esa forma.
  El color va en lo destacado y en la línea; la letra de encima sale blanca o negra, la que se lea.
- **Destacar** un dato: letra de color, franja de lado a lado o pastilla. Las barras van siempre en negro sobre blanco.
- **Franja de oferta**: arriba, abajo o cruzada en una esquina, con el texto y el color que se elijan. **Nunca sale
  sola** ni mira las ofertas cargadas (pedido del usuario): se pone a mano, en productos con oferta o sin ella. Al
  imprimir hay un interruptor para todas y un botón en cada producto. Cruzada va por encima de los datos (así lo prefirió el usuario);
  «Correr los datos» les hace lugar. Avisa si tapa el precio, el número o las barras.
- El **precio y el número nunca se cortan**: si no entran, se achica su letra (cortado, un precio se lee como otro).
  Los demás textos se achican hasta un 35 % antes de cortarse con puntos.
- La vista previa avisa si con un nombre largo no entra todo, si las barras quedan de menos de 0,25 mm o si no hay
  código de barras. Son avisos: no impiden guardar. No se guarda una etiqueta vacía ni una que no entra en la A4.
- API: `GET organizations/:organizationId/label-template` (CATALOG_READ) devuelve `{ plantilla }`, null si nadie la
  cambió; `PATCH` (CATALOG_MANAGE) la guarda entera y audita `LABEL_TEMPLATE_UPDATED`. Tipos y límites en
  `packages/contracts` (`etiquetas.ts`); el dibujo en `apps/web/src/lib/barcode-labels.ts` y las formas en
  `formas-de-etiqueta.ts`.
- El popup **Códigos y etiquetas** de la ficha de un producto usa este mismo diseño (pedido del usuario del 26/12/2026),
  con su interruptor de franja de oferta. Con el código ya guardado salen el precio y los datos guardados; antes de
  guardar, los del formulario. Hasta tener el diseño no deja imprimir.
