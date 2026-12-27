# Compras y recepciones — ampliación V2

## Auditoría previa

Stack: React/TypeScript/Vite/Tailwind, NestJS REST, Prisma/PostgreSQL; monolito modular existente.

- Existe: `Purchase` y `PurchaseItem` con cantidades pedidas/recibidas y costos históricos. `POST purchases` ya admite varias líneas, pero `Purchases` en workspace-shell enviaba sólo una.
- Existe incompleto: `PurchasesService.receive` acredita ProductLot y crea InventoryMovement dentro de una transacción; calcula PARTIALLY_RECEIVED. Le faltaban bloqueo de compra, idempotencia y agrupación de recepciones.
- Falta: formulario amplio, recepción conjunta/multilote, historial por entrega, cierre explícito de saldo, metadata de comprobante y creación directa.
- Historial existente: OperationHistory usa getPurchases y filtros locales. Se conserva su consulta y se extiende la información.
- Inventario independiente conserva sus endpoints y permisos. No se reemplaza su motor ni se crean compras automáticas por ingresos manuales.

## Plan mínimo

1. Extender aditivamente el modelo sin recalcular stock histórico; respaldar la base local antes de aplicar migraciones.
2. Reutilizar creación multiartículo y acreditación transaccional; bloquear cada compra y registrar una clave por entrega.
3. Reemplazar únicamente el formulario limitado por un editor amplio y recepción conjunta revisable.
4. Probar regresión 200 unidades, entregas 100/60/40, multilote, errores atómicos, concurrencia, permisos y precios intactos.

El catálogo actual no tiene una bandera de lote/vencimiento obligatorio por tipo. Se conserva su política: lote identificado obligatorio y vencimiento opcional; no se inventan exigencias por nombre del producto. Los vencidos siguen siendo stock físico no vendible.

Las recepciones históricas no se recrean. Sus movimientos/auditorías se consultan como legado; sólo las nuevas entregas tienen cabecera y desglose propios.

## Implementación y pantallas

- Recibir una compra pendiente (02/11/2026): la acción principal del listado
  abre directamente una vista amplia dentro de Compras. El botón muestra Recibir
  o Continuar recepción según el borrador; Ver detalle y Cancelar quedan en su
  desplegable. Las compras ya recibidas o cerradas muestran sólo Ver detalle.
  La recepción de una compra directa usa la misma vista después de
  cargar sus productos. Volver a Compras conserva el borrador en la pestaña,
  que se retoma desde la misma compra. Nueva compra conserva su nombre en el
  listado; si hay una recepción en curso, pide confirmar antes de descartarla.
  La confirmación
  de salida sólo aparece al elegir Descartar borrador. Se mantienen las mismas
  validaciones, la clave de operación, el reintento y la confirmación de deuda.
  Ver detalle puede abrirse aunque haya un borrador guardado: el detalle no
  modifica ese borrador, y cerrarlo vuelve al listado sin descartarlo.
  Los tres indicadores quedan sobre el panel y usan la misma escala visual que
  los indicadores de Productos: línea superior, separadores, icono circular,
  cifra y etiqueta. Dentro, los productos y sus lotes
  se cargan en una tabla con encabezados visibles. La barra de confirmación está
  fuera del área desplazable y tiene fondo opaco. Los avisos informativos usan
  un tratamiento neutro, separado del color de las acciones.
  Cada fila muestra cantidades pedidas, ya recibidas y pendientes, además del
  avance ya confirmado. Los lotes adicionales conservan filas propias y su
  acción de agregado se presenta como texto discreto.
- Compras conserva el encabezado compacto con icono, Nueva compra e Historial, sin KPIs. El listado tiene filtros de producto/código/proveedor/referencia, estado y fechas, y paginación integrada.
- Importar archivo de droguería (02/11/2026): en Nueva compra (pedido
  pendiente o compra directa), el botón Importar archivo (a la izquierda de la
  X) lee un Excel `.xlsx` de hasta 5 MB o una factura PDF de hasta 15 MB en el
  navegador, sin subirlos al servidor. La cantidad es la pedida: lo recibido se
  registra después, en la recepción. Detecta la hoja y las columnas de código,
  producto, cantidad y costo por sus encabezados y por el contenido: cada
  droguería arma su Excel distinto, así que el código de barras tiene que ser
  una columna de 8 a 14 dígitos, el nombre una de texto y se prefiere la fila
  de encabezados que tiene productos debajo (no la cabecera de la factura).
  Si no acierta, se eligen a mano. Una revisión muestra cada fila: se asocia sola por código de barras o
  por nombre exacto de un producto activo en la sucursal; si el código de barras
  no existe en el catálogo no se adivina por nombre. Las filas ambiguas o sin
  producto se vinculan a mano buscando en el catálogo. Sólo se agregan las filas
  tildadas con cantidad entera válida; no se duplican productos ya cargados y se
  respeta el máximo de 100. Si un producto viene en varios renglones (la droguería
  puede partirlo, con el mismo código), las cantidades se suman en una sola línea
  del pedido; vincularlo o crearlo una vez alcanza a todos sus renglones (05/11/2026).
  Se conserva el costo del primer renglón que lo informa. El costo del Excel es una sugerencia editable. Importar
  no guarda la compra: el pedido se revisa y se guarda como siempre. Lógica en
  `apps/web/src/lib/purchase-excel.ts`, interfaz en `purchase-excel-import.tsx`.
- Factura PDF (02/11/2026): pensada para la compra directa, cuando la mercadería
  llega con la factura. Cada droguería ordena distinto las columnas (Monroe:
  código, descripción, cantidad…; Del Sud: cantidad, descripción, código…), así
  que no se leen por posición: se arman los renglones con el texto del PDF y se
  toman los que tienen código de barras y tres números que cumplen
  cantidad × precio unitario = importe (con hasta un centavo por unidad de
  redondeo). Ese precio unitario neto es el costo sugerido; precio público,
  descuentos y márgenes se ignoran. Un renglón con código y precios que no
  cierran la cuenta queda sin cantidad para revisarlo. Si una página no tiene
  texto (PDF escaneado) se usa el mismo OCR local de Distribución. La revisión
  es la misma del Excel, sin elegir columnas, y muestra el total de unidades
  para compararlo con la factura. La factura no trae lote ni vencimiento: se
  cargan en la recepción. Lógica en `apps/web/src/lib/purchase-invoice-pdf.ts`,
  lectura en `read-purchase-invoice-pdf.ts`.
- Crear producto desde la revisión (02/11/2026): un renglón del Excel o de la
  factura sin producto en el catálogo ofrece Crear producto. Abre el mismo
  editor de Nuevo producto encima de la revisión, como si se escaneara el
  código: busca la referencia en el padrón y, si el código ya es de otro
  producto, abre ése. El nombre de la factura queda precargado hasta que llegue
  el del padrón. Al guardar, el renglón queda vinculado y tildado; si se cierra
  sin guardar, queda como estaba.
  Desde SISTEMA-156 (14/12/2026), el costo unitario neto del renglón llena
  Costo (también en "Crear N y agregar todo"). El código va a Código de barras
  sólo si es un EAN/GTIN válido: el código interno de la droguería (ej.
  `0101418`) no se copia, y sigue sirviendo para reconocer el producto en la
  próxima factura del proveedor. Sin EAN, el nombre se lee así: el laboratorio
  que la droguería escribe al final después de un guion (`... -SAVANT.`,
  `... CAPS- VENT 3`) sale del nombre y se elige en Laboratorio (el del
  catálogo aunque esté abreviado, o sugerido si no existe). Sin guion (`... 30COMP BIOTENK`), las últimas palabras después de la presentación también salen del nombre si coinciden con un laboratorio del catálogo; con dosis o forma
  farmacéutica (`500MG`, `80COMP`, `15 CAPS`) abre con Es medicamento prendido,
  categoría Medicamentos, concentración, forma y presentación leídas del nombre (`500 mg`, `Comprimidos` para COMP, `Cápsulas` para CAPS, y `Caja x 80 comprimidos`; el principio activo no, porque el nombre puede ser una marca) y una búsqueda en el padrón por la droga para
  vincularlo. Todo queda a revisión antes de guardar (`lib/renglon-a-producto.ts`).
- El editor amplio acepta hasta 100 productos distintos. Enter sobre un código agrega el producto y devuelve el foco al buscador; repetirlo enfoca su cantidad, no duplica filas. Costos y cantidades se editan antes de guardar. Guardar pedido no acredita stock.
- Compra directa prepara productos y después cantidades/lotes. Continuar no escribe en la base; confirmar crea compra y primera recepción juntas, atómicamente.
- Recibir permite cantidades parciales, varios artículos y varios lotes con una confirmación global. La opción "máx" dentro del campo completa la cantidad del lote con lo pendiente, descontando lo cargado en los otros lotes del producto (05/11/2026). Las filas vacías/cero quedan pendientes. Se muestran pedido, recibido, pendiente y resumen de esta entrega. El escáner identifica el producto: no inventa lote ni vencimiento. El número de lote sugiere los lotes del producto en la sucursal, incluidos los agotados, y acepta uno nuevo. Con un lote existente el vencimiento se completa y queda fijo, porque la API rechaza otra fecha; para cambiarlo se corrige el lote en Inventario (05/11/2026).
- El detalle muestra cantidades originales, recibidas, pendientes, no entregadas y costos; cada nueva recepción conserva fecha, usuario, observaciones y lotes. El saldo puede cerrarse con motivo sin revertir stock recibido. No hay eliminación de documentos confirmados.
- Inventario conserva Recibir, Ajustar y Devolver. Al elegir un producto con compras pendientes ofrece abrir la compra correspondiente; no acredita nuevamente lo recibido ni convierte entradas manuales en compras. Con un proveedor elegido, Recibir también puede dejar la deuda en Cuentas por pagar (SISTEMA-211, ver `SUPPLIER_PAYABLES.md`).
- El borrador se conserva por usuario/organización/sucursal en sessionStorage de la pestaña. Se pide confirmación antes de descartarlo. No es un borrador compartido en servidor: cerrar la pestaña o borrar datos del navegador puede perder datos todavía no enviados. Desde SISTEMA-137, «Guardar borrador y salir» sí lo guarda en el servidor (ver «Borradores guardados»).
- Antes de enviar se conserva el cuerpo y la clave de operación. Ante respuesta incierta queda bloqueado para reintentar exactamente la misma solicitud, incluso tras recargar. Errores de validación permiten corregir; conflictos actualizan el saldo o verifican que la compra no fue creada antes de habilitar edición.
- **Borradores guardados (SISTEMA-137, de DRO-48 de la droguería):** «Guardar borrador y salir» de una compra en armado (pedido o compra directa antes de recibir) la guarda en el servidor (`PurchaseDraft`) y aparece en el apartado **Borradores**, arriba de la lista, con proveedor, productos, importe estimado, última modificación y cuánto falta para que venza. Se pueden tener varios (hasta 30 por usuario y sucursal); **Nueva compra empieza siempre una compra vacía** y cada borrador se sigue con Continuar o se descarta. Cada borrador es del usuario que lo guardó en esa sucursal (otro usuario no lo ve) y **vence a los 7 días de la última modificación**: se borra solo al listar, sin tarea programada. Guardar la compra lo quita, porque usa la misma clave de operación (`operationId` = `Purchase.clientOperationId`); si la compra se guardó sin conexión, el borrador se quita cuando llega al servidor. Una recepción en curso o una solicitud enviada sin respuesta se siguen conservando en la pestaña, como antes. Los borradores no son registros comerciales: no se auditan y se borran de verdad. Rutas: `GET`, `PUT /:id` y `DELETE /:id` en `.../purchases/drafts`, con `PURCHASE_MANAGE`.
- **Reconocer los productos de la factura (SISTEMA-137, de DRO-48).** Lo que el navegador no vincula solo (código de barras o nombre exacto) se manda al servidor (`POST .../purchases/reconocer`, hasta 500 renglones), que prueba en orden:
  1. **Lo aprendido**: lo que ya se vinculó a mano o se aceptó antes con ese proveedor (por código y por nombre), y después lo de cualquier proveedor de la farmacia. Se guarda en `PurchaseProductAlias` al agregar a la compra (`POST .../purchases/reconocer/aprender`).
  2. **El código propio** del producto o el de su referencia del padrón.
  3. **El padrón de medicamentos**: el código o troquel de la factura lleva a la presentación y, por sus otros códigos de barras, al producto del catálogo.
  4. **El nombre por partes**: palabras, concentraciones (mg, ml, %, UI…), cantidad (`x 20`) y forma (comp, caps, jbe, gotas…), con las abreviaturas de las facturas (`IBUPROF 400 X20 COMP`). Tienen que coincidir todas las medidas y la cantidad; todas las palabras del producto tienen que estar en la factura, y lo único que puede sobrar es el laboratorio. Si hay otro producto con una variante más precisa (`D`, `Forte`, otra concentración), o dos igual de parecidos, no se propone ninguno. Remitos y presupuestos de la droguería que ponen el laboratorio al final con un guion («OMEPRAZOL 20MG X14 CAPS -KILAB») lo toman como laboratorio, y otro laboratorio es otro producto; un número al final («-5952») es un código del proveedor y se ignora.

  Cada renglón vuelve **vinculado** (seguro), **sugerido** (la revisión pregunta «¿Es X? Aceptar», o «Aceptar N sugerencias») o **varios** (se elige a mano). Una sugerencia no se agrega ni se crea como producto nuevo hasta aceptarla. En la droguería, con su catálogo: 1.028 variantes de nombre vinculadas, 159 sugeridas y ninguna mal. Lógica en `apps/api/src/purchases/reconocer-*.ts`.

- **Reconocer con IA lo que las reglas no reconocen (SISTEMA-137, de DRO-50).** Los renglones que quedaron sin nada van a `POST .../purchases/reconocer/ia` («Buscando con IA los productos que no se reconocieron…»; la revisión ya se puede usar). El servidor vuelve a pasar las reglas, arma hasta 6 **candidatos** por renglón revisados por código (misma marca o droga, exactamente los mismos números y forma, las mismas variantes, ningún otro laboratorio) y hace un **doble control**: les pregunta a la vez a tres modelos distintos de la cadena del asistente (`GESTION_IA_*` o `CHAT_IA_*`), **sin Z.ai** (inventa candidatos o contesta todo null), y va lo que **dos eligieron igual y ninguno eligió distinto**. Lo elegido vuelve **sugerido** («Sugerido por IA: revisalo»), nunca vinculado. Sin IA configurada no propone nada. Plazo total 25 s. Lógica en `apps/api/src/purchases/reconocer-con-ia.ts`.
- **Orden de la importación con conexión (SISTEMA-194).** La PC no tiene el catálogo entero, así que al
  leer el archivo se piden primero los candidatos de la hoja; recién después va al servidor lo que quedó
  sin reconocer, y a la vez la base y la IA. Hasta que contestan, cada renglón dice «Buscando en tu
  catálogo…» y no se ofrece crearlo: ya puede existir. Cada renglón se tilda la primera vez que se
  reconoce, también si se reconoce después de abrir el archivo; si la persona lo destilda, no se vuelve a
  tildar. Los productos que llegan mientras tanto no cancelan lo que está en camino (desde la v2.0.0 se
  perdían las sugerencias de la base y de la IA, y «Buscando con IA…» no se iba). Al vincular a mano se
  busca en todo el catálogo, no sólo en lo que la pantalla ya cargó.
- **Sugerir desde la base de medicamentos lo que no está en el catálogo (SISTEMA-157).** Los renglones sin código de barras (la droguería pone su código interno, `0101418`) que no se reconocieron van, a la vez que la IA de arriba, a `POST .../purchases/reconocer/base`. El servidor busca en la base de medicamentos (`MedicineCatalogItem`) con los mismos filtros estrictos: mismos números (concentración y cantidad del envase, sin el armado «(X10BLIST)»), misma forma, mismas variantes y ningún otro laboratorio que el de la factura; por la droga sola («AMOXICILINA») sólo si la factura nombra el laboratorio («-SAVANT» → FABAMOX 500 mg comp. x 80 de Savant Generic). Un único candidato que pasó esos filtros se sugiere solo (la IA a veces no se anima con el exacto); entre varios, el que eligen dos modelos (doble control), y sin IA ninguno. «X10X10 BLISTER» (la caja de 100) no se confunde con el blíster x 10. Si la presentación no existe en la base (DICLOFENAC 100 x 15 de Vent 3), no sugiere nada. La revisión muestra «En la base: …» con el **precio de venta** (arranca en el PVP y se puede cambiar) y **Crear y vincular**; «Crear N y agregar todo» también las usa. Con el PVP, el producto queda con precio automático; con otro precio, queda como precio a mano. Si la factura dice los blísteres de la caja («80COMP (X10BLIST)» = 10 blísteres de 8), se pregunta **«¿Vender también por blíster?»** (sin tildar: si no se elige, queda sólo la caja); tildado, se crea también el blíster («blíster x 8», precio de la caja ÷ 10, con la referencia si es el PVP) y la caja queda vinculada para abrirse en él, así al recibir aparece «Abrir ya». Los renglones sin código de barras que tampoco están en la base (DICLOFENAC 100 x 15 de Vent 3) muestran un campo **Precio de venta**: con el precio escrito, «Crear N y agregar todo» los crea con el nombre de la factura, un código interno y el costo de la factura (lo demás se completa después en Productos); sin precio no se cuentan. Si después de crear quedan renglones sin producto, la revisión no se cierra: avisa cuántos faltan para vincularlos o ponerles precio. Lógica en `apps/api/src/purchases/reconocer-en-la-base.ts` y `apps/web/src/lib/purchase-bulk-products.ts`.
- **Productos ya cargados escritos distinto y armado de la caja (SISTEMA-158, 15/12/2026).** Pedido del usuario: que no se cree un producto que la farmacia ya tiene aunque la factura o el remito lo escriba distinto, y que el armado de la caja se interprete "de todas las formas posibles", nunca con un solo patrón.
  - **Lectura de nombres** (`reconocer-nombres.ts`): el armado en blísteres no es un número del producto en ninguna forma («(X10BLIST)», «X10 BLIST», «(10 BLISTERS)», «X 10 BLISTER»; «X10X10 BLISTER» sigue siendo la caja de 100); el laboratorio del final se reconoce con el guion pegado, con número o con punto («CAPS- VENT 3», «-SAVANT.»); la cantidad repetida en el nombre y la presentación del catálogo («X 80COMP» + «Caja x 80 comprimidos») cuenta una vez; más formas abreviadas (CMP, COMPR, CAPSUL, SOFTGEL, VIAL, JGA, INH, POM, CREM, PARCH, LOC, EMUL, SPR…), también en la forma farmacéutica única del catálogo (`forma-farmaceutica.ts`) y al crear desde el renglón.
  - **Genérico por droga** (`reconocer-productos.ts`, paso 4): si nada coincide por el nombre, un producto del catálogo con droga y laboratorio se reconoce por «droga + concentración + cantidad + forma» (la droga sin la sal: «diclofenac sódico» → «diclofenac»; otra sal escrita en la factura no coincide), **sólo si la factura nombra su laboratorio** y siempre como **sugerencia** que el usuario confirma. «AMOXICILINA 500MG X 80COMP -SAVANT.» propone FABAMOX 500 mg comp. x 80 de Savant; de otro laboratorio o sin laboratorio, nada.
  - **Lo de la base que ya está en el catálogo** (`reconocer/base`): antes de ofrecer «Crear y vincular», el servidor busca si algún producto activo de la farmacia ya tiene cualquiera de los códigos de barras de ese medicamento (propio o de su referencia). Si hay uno solo, la revisión lo muestra como «¿Es …?» («Ya lo tenés cargado: revisalo») en vez de crearlo. El servidor ya rechazaba crear un producto con un código de barras repetido (`product-barcode.ts`).
  - **Armado de la caja** (`armado-de-caja.ts`): 10 blísteres de 8 no es 8 de 10 aunque los dos sumen 80. (1) Reglas: el número **antes** de BLIST es **cuántos blísteres** («(X10BLIST)», «10 BL», «C/10 BLIST»); el número **después** de «BLIST X», «BLISTER DE» o «BLIST/» es **cuántas unidades trae cada uno**; los dos juntos («3 BL X 10», «10 BLISTERS DE 8», «2 BLIST/15»). (2) Si el renglón habla de blísteres y las reglas no alcanzan, la IA lo interpreta, a la vez que elige el medicamento; se pregunta a dos modelos y vale sólo lo que coinciden. (3) Todo se controla con la cuenta: blísteres × unidades = el total de la factura y el de la base; si no cierra o es ambiguo («X10X8»), no se adivina. (4) La revisión lo muestra escrito («10 blísteres de 8 · 80 en total · Leído de la factura» o «Interpretado con IA: revisalo») con **Corregir**; corregido, también tiene que dar el total.
  - **Precio del blíster:** al tildar «Vender también por blíster» se ve el precio del blíster (caja ÷ blísteres, con el mismo redondeo que la API) y se puede cambiar. Un precio mayor se guarda como **recargo por vender suelto** (en %, sigue a la caja como en «Abrir caja», `BOX_SPLIT.md`); menor que la caja ÷ blísteres no se acepta y se explica.
  - **Diseño de la revisión:** la sugerencia de la base es un recuadro propio (`sugerencia-de-la-base.tsx`) con letra y campos legibles, una acción principal («Crear y vincular») y «¿No es este? Elegir otro del catálogo · Crear distinto»; el pie usa `Boton`. El diálogo llega a 1440 px; por debajo de 1280 px cada renglón es una tarjeta y en celular los botones del pie se apilan.
  - **Una sola ventana (SISTEMA-159):** «Nueva compra» (al cargar o editar un pedido), el panel «Leyendo la factura con IA» y la revisión miden lo mismo (hasta 1680 × 780 px, con tope de 92dvh) y quedan en el mismo lugar. Mientras la revisión o la lectura están abiertas, «Nueva compra» se esconde (`data-revision-compra`) y su fondo oscuro se repite igual, así parece la misma ventana que cambia de contenido. En «Nueva compra» el pie queda siempre a la vista y la lista de productos ocupa el lugar libre. En la revisión, con pocos renglones la tabla va al medio del espacio que sobra, y el aviso de que lo leyó una IA es una etiqueta junto al título. La foto, que tarda, muestra el panel de lectura con una animación suave (sin contador de segundos).
  - **La caja y su blíster (SISTEMA-160):** al vender una caja también por blíster se crea un segundo producto (el blíster, `splitTargetProductId` de la caja) con la misma droga, laboratorio y referencia. El blíster no se le compra a la droguería: en el reconocimiento cuenta sólo por su propio código de barras, sin nombre, droga ni la referencia de la caja. Antes volvía dudoso cada renglón de esa caja («Hay varios parecidos») y «lo ya cargado» no encontraba la caja.
  - **Laboratorio en otra columna (SISTEMA-160):** si el Excel trae una columna «Laboratorio» («Lab»), se detecta sola y se suma al nombre del renglón («AMOXICILINA 500 MG X 80 COMP - savant»), salvo que el nombre ya lo diga. Sin el laboratorio, un genérico (la droga) no se atribuye a ninguna marca, porque un «diclofenac 100 x 15» puede ser de muchos laboratorios; con él, se descartan los de otros laboratorios. La búsqueda exacta por nombre del catálogo usa el nombre sin el agregado.
  - **Principio activo al crear desde el renglón (SISTEMA-160):** «Crear producto» completa también el principio activo con los medicamentos de la base que coinciden con el renglón: la primera palabra del nombre o de la droga empieza como el renglón («DICLO» es diclofenac) y tienen su concentración. Si todos son de la misma droga, ésa; si sólo comparten el comienzo, lo común («diclofenac»); con drogas distintas queda vacío. No pisa lo que ya se escribió (`drogaDeLaBase` en `lib/renglon-a-producto.ts`).
  - **Se aprende al vincular (SISTEMA-160):** lo vinculado a mano, una sugerencia aceptada o un producto creado desde el renglón se guarda en el momento (`reconocer/aprender`), no al agregar al pedido: si se cancela la revisión, la próxima factura igual lo reconoce.
  - **Sugerencia de lo ya cargado (SISTEMA-160):** el «¿Es …?» se muestra como la sugerencia de la base: un recuadro («Ya cargado: ¿es este?» o «Ya cargado, sugerido con IA») y las acciones en la columna Acciones (Aceptar, Crear distinto, Elegir otro del catálogo).
  - **Precio de venta de lo ya cargado (SISTEMA-159):** en los renglones vinculados a un producto del catálogo se muestra el precio al que se vende hoy («Precio actual»), para compararlo con el costo; en un «¿Es …?» sugerido se muestra el de ese producto («Si es el sugerido»). Es sólo de lectura: el precio se cambia desde Productos o Listas de precios.
- **Remitos con el importe de cada renglón (SISTEMA-158, 15/12/2026).** Algunos remitos de droguería (ej. Monroe Americana, columna «Valor Ref.») traen sólo la cantidad y el **importe total del renglón**, sin precio unitario. Antes no se leían. Ahora, si el PDF dice «Valor Ref.» o «Remito» y un renglón no cierra la cuenta cantidad × precio = importe, se toman los dos últimos números del renglón como cantidad e importe y el **costo unitario es importe ÷ cantidad** (redondeado al centavo: puede diferir en 1 centavo del total del remito). Las facturas comunes no cambian: manda la cuenta de tres números. En las fotos, la IA devuelve también el `importe` del renglón y, sin precio unitario, el servidor hace la misma división (`costoDeFoto` en `foto-factura.ts`; el lector de PDF, en `purchase-invoice-pdf.ts`). Un remito sin importes sigue avisando que no informa el costo.
- **Foto de la factura (SISTEMA-137, de DRO-48).** Importar archivo también acepta una foto JPG, PNG o WebP. La web la achica (las de más de 1 MB, a 1920 px) y la manda a `POST .../purchases/leer-foto?tipo=…`, que la lee con un modelo de IA que ve imágenes (`VISION_IA_*`, ver `DOCKER.md`) y devuelve código, descripción, cantidad y precio unitario neto de cada renglón (hasta 300). La foto no se guarda. Desde ahí sigue igual que una factura PDF, con el reconocimiento de arriba y un aviso de que la leyó una IA y hay que revisarla con la factura. Los modelos no se esperan uno por vez (SISTEMA-157): si el que lee no contestó en 3 s se le pide también al próximo, sin cortar al primero, y vale la primera lectura con renglones; uno saturado (503) se saltea 10 s y uno caído, un minuto. Si ninguno contestó, se vuelve a probar mientras quede plazo (28 s); si dos contestaron sin renglones, se pide otra foto. Así, con Gemini saturado, la foto sale igual en pocos segundos; conviene configurar varios (`VISION_IA_2_*` a `VISION_IA_10_*`, de servicios o cuentas distintas). En la revisión (Excel, PDF o foto) cada renglón tiene una X para quitarlo, por ejemplo una bonificación o un flete: deja de contar para las unidades, los productos a crear y el pedido, y «Volver a mostrar» lo recupera (SISTEMA-157). Sin `VISION_IA_*`, la foto avisa que no está disponible; Excel y PDF siguen leyéndose en el navegador. Necesita conexión.

## Persistencia y compatibilidad

Migración aditiva: `apps/api/prisma/migrations/20261019000000_purchase_receipts_v2/migration.sql`.

Agrega metadata de compra, cantidad no entregada y tablas PurchaseReceipt/PurchaseReceiptItem. El saldo disponible es pedido menos recibido menos no entregado. El cierre se representa con CANCELLED + closedAt/reason y se muestra como Saldo cerrado; no cambia el enum histórico.

El servicio existente PurchasesService sigue siendo el punto de acreditación de ProductLot y de InventoryMovement. Cada entrega bloquea la compra y valida el saldo dentro de la transacción; compra directa, líneas, lotes, movimientos y auditoría se confirman juntos. Las claves de operación son únicas por organización/sucursal y su hash impide reutilizarlas con otro contenido. Bloqueos adicionales ordenados serializan los lotes entre compras concurrentes; los lotes existentes conservan costo y vencimiento, rechazando un vencimiento incompatible. El costo de cada nueva recepción queda registrado por separado.

Compras sin conexión (SISTEMA-69): `POST purchases/offline` y `purchases/offline/firmada` reciben un pedido, una compra directa o una recepción hecha sin internet, con su hora real, y reusan las mismas claves de operación, así no se duplican. Una recepción puede referirse al pedido por su `clientOperationId` y a cada renglón por su producto. Ver OFFLINE.md.

Se conservan POST purchases y POST purchases/:id/receipts. Clientes antiguos sin clave de operación siguen siendo compatibles, pero no tienen garantía de deduplicación entre reenvíos independientes. La interfaz nueva siempre envía una clave. Los endpoints nuevos son GET purchases/:id, POST purchases/direct, POST purchases/:id/receipts/batch y POST purchases/:id/close-balance. No se cambian ventas, caja, cuenta corriente, listas de precios ni stock por crear un pedido.

## Despliegue y respaldo

1. Antes de migrar, respaldar y ensayar restauración en una base separada. Para la instalación local se agregó `scripts/backup-local-purchases.ps1`, restringido a localhost/gestion_dev. El respaldo se guarda fuera del repositorio, en `%LOCALAPPDATA%/FarmaciaJuncos/RespaldosLocales`, con ACL privada.
2. En esta intervención se generó `compras-v2-20261019-160238.dump` antes de aplicar la migración local. Se verificó su índice con pg_restore --list; no se ensayó su restauración completa.
3. Generar Prisma, ejecutar prisma migrate deploy con el entorno del destino, desplegar API y web compatibles y comprobar salud. La migración ya fue aplicada sólo a la base local, sin reinsertar movimientos históricos. No se desplegó a producción.
4. No editar ni revertir destructivamente la migración aplicada. Si falla la versión, suspender nuevas recepciones y corregir hacia adelante. Una versión anterior no conoce saldos cerrados; no debe habilitarse para escritura indiscriminadamente. Restaurar un respaldo sólo mediante un procedimiento coordinado que preserve las operaciones posteriores; no usarlo como rollback automático.

## Pruebas y alcance

`apps/api/test/purchase-receipts.integration.spec.ts` usa un esquema PostgreSQL aleatorio y datos sintéticos, ejecuta todas las migraciones y elimina únicamente ese esquema de prueba. Cubre 50 líneas sin stock, regresión +200, entregas 100/60/40, multilote, validación, rollback de un conflicto tardío, doble envío, dos conexiones concurrentes, cierre de saldo, compra directa/reintento, permisos/sucursal, costos y precios intactos, lotes vencidos e historial legado.

`apps/web/src/lib/purchases.test.ts` cubre validaciones, centavos, límite conjunto de lotes y saldo cerrado. Prueba de navegador con fetch simulado: 50 códigos, continuación sin POST, lote/vencimiento sin autocompletar, doble clic, interrupción, recarga y repetición idéntica. Las capturas locales están en `.cache/purchase-editor-1366.png` y `.cache/purchase-receive-1366.png`. No se hicieron compras de prueba sobre existencias comerciales reales ni se probó un lector físico: se simularon sus teclas.

El historial anterior puede no contener nombre humano o vencimiento original por movimiento; se muestran los datos disponibles, sin fabricar cabeceras retrospectivas. Tampoco se agregó una política nueva de vencimiento obligatorio por tipo de producto.

## Guía breve para el empleado

1. **Pedido:** Compras → Nueva compra → proveedor → agregar productos por nombre/código → completar cantidades y costos → Guardar pedido.
   Si la droguería mandó un Excel: Importar archivo → revisar las filas, vincular las que no encontró → Agregar al pedido → revisar y Guardar pedido.
2. **Entrega parcial:** abrir la compra → Recibir mercadería → completar sólo lo recibido, con sus lotes y vencimientos → revisar el resumen → Confirmar recepción.
3. **Entrega posterior:** abrir la misma compra pendiente y repetir; el saldo se actualiza por artículo.
4. **Llegó sin pedido previo:** Nueva compra → Compra directa → cargar productos → Continuar a recepción → confirmar lo que llegó.
   Si vino con la factura PDF: Importar archivo → elegir el PDF → controlar las unidades con la factura y vincular lo que no encontró → Agregar al pedido → Continuar a recepción → lotes y vencimientos → confirmar.
5. **No llegará el resto:** detalle → cerrar saldo → escribir motivo → confirmar. Lo ya recibido permanece en inventario.
6. **Se cortó la conexión:** volver a Continuar borrador y Reintentar misma solicitud; no crear otra compra para el mismo envío incierto.

## Futuro, no implementado automáticamente

Importación de formatos distintos de `.xlsx`, PDF y fotos (por ejemplo `.xls` o CSV), envío de pedidos, trazabilidad oficial ANMAT/serialización, pagos complejos de proveedores y cuarentena sofisticada quedan fuera de esta ampliación.

## Verificación final — 20/10/2026

- Prettier aplicado y comprobado sobre los archivos modificados (sin reformatear archivos ajenos).
- `pnpm lint`, `pnpm typecheck`, `pnpm test` y `pnpm build`: correctos. Tests: 439 API, 517 web y 18 del circuito de impresión. Build conserva advertencia de chunks mayores a 500 KB; no impide compilar.
- `prisma migrate status`: 54 migraciones, base local actualizada. Salud API/base: ok.
- Prueba visual y funcional en Edge headless a 1366×768 con datos simulados: correcta; archivos temporales de la web retirados al terminar. Las capturas se conservan en `.cache`.
- No verificado: restauración integral del respaldo, despliegue productivo ni lector de códigos físico. No se cargaron compras sintéticas sobre existencias comerciales.

- **Costo más alto (SISTEMA-161):** al recibir, si el costo de un producto que no toma el PVP es mayor al último de la sucursal, el precio no cambia: queda en **Para revisar** de Listas de precios y en la campanita, para mantener el margen, dejar el precio o cargarlo a mano. Ver BUSINESS_RULES.md. Lógica en `apps/api/src/catalog/precios-para-revisar.ts`.

- **Productos sin lote o sin vencimiento (SISTEMA-183):** en Recibir mercadería, lo que el producto no lleva aparece como «Sin lote» o «No lleva» y no se carga. Sin lote pero con fecha, «Otro vencimiento» agrega una fila. Sin lote, entran al lote interno de su costo y vencimiento (`apps/api/src/inventory/lote-interno.ts`).
