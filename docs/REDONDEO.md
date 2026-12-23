# Redondeo de precios (SISTEMA-184, 22/12/2026)

**Organización › Redondeo.** Cada empresa define cómo se redondean sus precios **al vender en Ventas**. El
precio del producto queda siempre exacto: con Perfumería de $ 100 en $ 100, un producto de $ 7.560 se cobra
$ 7.600 y su ficha sigue en $ 7.560. Apagar o borrar la regla vuelve a venderlo a $ 7.560.

## La regla

- **Se aplica a**: categorías (con sus subcategorías), laboratorios, productos elegidos o todo el catálogo.
  Cada categoría, laboratorio o producto está en una sola regla, y hay una sola para todo el catálogo.
- **Cuál manda**: la más puntual. Producto, laboratorio, categoría (la más cercana hacia arriba) y todo el
  catálogo. Es el mismo orden que el stock mínimo. Una regla apagada no cuenta.
- **Qué hace**: redondear, o ser una **excepción** que deja el precio exacto (un producto de Perfumería que
  no se redondea).
- **Cómo redondea**: de a cuánto ($ 10, $ 100, otro importe), hacia dónde (al más cercano, siempre para
  arriba, siempre para abajo; la mitad sube) y con qué terminación (justo, $ 10 menos = $ 7.590, $ 1 menos =
  $ 7.599). Admite hasta 8 tramos por precio: por ejemplo, hasta $ 1.000 de a $ 10 y más caros de a $ 100.
- **Medicamentos con PVP** (vinculados a una referencia): por defecto **no se redondean**. Se puede pedir que
  sí los fraccionados (blíster, unidad) o todos. La actualización de las 09:00 y 17:00 guarda el PVP exacto.
- **Listas**: todas, o sólo el Precio general.

## Dónde se ve

Sólo en **Ventas**: la búsqueda, el carrito, el cobro y su comprobante, con o sin conexión. Productos, Listas de
precios, Inventario, Inicio, las etiquetas, el catálogo online y preventa muestran el precio exacto; un pedido
se entrega a su precio acordado.

- Un precio que daría $ 0 queda como está (un caramelo de $ 30 con redondeo de $ 100 al más cercano).
- No redondea el total de la venta. Los descuentos y las ofertas se calculan sobre el precio redondeado.
- Si una regla cambia con Ventas abierta en otra PC, se actualiza al volver a la ventana. Si igual llega un
  precio viejo, la API no cobra y pide revisar los importes.
- Una venta sin conexión respeta lo cobrado; si no coincide con las reglas de hoy, queda para revisar.

## Técnica

- `apps/api/src/catalog/reglas-redondeo.ts`: la cuenta y qué regla manda. `SalesService` la aplica al registrar
  la venta, salvo en pedidos con precio acordado (`precioAcordado`).
- `reglas-redondeo.service.ts` y `.controller.ts`: `organizations/:id/catalog/reglas-redondeo` (leer, crear,
  editar, borrar) y `/para-ventas` (las activas, con las subcategorías resueltas). Leer pide `CATALOG_READ`; lo
  demás, `CATALOG_PRICE`.
- Web: `lib/redondeo.ts` hace la misma cuenta y `lib/productos-de-venta.ts` la aplica a los precios de Ventas.
  Si cambia una, cambiar la otra. La copia local de la PC guarda `/para-ventas` para vender sin conexión.
- Al publicar, la API va antes que la web.
