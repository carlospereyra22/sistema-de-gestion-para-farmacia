# Talles y colores (SISTEMA-184, 22/12/2026)

Ropa y calzado en empresas que no venden medicamentos (pañaleras, comercios). Un **modelo** («Body manga larga»)
agrupa sus **combinaciones** de talle y color.

## La regla

- Cada combinación es un **producto común**, con su stock, su precio y su código. Por eso ventas, compras,
  inventario, transferencias, etiquetas, ofertas y reportes funcionan igual que con cualquier producto.
- El nombre lo arma el sistema: `Body manga larga · Talle 3-6 meses · Rosa`. Así el ticket, la compra y el
  reporte dicen talle y color. No se cambia suelto: se cambia en el modelo y pasa a todas.
- El mismo diseño en otro color es otro **color**. Si cambia el diseño, la tela o la estampa es **otro modelo**.
- Lleva talle, color o los dos. Hasta 120 combinaciones por modelo y ninguna repetida (sin mirar mayúsculas).
- No llevan lote ni vencimiento y nunca son medicamento.
- Se cargan siempre en una pañalera o un comercio, y en una farmacia sólo con el módulo Medicamentos apagado
  (SISTEMA-192). La API lo controla.

## Cargar

**Productos › Nuevo producto › «Tiene talles o colores».** Nombre, categoría, marca y foto se cargan una vez. Se
tocan los talles y colores y aparecen:

- **Stock inicial**: una grilla con las unidades de cada combinación. **Se crean sólo las que tienen stock** (27/12/2026,
  SISTEMA-209, pedido del usuario: antes se creaban todas salvo las que se sacaban, y la cruz pasaba desapercibida). La
  cruz borra la cantidad. Las que entren después se suman desde «Talles y colores». Vale también al sumar talles o
  colores a un modelo. Quien no tiene permiso de Inventario no carga unidades: se crean las marcadas y la cruz las saca.
- **Precio, fotos y códigos**: un renglón por combinación con su código interno, su código de barras, costo, margen y
  precio. La fila **«Todas»** completa a las demás (se ven en gris); la que cuesta o vale distinto se escribe en su
  renglón y, si se borra, vuelve a la de todas. Escribir el margen calcula el precio. El IVA es uno para el modelo.

«Precio y venta» y «Se vende por» no se muestran: el precio va en la tabla y una prenda se vende por unidad.
Prender el interruptor no borra el código ni el stock ya escritos: si se apaga, vuelven.

- Se guarda todo o nada: si un código ya es de otro producto, no se crea ninguna.
- Las unidades entran como un ingreso de Inventario, sin proveedor, con el costo del producto. Piden permiso de
  Inventario.
- El código interno se crea solo y se ve antes de guardar; queda ese mismo. Sirve para imprimir etiquetas en A4. La
  que tiene código de barras usa ése.
- **Fotos**: las del modelo valen para todas las combinaciones. Tocando la miniatura de un renglón se le ponen las
  suyas (hasta 8, la primera es la principal). Las propias se suben apenas se guarda el modelo; si alguna no sube, se
  avisa y se carga desde Productos.
- Necesita conexión. Desde Compras no se ofrece, porque el renglón espera un solo producto.

**«Talles y colores»** (ícono de remera en Productos, o dentro de la ficha de una combinación): cambia nombre,
categoría y marca de todas, precio y código de cada una, y suma talles o colores. Lo nuevo copia los datos del
modelo y la foto de su color. Las unidades de lo que ya existe se cargan en Inventario.

Un talle o color eliminado se puede volver a cargar aunque se haya vendido (28/12/2026, SISTEMA-220; antes decía que ya
estaba en el modelo). Entra como producto nuevo, con su código. El anterior deja el modelo y conserva nombre, ventas y
movimientos. Si se eliminó sólo en una sucursal, sigue siendo la misma combinación.

## Vender

En **Ventas** el modelo ocupa un renglón, con el stock de todas sus combinaciones. Enter, doble clic o «Elegir
talle» abre la grilla: cada casillero dice cuántas quedan y tocarlo lo lleva a la venta. Con el teclado, flechas y
Enter.

- Si no todas valen lo mismo, el renglón dice «Según talle».
- Buscando «body rosa 3-6» aparece esa combinación, sin pasar por la grilla. El código de barras también va
  directo.
- Sin conexión funciona igual, con lo que tiene la PC.

En Productos, Inventario, Compras y el catálogo online cada combinación es un renglón.

## Técnica

- `ProductoModelo` y `Product.modeloId`, `talle` y `color` (migración `20261222170000_talles_y_colores`).
- `apps/api/src/catalog/modelos.ts` (reglas), `modelos.service.ts` y `modelos.controller.ts`:
  `organizations/:id/catalog/modelos` (POST), `/:modeloId` (GET, PUT). Crear y editar piden `CATALOG_MANAGE`;
  cambiar precios, `CATALOG_PRICE`; unidades, `INVENTORY_MANAGE`.
- `POST catalog/modelos/codigos` propone los códigos internos sin escribir nada. El código sale del id del producto,
  así que al guardar cada combinación manda ese id.
- Cada combinación puede llevar `priceMinor` y `costMinor`; sin ellos toma los del modelo. El costo propio pide
  `COST_READ`.
- El id del modelo lo propone la PC y se guarda una huella del alta: reintentar no carga dos veces.
- `GET catalog/products/buscar?agrupar=modelo` devuelve un renglón por modelo y sus totales en `grupos`. Una
  empresa sin modelos busca como siempre.
- Web: `lib/modelos.ts`, `lib/modelos-api.ts`, `talles-y-colores.tsx` (grilla de carga), `modelo-dialog.tsx`
  (edición) y `sale-modelo.tsx` (Ventas).
- Tests: `modelos.spec.ts`, `modelos.integration.spec.ts`, `modelos.test.ts`, `talles-y-colores.test.tsx`.
