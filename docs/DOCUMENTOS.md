# Documentos impresos: diseño único (SISTEMA-124, 28/11/2026)

Viene de DRO-22 del sistema de droguerías (27/11/2026). Pedido del usuario: "el
mismo estilo de remito y factura o comprobante en todos lados", y que el cliente
vea en el catálogo ("Mi cuenta") el mismo papel que se le imprime. Se combinó el
documento de la droguería con el template de la gestión (Comprobante A4,
SISTEMA-17).

**En farmacias** no hay remitos ni recibo A4 de cuenta corriente: `remito.ts`,
`remitosHtml` y `reciboA4Html` quedan en el paquete sin uso. La gestión usa
`a4DocumentHtml` (venta, factura, nota de crédito) y el catálogo, la factura y el
recibo de "Mi cuenta".

## Dónde está

`packages/documentos` (`@gestion/documentos`): funciones puras que arman HTML,
sin calcular importes (los datos llegan de la API ya calculados). Lo usan:

- **Gestión** (`apps/web`): `a4DocumentHtml` (venta, factura, notas de débito y crédito),
  `remitosA4Html` (remitos de los pedidos, con su factura de ARCA en la hoja
  siguiente), `reciboA4Html` (recibo de cobro de cuenta corriente) y
  `notaInternaA4Html` (nota de crédito interna) dibujan con el paquete. Se
  imprimen con `A4PreviewDialog`.
- **Catálogo** (`apps/catalogo`): "Mi cuenta → Ver remito / Ver factura / Ver
  recibo" muestra el mismo HTML en un marco y lo imprime o guarda como PDF desde ahí.

Cada sitio pasa su `@font-face` de Inter (el archivo viene con el sitio: anda sin
internet).

## La hoja

Una sola estructura (`hojaHtml`) para todos:

- **Encabezado**: emisor (logo de la plantilla, nombre, razón social, CUIT, IVA,
  domicilio) a la izquierda; la **letra** en un recuadro al centro (R, A, B, C o X)
  con "Documento no válido como factura" o el código de ARCA; tipo, número, fecha
  y datos fiscales del emisor a la derecha. Una franja del color de acento arriba.
- **Recuadros** "Cliente" y "Operación" (pedido, entrega, condición, sucursal,
  vendedor...).
- **Detalle**: el encabezado de la tabla se repite en cada página y un renglón no
  se corta. El remito tiene código, producto/presentación, lote, vencimiento
  (MM/AA, como en los envases), cantidad, precio, descuento e importe, agrupado en
  Éticos y O.T.C. si hay de los dos.
- **Totales** a la derecha (el total en el color de acento); a la izquierda,
  observaciones, forma de pago y saldo.
- **Fiscal**: QR de ARCA (sólo producción), CAE y su vencimiento, comprobante
  asociado. Los de homologación llevan la marca "Prueba" y el aviso de que no
  tienen validez fiscal.
- **Firmas** "Entregó" y "Recibió" (remito), **pie** de la plantilla y una leyenda
  final ("Comprobante interno · No válido como factura", "Comprobante electrónico
  autorizado por ARCA"...). Original y duplicado se marcan cuando se piden las dos.
- Anulados: marca de agua y el motivo.

En pantallas angostas (el celular de la farmacia) la hoja se acomoda en una
columna y la tabla se desplaza de costado; al imprimir siempre es A4. El corte es
**menos de 794 px**, el ancho de la hoja (SISTEMA-191): estaba en 820 y las vistas
previas, que miden 794, mostraban la versión de celular.

Al imprimir, la página no tiene margen (`@page{margin:0}`): así el navegador no
agrega su fecha, título y dirección (pedido del usuario en la droguería, DRO-25). El margen va
adentro de la hoja (10 × 12 mm, 12 mm abajo) y se repite en cada página
(`box-decoration-break: clone`), así la segunda hoja de un remito largo no arranca
pegada al borde; la franja de color de arriba también se repite. No se numera
"Hoja 1 de 2" en el papel: eso sólo se puede dibujar en el margen de la página, que
es donde el navegador pone lo suyo. El encabezado de la tabla se repite en cada
hoja y la vista previa avisa cuántas hojas A4 ocupa. Cliente y Operación van uno
al lado del otro salvo en pantallas de menos de 560 px.

## Pedido de cotización (SISTEMA-178)

Productos → Imprimir arma un **pedido de cotización** para las droguerías con la
misma hoja (`apps/web/src/lib/pedido-cotizacion.ts`), reducida: sin título (`tipo` también es opcional), sin letra
(`letra` y `leyenda` son opcionales en `hojaHtml`: sin ellas no se dibujan su
recuadro ni el pie), sin recuadros ni importes; productos y cantidades. La
hoja también admite columnas de tipo `completar` (en blanco, con guías
punteadas, para escribir a mano), hoy sin uso. Ver `docs/PRODUCTS.md`.

## Movimientos de caja (SISTEMA-211)

Caja → Imprimir usa la misma hoja (`apps/web/src/lib/caja-para-imprimir.ts`), sin letra, número, leyenda ni firmas. Ver `docs/CASH_WORKSPACE.md`. Para eso `numero` pasó a ser opcional, un recuadro puede llevar el destacado al lado del título (`enLinea`) y la vista previa acepta `filtros` al costado. En pantallas angostas la vista previa achica la hoja para que se vea entera; al imprimir sigue siendo A4.

## Plantilla

Color de acento, logo y pie de **Configuración → Comprobante A4**
(`Organization.documentTemplate` y `documentLogo`). Sólo se aceptan un color
`#rrggbb` y un JPEG en data URL; cualquier otro valor se descarta.

## Falta pasar al diseño único

Siguen con su diseño anterior (en `apps/web/src/lib/remito-a4.ts`,
`cuenta-a4.ts` y `cotizacion-pdf.ts`): cotización, lista de precios, resumen de
cuenta y composición de saldos. No son comprobantes (son listados), pero se pueden
pasar a la hoja común con el mismo encabezado.

## Corrección

El ticket fiscal marcaba "B" las facturas A (`trialTicketData` sólo distinguía C
de B). Ahora toma la letra del tipo de comprobante (1/3 = A).

## Un solo logo si no se carga otro (26/12/2026, SISTEMA-208)

Pedido del usuario: el logo cargado en Organización → Logo de la organización (el de la cabecera y los tickets) sale también en el
Comprobante A4, la cotización, los comprobantes del catálogo online y las etiquetas, sin volver a subirlo. El que se
carga en Comprobante A4 → Logo a color le gana, y «Usar el del ticket» lo saca. Lo resuelve la API en
`organizations/logo-de-documentos.ts`; `document-template` devuelve `logo` y `logoPropio`. No cambia lo guardado.
