# Rendimiento con catálogos e historiales grandes (SISTEMA-74)

Problema reportado (10/11/2026): con dos sucursales abiertas el sistema se
enlentecía, Compras tardaba mucho y sin conexión todo se volvía cada vez más
lento al navegar. Las farmacias pueden tener 60.000 productos o más (medicamentos
y productos propios sin datos en internet), así que se midió con ese volumen.

## Cómo medir

```powershell
# Esquema aislado en gestion_dev; se borra al terminar. Tarda ~2 minutos.
$env:RENDIMIENTO = "1"
pnpm --filter @gestion/api exec jest --runInBand test/rendimiento-catalogo
```

Siembra 60.000 productos, 2 sucursales, 20.000 lotes por sucursal con sus
movimientos, 3.000 compras de 30 renglones, 3.000 deudas (la mitad pagadas) y
3.000 clientes con 20 movimientos de cuenta corriente. Se ajusta con
`RENDIMIENTO_PRODUCTOS`, `RENDIMIENTO_LOTES`, `RENDIMIENTO_COMPRAS`,
`RENDIMIENTO_DEUDAS` y `RENDIMIENTO_CLIENTES`. `test/catalogo-grande` (siempre
corre, 9.000 productos) protege el listado del catálogo.

## Lo que se encontró y qué se cambió

| Problema                                                                                                                                         | Efecto                                                             | Cambio                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| El listado de productos cargaba códigos de barras como relación de dos columnas (SISTEMA-20)                                                     | Se caía entre 6.000 y 8.000 productos (PostgreSQL: límite de pila) | Cada relación en su propia consulta por organización (`catalog.service.ts`)                                              |
| Precios efectivos y base de medicamentos con un `IN` por producto                                                                                | Se caían pasados ~32.000                                           | Consultas por lista o por tabla, sin lista de ids                                                                        |
| La campanita pedía catálogo y stock completos cada minuto y al volver el foco, en cada PC                                                        | Con 60k productos, ~46 MB por minuto por PC                        | Usa el catálogo y el stock que ya tiene el shell                                                                         |
| El shell pedía el catálogo dos veces por actualización                                                                                           | El doble de carga                                                  | El de la organización sólo en Productos, Listas de precios y Transferencias; tras sincronizar se actualiza sólo el stock |
| Catálogo entero en cada actualización (2 s, 46 MB) y > 8 MB no entraba en la copia sin conexión                                                  | Lento y sin catálogo sin conexión                                  | Catálogo por partes (abajo)                                                                                              |
| Compras recorría el catálogo por cada renglón de cada compra en cada redibujo; varias pantallas buscaban productos con `find` dentro de listados | Pantallas trabadas                                                 | Índice por id (`lib/indice-productos.ts`) y textos de búsqueda armados una vez                                           |
| Productos: con filtro de vencimiento o de lote recorría todos los lotes por producto                                                             | ~1.200 millones de comparaciones por redibujo                      | Lotes indexados por producto                                                                                             |
| Sin conexión, cada pantalla intentaba salir a la red antes de usar la copia, sin tiempo máximo                                                   | Pedidos colgados que se acumulaban: cada pantalla más lenta        | Sin conexión conocida va directo a la copia; con conexión, 30 s máximo por pedido                                        |
| La bandeja de la PC se leía clave por clave desde ~20 lugares                                                                                    | Más lenta cuanto más se trabajaba sin conexión                     | Una sola lectura y en memoria hasta que cambie                                                                           |
| Opciones de Cuentas por pagar traían todos los renglones de todas las compras                                                                    | 3,6 s                                                              | Suma en SQL: 0,05 s                                                                                                      |
| Compras e historial de Inventario traían todo el historial                                                                                       | 24 MB y 18 MB, cada vez más                                        | Por defecto, últimos 90 días (Compras: más todos los pedidos abiertos); con fechas, ese rango                            |
| JSON sin comprimir                                                                                                                               | Descargas grandes                                                  | `gzip` en nginx para JSON, salvo `/auth/` (BREACH)                                                                       |

## Catálogo por partes

El catálogo se divide en 256 partes por los dos primeros caracteres del id del
producto. `GET catalog/products/versiones` devuelve la versión de cada parte (un
hash del contenido de productos, códigos, precio general, estado en la sucursal
y foto) y, si cambió, el diccionario de categorías y laboratorios.
`GET catalog/products/partes?partes=0a,1f,...` (hasta 32) devuelve esos
productos. La PC (`lib/catalogo-local.ts`) guarda cada parte en IndexedDB, bajo
el usuario, y sólo vuelve a pedir las que cambiaron. Con 60.000 productos:

| Pedido                                           | Tiempo | Tamaño  |
| ------------------------------------------------ | ------ | ------- |
| Catálogo completo (antes, en cada actualización) | ~2 s   | 46 MB   |
| Versiones (cada actualización)                   | ~0,2 s | 10 KB   |
| 32 partes (la primera vez se piden 8 de estas)   | ~0,4 s | ~6 MB   |
| Una parte después de editar un producto          | —      | ~180 KB |

Sin conexión el catálogo se arma con las partes guardadas. Si la API todavía no
tiene estas rutas (la web se publica aparte), la web pide el catálogo completo
como antes. `GET catalog/products` se conserva.

## Stock por partes (SISTEMA-77)

Igual que el catálogo: 256 partes por los dos primeros caracteres del id del
producto de cada lote (`GET inventory/stock/versiones` y
`GET inventory/stock/partes?partes=...`). La versión de cada parte resume los
lotes con stock (cantidad, vencimiento, número, costo, exhibidores), el nombre
del producto, las cargas y devoluciones por proveedor de cada lote (de ahí sale
de quién son las unidades), los proveedores de la organización y si quien pide
ve costos. La PC guarda las partes (`lib/copia-por-partes.ts`, el mismo módulo
que el catálogo) y lo que depende del día (vencido o por vencer) lo calcula al
armar. Con 20.000 lotes: stock entero 0,9 s y 10 MB; versiones 0,12 s y 10 KB;
32 partes 0,24 s y 1,25 MB.

## Prueba de carga (SISTEMA-77)

`test/rendimiento-catalogo` (con `RENDIMIENTO=1`) simula 10 PCs de dos
sucursales actualizando a la vez, 5 vueltas, con una venta por sucursal en
cada vuelta (`RENDIMIENTO_PCS`, `RENDIMIENTO_VUELTAS`). 60.000 productos y
20.000 lotes por sucursal:

| Cada actualización pide              | Tiempo total | Por PC (p50 / p95) | Datos    |
| ------------------------------------ | ------------ | ------------------ | -------- |
| Catálogo y stock enteros (antes)     | 89,7 s       | 16,1 s / 19,9 s    | 2.829 MB |
| Versiones y partes cambiadas (ahora) | 6,0 s        | 1,0 s / 1,3 s      | 4 MB     |

Con el método anterior el proceso llegó a 2,7 GB de memoria. Los servicios se
llaman dentro del mismo proceso: no incluye red, nginx ni compresión.

## Costos y estado de cuenta (SISTEMA-78)

- **Costos por partes** (`GET inventory/costs/versiones` y `costs/partes`),
  con el mismo módulo que el catálogo y el stock. La versión cambia con las
  recepciones y ajustes con costo, el costo y la fecha de cada lote, si le
  queda stock, sus ajustes y devoluciones y los proveedores: una venta que no
  vacía un lote no cambia nada. Antes la pantalla Productos bajaba 5,3 MB
  después de cada venta; ahora 10 KB de versiones (0,08 s) y, si cambió algo,
  esa parte (~20 KB).
- **Estado de cuenta filtrado**: `customer-accounts/statement` acepta
  `customerId` y `desde`; con `desde` devuelve el saldo anterior
  (`openingBalanceMinor`) calculado en la base. Un cliente: de 11,6 MB a casi
  nada. Todos los clientes sin período sigue trayendo todo, sólo al imprimirlo.
- La precarga ya no baja el estado de cuenta entero cada 10 minutos. Sin
  conexión se arma con los movimientos guardados de cada cliente (que ahora
  traen sucursal y si van en el resumen): los de los clientes con saldo y los
  que se abrieron en esa PC (decisión del usuario).

## Cuentas corrientes (SISTEMA-75)

El listado trae saldo, cantidad de movimientos y último cobro calculados en
PostgreSQL; los movimientos se piden al abrir un cliente. Con 3.000 clientes de
20 movimientos: de 1,4 s y 27 MB a 0,14 s y 1 MB.

## De 60.000 a 500.000 productos (SISTEMA-175)

Decisión del usuario (20/12/2026): la gestión tiene que andar con **500.000
productos o más** por farmacia o droguería, y cada farmacia es independiente
(una no puede frenar a otra). Regla para lo nuevo: nada recorre el catálogo
entero en el navegador; lo masivo lo hace PostgreSQL con una instrucción por
farmacia (`organizationId` siempre en el `WHERE`), sin un parámetro por
producto (PostgreSQL acepta hasta 32.767; se usa `INSERT … SELECT` o
`= ANY(array)`).

Medido en la PC con Docker, Farmacia Juncos con 60.909 productos:

| Qué                                     | Antes                                              | Ahora                                                                           |
| --------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------- |
| Ajuste masivo de una lista              | un renglón por producto en lotes de 1.000: minutos | vista previa 0,1 s; guardar 1,3 s (más 3,2 s de auditoría en el Precio general) |
| Ajuste masivo filtrando por texto       | —                                                  | 0,05 s (los códigos en una pasada, no uno por producto: 2,2 s)                  |
| Crear una lista con todos los productos | error con más de 32.767 productos                  | `INSERT … SELECT`                                                               |
| Campanita con miles de avisos           | trababa el navegador                               | se agrupan de a tipo (más de 20) y se dibujan hasta 50                          |

**Ajuste masivo** (`catalog/ajuste-masivo-precios.ts`): la pantalla manda el
alcance (filtros: texto, categoría con sus subcategorías, laboratorio, con o sin
PVP y sólo genéricos, que se eligen en la misma ventana desde SISTEMA-209; y si
se eligieron productos sueltos, `soloIds` o `excluirIds`, hasta 5.000) y el
ajuste. `POST price-lists/:id/ajuste/vista-previa` devuelve cuántos son, cuántos
cambian, cuántos quedan a mano, si alguno se pasa del rango y 50 ejemplos.
`POST price-lists/:id/ajuste` lo guarda en una transacción, con el candado de la
lista: rechaza si la lista o la cantidad cambiaron desde la vista previa, es
idempotente por `requestId` y deja un registro `PRICE_LIST_BULK_ADJUSTED`. El
redondeo es el mismo de `increasedPrice`. En el Precio general, además, deja a
mano lo vinculado o fraccionado y escribe un `PRODUCT_UPDATED` por producto
(con `INSERT … SELECT`), para que una edición sin conexión posterior no pise el
precio. Ese registro por producto es lo que más tarda (~26 s estimados con
500.000); si molesta, la alternativa es que la sincronización sin conexión
consulte también el ajuste masivo. Necesita conexión.

Pendiente, en este orden: Productos buscando y paginando en el servidor,
después Listas de precios y la búsqueda de Ventas (hoy bajan el catálogo
entero al navegador). En curso en SISTEMA-177 (abajo).

## 500.000 productos y 20 farmacias en un VPS (SISTEMA-177, en curso)

Pedido del usuario (20/12/2026): 500.000+ productos por farmacia, 15 a 20
farmacias a la vez en el VPS (2 OCPU / 12 GB, compartido), algunas con 9
sucursales.

Medido antes de empezar (Juncos, 60.909 productos, build de producción, PC
nueva): entrar bajaba 170 MB en 95 pedidos (12,4 s) y la pantalla llegaba a 260 MB
de memoria; el catálogo por partes se bajaba dos veces (sucursal y organización,
52 MB cada una).

**Base** (migración `20261220100000_busqueda_productos`):

- `pg_trgm`, `unaccent` y `btree_gin` en `public` (las crea el dueño de la base,
  sin superusuario). `Product."textoBusqueda"`: nombre, marca, laboratorio, droga,
  concentración, presentación y códigos, sin acentos y en minúsculas, los mismos
  campos que buscaba la web; lo mantienen disparadores (también al renombrar un
  laboratorio o cambiar un código). Índice GIN `("organizationId",
"textoBusqueda")`: una farmacia no recorre lo de otra.
- `CatalogoCambio`: cada sentencia que cambia productos, códigos, fotos, precios,
  estados o lotes agrega una fila por parte tocada. Sólo inserta (dos ventas
  `Serializable` de la misma parte no chocan) y se limpia cada 15 minutos
  (`catalog/catalogo-cambios.ts`).

Con 2 farmacias de 500.000 productos (gestion_dev, esquema aislado):

| Consulta                                     | Tiempo                                     |
| -------------------------------------------- | ------------------------------------------ |
| Contar "amoxicilina 500" / un código         | 23 ms / 22 ms                              |
| Palabra muy común ("ibup", 1 de cada 30)     | ~160 ms                                    |
| Página ordenada con `ORDER BY name LIMIT`    | 6–7 s (el planificador recorre por nombre) |
| Página con CTE materializada (la que se usa) | 15–140 ms                                  |
| Versiones por parte con `md5(string_agg)`    | 2,2 s por pedido                           |
| Versiones por parte con `CatalogoCambio`     | 18 ms                                      |

**API** (`catalog/busqueda-productos.ts`): `catalog/products/buscar` (todos los
filtros de Productos, cuenta y página), `products/metricas` (indicadores,
guardados por versión y hora), `products/por-ids`, `products/por-codigo`, y
`productIds=` en `effective-prices`, `inventory/stock` e `inventory/costs`. Estas
respuestas no van a la copia local de la PC. Con Juncos (60k) en Docker: 10–90 ms
por pedido y ~1 KB comprimido por página.

**Productos** (web, `lib/use-productos-paginados.ts`): con conexión la página,
los indicadores, los lotes, los costos y el precio de lista salen del servidor
sólo para lo que se ve; sin conexión filtra lo que tiene la PC, como antes.
Escribir "ibuprofeno": de 62–75 ms por letra a 8–15 ms, sin tareas largas (3
pedidos, 23 KB). Abrir Productos ya no baja los costos de todo el catálogo (5 MB).
El formulario de producto busca por código con un índice armado una vez
(`productoPorCodigoEn`), no recorriendo los dos catálogos en cada dibujo.

**Listas de precios**: `price-lists?sinPrecios=1` trae las listas con su cantidad
de productos (antes 9,2 MB y 1,8 s con todos los precios adentro; ahora 1 KB y
0,16 s); `price-lists/:id/productos` da una página de la lista con su precio
(`fuera=1`: los que faltan, para Agregar) y `price-lists/:id/exportar` arma
el PDF en la base (hasta 20.000 renglones). El texto del ajuste masivo usa la
misma condición que la pantalla: "ajustar los filtrados" toma exactamente los
que se ven (antes el ajuste buscaba sólo nombre y código y la lista también la
droga). Con conexión "Seleccionar todos" elige los de la página y, en Agregar,
"Seleccionar los que se ven" (hasta 50); sin nada elegido el ajuste sigue
tomando todos los filtrados. Escribir en el buscador: 4–7 ms por letra, un
pedido de 12 KB por palabra. Sin conexión, Listas calcula con la copia de la PC
como antes.

**Inventario** (reportado por el usuario: "se traba mucho"): con 60.000 productos
escribir en el filtro tardaba 340–450 ms por letra. `inventoryRows` rehacía todo
en cada letra y creaba opciones nuevas, así la caché de texto normalizado (por
opción) nunca acertaba. Ahora `prepararInventario` arma una vez por cambio de
catálogo o stock las opciones, los lotes por producto, los totales y las filas
ordenadas (con `Intl.Collator`); `filasDeInventario` sólo filtra (diferido) y,
con sólo texto, no reordena. Los textos se normalizan en tandas con el tiempo
libre del navegador. Elegir un producto para recibir pide los costos de ese
producto, no los de toda la sucursal (5 MB). Resultado: filtro 31–44 ms por
letra y selector de producto 20–42 ms, sin tareas largas; queda una de ~370 ms
al abrir la pantalla, hasta que la tabla pase al servidor.

**Ventas y ficha de venta** (decisión del usuario: ficha liviana en la PC con
búsqueda local indexada). Con conexión la búsqueda de Ventas va al servidor
(`buscar`, con `generico=1`) y se dibujan los mismos productos: de 57–86 ms
por letra con una traba de 221 ms a 45–61 ms sin tareas largas. La ficha
(`catalog/ficha-de-venta.ts`, `GET catalog/ficha/versiones` y `ficha/partes`, de a 8) lleva por producto nombre, presentación, droga, marca, laboratorio,
categoría, códigos, receta, genérico, unidad, apertura de cajas, estado en la
sucursal, precio general y disponible; versiones desde `CatalogoCambio` (una
venta cambia sólo la parte de ese producto). Con 60.909 productos: 382 B por
producto, 22 MB crudo / 3,5 MB gzip la primera vez (32 pedidos, 4,8 s). En la PC
(`lib/ficha-local.ts`) se guarda en IndexedDB (`gestion-ficha`) un registro por
producto con índices por código y por los 4 primeros caracteres de cada
palabra; se sincroniza en segundo plano desde el shell (a los 5 s y cada 10
minutos) y se borra al cerrar sesión. Buscar lee el índice de la palabra más
larga y como mucho 400 coincidencias: 16–28 ms con 60k, sin subir la memoria
de la pantalla. Diferencia con el servidor: sin conexión una palabra se busca
por su comienzo ("ibup", no "profeno"). Mientras el shell tenga el catálogo,
Ventas sin conexión sigue filtrando como antes; la ficha la reemplaza en la
etapa siguiente.

**Shell sin el catálogo de la organización e Inicio/campanita con el servidor**:
el shell ya no baja el catálogo de toda la organización además del de la
sucursal (las pantallas que lo usaban buscan en el servidor). Inicio toma sus
cuatro alertas de `products/metricas` y la campanita, de
`products/alertas?minimo=` (total y hasta 21 por tipo, con las reglas de
`stockAlerts`); las dos respuestas se guardan en la PC para sin conexión. PC
nueva, Juncos 60k: entrar de 170 MB a 140 MB (22 MB son la ficha en segundo
plano) y memoria de 130 MB a 81 MB; con Productos, Ventas y Listas abiertas,
87, 157 y 126 MB (antes 148, 227 y 260). Siguen bajando el catálogo (52 MB) y
el stock (21 MB) de la sucursal, los precios de todas las listas (29 MB) y las
listas con precios (9 MB) para sin conexión, y los lotes de compras (7 MB).

**Precios de las listas sin conexión**: la ficha lleva también el precio de cada
producto en las otras listas (`listas`, sólo donde tiene), con la versión de
cada lista en la de la parte, y `ficha/versiones` trae los datos de las listas
(nombre y respaldo). Sin conexión y sin copia de una lista, `getEffectivePrices`
calcula sus precios con la ficha y la regla del servidor (lista, respaldo,
Precio general). La precarga de Cuentas ya no guarda los precios de todas las
listas. PC nueva: de 140 MB a 121 MB; ficha 443 B por producto (3,9 MB gzip).

**Ventas con catálogo de trabajo** (`lib/use-catalogo-de-venta.ts`): con conexión
Ventas ya no usa el catálogo, el stock ni los precios de todos los productos.
Arma los suyos con lo que aparece (resultados de la búsqueda, carrito, ventas
retomadas, códigos escaneados y lo del asistente) y pide al servidor su stock
(`inventory/stock?productIds=`) y sus precios (`effective-prices?productIds=`
con cliente y lista); un producto se muestra y se agrega cuando llegaron los
tres. Un código que no está se busca con `products/por-codigo`. Cambiar de
cliente o de lista vuelve a armar el cobro. Sin conexión, como antes. Abrir
Ventas: de 6,1 MB a 0,2 MB; memoria de 157–227 MB a 87 MB; escribir 22–30 ms por
letra.

**Inventario con la tabla en el servidor** (`lib/use-catalogo-de-trabajo.ts`):
`buscar?orden=inventario` incluye lo archivado que todavía tiene unidades y ordena
por el lote que manda (primero lo que vence dentro de 90 días, después lo
normal, los sin fecha al final y los vencidos), como `leadingLot`. La tabla
pide la página (con 200 ms de espera al escribir) y arma sus filas con
`filasDeInventario` sobre los lotes de esos productos; los selectores de
producto de Recibir, Ajustar y Devolver buscan en el servidor mientras se
escribe y un código escaneado que no está se busca con `por-codigo`. Sin
conexión, como antes. Abrir Inventario: sin tareas largas (antes ~370 ms);
filtro 5–12 ms por letra; selector de producto 2–6 ms; memoria 83 MB.

**Compras con catálogo de trabajo**: con conexión el buscador de renglones busca
en el servidor y un código que no está se busca con `por-codigo`. Importar una
factura (Excel, PDF, foto o archivo leído con IA) pide antes
`POST catalog/products/reconocer` con los códigos y nombres de la hoja: devuelve
de más (código con o sin ceros adelante, nombre con todas sus palabras) y la web
aplica la misma regla exacta de siempre (`previewPurchaseExcel`). Lo que
reconocen el servidor, la base de medicamentos o la IA se pide por id antes de
mostrarse. El listado de compras trae el nombre de cada producto (una consulta,
`= ANY`) y la recepción pide sólo los lotes de los productos de esa compra
(`purchases/lots?productIds=`: 6 KB en vez de 7 MB). La precarga para recibir
sin conexión todavía baja todos los lotes.

**Vencimiento en Inventario**: Recibir usa el mismo selector MM/AAAA que Compras
(pedido del usuario, 21/12/2026): los lotes vencen por mes y año.

## Fluidez en el navegador con 60.000 productos (SISTEMA-180)

Problema reportado (20/12/2026): con 60.000 productos cargados "todo el
sistema se trabó y respondía cada 10 segundos los click". Pedido del usuario:
tiene que funcionar igual con 10 productos que con 80.000, con y sin internet.

### Prueba permanente

`scripts/probar-fluidez.mjs` arma sola una base temporal en Docker (seed y
`scripts/fluidez/sembrar.sql`: 60.000 productos, 20.000 lotes, 300
laboratorios, 3.000 clientes), la API compilada y la web compilada. Después
recorre en Edge cada pantalla del menú y escribe en los buscadores de Ventas y
Productos; luego corta la red y repite todo sin internet. Por paso anota:

- **responde**: del clic o la letra hasta que el navegador vuelve a dibujar
  (tope 300 ms);
- **congelamientos**: tareas largas del navegador (tope 200 ms);
- **listo**: hasta que la pantalla termina sus pedidos (tope 3 s; la ficha
  que se baja de fondo no cuenta), MB bajados y memoria.

`--comparar` corre también con 10 productos y lista lo que empeora con el
volumen. `--perfil "Pantalla"` (o `"*"`) compila sin minificar y muestra qué
funciones ocupan el navegador. Es obligatoria al cerrar una tarea que toque
pantallas (ver `cerrar-tarea`). Los cálculos sobre listas grandes también
tienen su prueba de tiempo en `apps/web/src/lib/volumen.test.ts`.

### Lo que se encontró y qué se cambió

- **Ventas tardaba 58 s** en abrir (un congelamiento de 17 s): cada cliente se
  comparaba contra todos los demás para avisar nombres repetidos, en cada
  dibujo. Ahora se cuentan una vez (`nombresRepetidos`) y se memoriza.
- **Listas de precios enteras en cada pantalla**: Ventas, Productos, Clientes,
  Ofertas y la configuración del catálogo bajaban los precios de todas las
  listas (4,4 MB, 0,7 s) sólo para mostrar sus nombres. Ahora
  `getNombresDeListas` pide `?sinPrecios=1` y sin conexión usa la copia
  completa que la PC guarda al entrar.
- **Caja recargaba catálogo y stock enteros** al abrirse (la API calcula la
  huella de todo el catálogo: ~1 s). Ahora recarga sólo la caja
  (`refreshCash`).
- **Avisos y métricas pedidos tres veces al entrar**: dependían del arreglo de
  stock, que cambia tres veces mientras carga. Ahora dependen de
  `revisionDeStock`, que sube sólo cuando el stock se recarga con cambios.
- **Inventario y Transferencias recorrían el catálogo por fila**: `canSplit`
  buscaba cada producto con `find`, Transferencias filtraba todo el catálogo
  en cada dibujo y Ventas filtraba el stock por renglón. Ahora usan
  `productoPorId` / `lotesDelProducto` y `useMemo`.
- **Inventario sin internet se congelaba 350 ms**: ordenar 60.000 filas creaba
  dos fechas por comparación y comparaba nombres siempre. Ahora la fecha se
  calcula una vez y el nombre sólo desempata.
- **Preflight CORS**: el navegador mandaba un OPTIONS antes de cada pedido;
  `maxAge` de 2 h lo guarda.

### Más pantallas con el catálogo de trabajo (SISTEMA-180)

Con conexión ya no usan el catálogo ni el stock enteros (sin conexión, lo de
la PC, como antes):

- **Transferencias**: el selector busca en el servidor productos con stock
  (y arranca con una primera tanda); un código que no está se busca con
  `por-codigo` y se elige solo cuando llegan sus lotes. El listado de
  transferencias trae el nombre de cada producto (`productName`).
- **Ofertas**: el editor busca y escanea en el servidor y pide los productos
  de la oferta para su precio y su costo. `SearchableSaleSelect` suma
  `onQueryChange`.
- **Seguimientos de clientes**: el buscador de productos recorría y
  normalizaba el catálogo entero en cada letra; ahora busca en el servidor.
- **Historial de operaciones**: nombres de transferencias y compras, y los
  códigos de cada producto de una compra (`productCodes`), del listado.
- **Distribución**: buscar y escanear en el servidor; la importación de
  pedidos reconoce los nombres en el servidor (`reconocer`) y cada renglón
  usa un selector buscable en lugar de un `<select>` con todo el catálogo
  (60.000 opciones por renglón); las sugerencias se calculan una vez. El
  borrador guarda el producto de cada lote para pedir sus lotes al volver.

### Con conexión, nada entero al entrar (SISTEMA-180)

Antes, al entrar y cada 10 minutos, el shell bajaba y armaba en memoria el
catálogo y el stock enteros (~77 MB con 60.000 productos, ~8 s, con tareas
largas de 700 a 1.100 ms al leerlos y guardarlos). Ahora:

- **Con conexión** `refresh` pide sólo la caja. Ninguna pantalla usa el
  catálogo ni el stock enteros: cada una pide al servidor lo que muestra.
- **Copias de la PC en segundo plano** (`guardarStockEnLaPc`,
  `guardarCatalogoEnLaPc`, `guardarAlDia` en `copia-por-partes.ts`): leen
  el índice, bajan sólo las partes que cambiaron y las guardan, **sin armar
  la lista ni tenerla en memoria**. La primera de cada sucursal espera 3 s
  (stock) y 10 s (catálogo); las listas completas, 15 s. Van en colas
  separadas (`cola-de-copias.ts`): una venta no espera al catálogo. La
  precarga de Compras (lotes de la sucursal, ~4 MB) también espera 15 s. En
  segundo plano se piden de a 8 partes con un respiro entre tandas: con 32
  partes un pedido ocupaba la API casi 2 s y demoraba lo de la pantalla.
- **Al cortarse internet** el shell arma una vez catálogo y stock con lo
  guardado y las pantallas trabajan como antes. Una copia vacía (sucursal sin
  stock, catálogo sin productos) también vale: antes fallaba con "sin datos
  guardados".
- `probar-sin-conexion.mjs` pasa entera (todas las pantallas, vender y
  cerrar la caja en la PC). Se actualizó al ingreso actual (campo
  `autocomplete=username`) y ya no necesita `apps/api/.env` si viene
  `DATABASE_URL` (la API local corre en Docker).
- Cuando una copia trae algo distinto sube `revisionDelCatalogo` o
  `revisionDeStock`, y cada pantalla vuelve a pedir lo que muestra
  (`revisionDeDatos`).
- Pantallas que todavía usaban el catálogo entero con conexión:
  - **Abrir cajas**: sugerencias, búsqueda y lotes del producto
    (`useProductosConocidos`, `useLotesDelProducto`).
  - **Editor de Productos**: dueño de un código, envase importado y producto
    en que se abre la caja.
  - **Ventas**: la presentación vinculada (pastilla «Blíster») y el filtro de
    categorías, que con conexión mostraba sólo las de lo que estaba en
    pantalla.
  - **Historial de ventas**: el código principal viene del servidor
    (`productCode`).
  - **Inicio**: los lotes por vencer salen del resumen (`expiringLots`).

Medido con `probar-fluidez.mjs --comparar` (60.000 productos, 3.000
clientes): entrar pasó de 7,2 s y 87 MB a 1,4 s y 10 MB; ninguna pantalla se
congela y todas responden en menos de 70 ms con y sin internet. La primera vez
en una PC las copias bajan unos 60 MB de fondo; después, sólo lo que cambió.

La prueba mide además **cada pedido de las pantallas solo y de a uno** al
final del recorrido: así se separa un pedido lento del servidor de uno que
esperó detrás de otros (la API de la prueba es un solo proceso). Con 60.000
productos ninguno pasa de 175 ms. Lo que encontró: `customer-accounts`
buscaba quién creó cada cliente recorriendo **toda la auditoría de la
farmacia** (crece con cada venta); ahora la busca por los clientes, con el
índice por entidad, y corre sus consultas en paralelo.

### Lo que se cerró después (SISTEMA-180)

- **`catalog/products/versiones` sin recorrer el catálogo**: la versión de
  cada parte sale de `CatalogoCambio` (ámbitos `producto` y la lista
  general, `versionesDelCatalogo` en `catalogo-por-partes.ts`) más la
  huella del estado por sucursal. Antes calculaba un hash de los 60.000
  productos en cada pedido (cada PC lo pide seguido). No usa el ámbito
  `sucursal:`: ese cambia con cada lote vendido y haría bajar partes del
  catálogo sin que cambie nada de él. Como cambió el formato de la versión,
  **cada PC vuelve a bajar la copia del catálogo una vez** después de
  publicar (de fondo, en tandas de 8 partes).
- **Productos ocultos del catálogo online**: el diálogo bajaba el catálogo
  entero al abrirse y buscaba, filtraba y contaba en el navegador. Ahora
  `POST catalogo-online/productos-ocultos/buscar`
  (`productos-para-ocultar.ts`) devuelve la página (60, o 12 al desplegar
  una categoría o un laboratorio), el total y los conteos por categoría y
  laboratorio. Lo elegido sin guardar viaja en el pedido, así «Sólo ocultos»
  muestra lo que se está por guardar; el test de integración lo compara con
  lo que de verdad oculta el catálogo público. Los blísteres de cajas
  abiertas se buscan como conjunto sin correlación: no hay índice por
  `splitTargetProductId` y correlacionado recorría todos los productos por
  cada fila.
- **Banners y diseño propio**: el destino «Productos» bajaba el catálogo
  entero. Ahora se busca en el servidor lo escrito y se trae sólo el nombre
  de los ya elegidos (`useProductosDeDestino` en `opciones-destino.ts`).
- **La pantalla primero** (`pedidos-de-pantalla.ts`): `apiFetch` anota cada
  pedido de la pantalla mientras está en curso. Todo lo de fondo (precargas
  de Ventas, Caja, Cuentas, Compras, listas y Reportes, y cada tanda de las
  copias de catálogo, stock y ficha) va en una sola fila (`enFondo`): sale
  de a un pedido y sólo después de 1 s sin pedidos de la pantalla (tope
  30 s); las precargas pasan antes que las tandas de las copias, y las
  tandas son de 4 partes. Antes las tres copias y las precargas salían a la
  vez y una pantalla abierta en ese momento tardaba hasta 2,8 s en mostrar
  datos (Inventario, Organización, Productos). `probar-fluidez.mjs` anota
  en el detalle lo de fondo que corrió durante cada paso
  (`otrosAlMismoTiempo`).
- **Pantallas de fondo quietas**: Inicio, Ventas, Caja, Cuentas corrientes,
  Proveedores y Reportes quedan montadas al salir, y cada dibujo del shell
  (un clic en otra pantalla, un aviso, una copia de fondo) las redibujaba a
  todas. `PantallaDeFondo` las deja quietas mientras siguen ocultas; se
  dibujan al ocultarse, al mostrarse (con lo último) y al cambiar de empresa
  o sucursal.

## Sin titileos (SISTEMA-194, 23/12/2026)

Pedido del usuario: "aparecen de la nada las palabras No hay productos para los filtros
seleccionados… cuidar eso en todos los módulos". La regla es **un solo cambio por acción**:

- Lo que estaba queda hasta que llega lo nuevo (cambiar de página, de filtro o volver a una
  pestaña). La tabla se arma con los filtros con los que se pidió, no con los recién tocados. El
  cartel de vacío y los contadores («0 ventas con estos filtros») también: el filtro va guardado
  con la respuesta. Al borrar una búsqueda sin resultados, Inventario decía por un momento «No hay
  productos en esta sucursal».
- Una lista que se achicó (se anuló la última venta de la última página) va a la última página que
  existe con `paginaALaQueIr` (`lib/pagina-que-existe.ts`), sin mostrar la que quedó vacía.
- Si se cambia de filtro antes de que conteste, vale lo último pedido: `AbortController`, `vigente`
  o un número de turno. Si no, la respuesta lenta de uno queda bajo el nombre de otro.
- «No hay…» y «$ 0,00» sólo cuando la respuesta lo confirma. Antes, filas grises sin texto.
- **Si la consulta falla** y no hay nada anterior, tampoco se sabe: va `<SinRespuesta>` («No se
  pudo traer la información.» con «Reintentar»), nunca «No hay…», «Caja cerrada», un contador en
  cero ni un «Cargando…» que no se va más. `useReintento` guarda el intento.
- Un «Cargando…» se ve sólo si tarda más de 600 ms: `<Espera>` o la clase `aparece-si-tarda`.
- Lo ya visto se recuerda (`useRecordado`, en memoria, por sesión, empresa y sucursal) y se
  actualiza por detrás. No va para lo que se está editando.
- Lo que llega después (un aviso, una tarjeta) tiene su lugar guardado: nada salta.
- Ubicar la pantalla (bajar un chat al último mensaje, mostrar la opción elegida de una lista)
  va en `useLayoutEffect`: con `useEffect` se dibuja un cuadro en el lugar equivocado.
- Un número a medio escribir («12,») no es un error: la vista previa queda como estaba.
- Lo que se está mandando se dibuja igual que ya mandado; el reloj aparece sólo si tarda.
- Una ventana de confirmar se cierra junto con los datos nuevos (se espera la recarga), no antes.
- Listas que arman una misma parte de la pantalla llegan juntas (los filtros del catálogo).
- Una animación de entrada corre una sola vez: al terminar se saca la clase (`onAnimationEnd`). Si
  queda puesta, cada cambio de contenido vuelve a aparecer desde transparente.

**Ir a otra pantalla y volver** (pedido del usuario: "que si voy a otra página y vuelvo todo siga
bien"). Desde el menú o con Atrás, cada pantalla vuelve como se la dejó mientras no cambien la
sesión, la empresa ni la sucursal, y no se recargue:

- La página, lo buscado, los filtros, la pestaña y lo que se estaba escribiendo sin guardar:
  `useEnPantalla("pantalla.dato", inicial)` (`lib/en-pantalla.ts`), que se usa como `useState`.
- Lo que contestó el servidor para esa página y esos filtros: `useRecordado`, o
  `ultimaRespuesta` / `recordarRespuesta` en las listas que ya tenían su consulta inicial.
- Un formulario de algo guardado en el servidor (Cobros, Stock mínimo, Configuración de Preventa):
  `useBorrador(clave, paraEditar, firma)`. Muestra lo guardado, conserva lo escrito y no deja que lo
  pise lo que llega después. Las claves, contraseñas y confirmaciones no se recuerdan.
- Una lista con el detalle al lado (Mensajes): **cada elemento recuerda lo suyo**, con su id en la
  clave. Los mensajes, las fotos, lo que se le estaba escribiendo a ese cliente y lo que se estaba
  mandando: al ir a otra conversación y volver, la charla ya está completa. Lo que quedó mandándose
  se manda de nuevo con el mismo `requestId`, que la API no duplica; si falló, dice «No se envió».
- **Los botones y los campos, listos para usar.** Mientras se actualiza por detrás no se apagan ni
  desaparecen: un `disabled` hasta que contesta el servidor es otro titileo, y el primer clic se
  pierde. Se apagan sólo si no hay nada anterior (`useState(Boolean(memoria?.dato))`) o mientras se
  guarda; el saldo, el permiso y el stock los valida la API. «Actualizar» no se apaga nunca: su
  ícono lleva `gira-si-tarda`. Ventas es la excepción (ver abajo).
- Lo que se monta y desmonta según el estado (la tarjeta «Último cierre» de una caja cerrada) lo
  guarda la pantalla que lo contiene, no la tarjeta: si no, arranca vacía cada vez.
- La altura en la que estaba: `usePosicionDePantalla`. Una lista con barra propia en una pantalla
  que se desmonta lleva `data-posicion="nombre"`.
- La pestaña y los filtros que van en la dirección (Reportes y Organización): `useBusquedaDe`.

En el catálogo público, lo mismo con Atrás y con «Seguir comprando» (`lib/al-volver.ts`): la página
de productos, sus filtros, la altura y lo escrito en el carrito. Un enlace común del menú entra
desde arriba. Se guarda en la sesión de la pestaña: sigue al recargar o al volver de pagar afuera.

No vuelven las ventanas abiertas ni los avisos. Si se abre una pantalla para algo puntual (una
compra desde Inventario, un chat desde el aviso) se entra desde arriba. Un rango «hasta hoy» sin
tocar no se guarda como fecha: al día siguiente sería el de ayer; si hay que guardarlo, va con el
día en que se eligió y pasa por `periodoAlDia` (`lib/periodo-al-dia.ts`), también porque la PC del
mostrador queda abierta de un día para el otro. Lo preparado de antemano es la lista sin filtrar:
con un filtro puesto se vuelve a la respuesta de ese filtro, no a la de todos. Dos cuidados al escribirlo: un
efecto que vuelve a la página 1 «al cambiar el filtro» también corre al montar y borra lo
recordado (que lo haga quien cambia el filtro), y lo que llega del servidor no pisa lo que quedó
sin guardar. Y una lista que ya se sabe vacía sigue diciendo que está vacía mientras se vuelve a
consultar: se pregunta por «¿ya contestó alguna vez?», no por «¿está cargando?».

**Ventas actualiza sin vaciarse.** Después de cobrar, al volver de otra pantalla o cuando vende
otra caja, Ventas vuelve a pedir stock y precios. Antes borraba los que se veían y un producto con
stock decía «Sin stock vendible» hasta que llegaba la respuesta. Ahora quedan a la vista, pero
agregar y cobrar siguen esperando la confirmación del servidor (`lib/datos-de-venta.ts`).

Vale también para el catálogo público y para la administración de la plataforma, que recuerda lo ya
visto mientras dura la sesión.

**Cortes breves.** Una API que se reinicia o un microcorte vaciaban la pantalla porque se pasaba
enseguida a la copia de la PC, que podía no estar. Ahora se espera hasta 4 s (`GRACIA_MS`) antes de
dar la conexión por perdida, y `/health` se consulta al segundo y cada vez más espaciado, hasta
15 s. Si el corte sigue, se usa la copia sólo si está completa (`origenDeDatos`); si no, queda en
pantalla lo último del servidor.

**Buscadores que preguntan al servidor.** «Sin coincidencias» sólo se puede decir cuando el servidor
contestó lo último que se escribió. `useBuscarAlEscribir` (`lib/buscar-al-escribir.ts`) junta las
letras y devuelve una promesa; `InventorySearchSelect` y `SearchableSaleSelect` la siguen solos con
`onQueryChange`, y un buscador propio usa `useEstadoDeBusqueda` con `<SinCoincidencias>`. Con conexión
la PC no tiene el catálogo: el que filtra sólo `products` dice «Sin resultados» de productos que
existen (pasaba al vincular a mano un renglón de una factura en Compras).

**Prueba permanente.** Con `node scripts/fluidez/entorno.mjs` andando (base propia, se borra al
terminar; `--todo` prende también puntos, juegos, IA, Mercado Pago y la pantalla única de Pedidos;
la facturación usa una ARCA simulada en el puerto 3012, y con `--factura-real` se comporta como en
producción: ver `FISCAL_PRUEBAS.md`),
`node scripts/probar-titileos.mjs` demora la red y mira cuadro por cuadro: carteles que
aparecen y se van, textos que parpadean y lo que salta de lugar.

| Modo              | Qué recorre                                                                                         |
| ----------------- | --------------------------------------------------------------------------------------------------- |
| `--modo entrar`   | Cada pantalla del menú, dos veces                                                                   |
| `--modo adentro`  | Pestañas, filtros, páginas, botones y ventanas (`--ancho 390`: como en un celular)                  |
| `--modo anchos`   | Que nada se salga entre 1920 y 360 px, con cada pestaña y las de adentro                            |
| `--modo escribir` | Escribe letra por letra en cada buscador, también en las ventanas: no dice «No hay…» mientras busca |
| `--modo vuelta`   | Deja algo a medias, va a otra pantalla y vuelve: todo sigue igual y en un cambio                    |
| `--modo falla`    | La API contesta error: nada afirma «No hay…» ni «$ 0,00», ni queda cargando                         |

`--usuario panalera` o `plataforma` cambian la empresa y `node scripts/probar-titileos-catalogo.mjs`
hace lo mismo en el catálogo público (`--sin-entrar`: como visitante; `--modo vuelta`: ir al carrito
y volver). `--pestana "Configuración › Cobros|Vitrina"` mide sólo esas pestañas de `--pantallas`. El modo anchos avisa además
de textos «aplastados» (muchos renglones en una columna angosta), de textos «encimados» (uno arriba del otro) y de botones partidos en dos
renglones. Una pestaña que comparte textos con otra puede salir como «PARPADEA» la primera vez que
se abre: no es una falla si es un solo cambio. En el modo vuelta, «SE PRENDE» es un botón o un campo
que arrancó apagado y se habilitó solo. Todos los modos avisan «TEXTO ROTO» si aparece `NaN`,
`undefined`, `null` o `Invalid Date`.

## Pendiente

- Prueba con varias PCs reales por HTTP (la prueba de carga llama a los
  servicios dentro del proceso: no mide red, nginx ni compresión).

## Apertura de pantallas y copias durante un corte (SISTEMA-181)

Inventario conserva la última página confirmada con filtros, número, total
y lotes en memoria por sesión, empresa, sucursal y permisos. Si la pantalla
todavía no se visitó, se intenta preparar la primera página sin filtros. Los 200 ms quedan para la escritura del
producto o lote. Listas prepara el resumen y la página inicial cuando queda
libre la cola. Las dos pantallas revalidan al abrir. La primera visita sin
precarga todavía depende de dos consultas sucesivas.

Productos prepara únicamente la primera página sin filtros de la sucursal,
con diez filas como máximo, sus lotes y los costos permitidos. Reutiliza
los contadores de Inicio y las ofertas vigentes de la precarga de Ventas
cuando están disponibles. Las fotos de esa página se preparan de a una,
con prioridad baja, en la caché de imágenes de la sesión. Cada foto se
identifica por producto, empresa y versión. Su descarga no bloquea la tabla.

Al cambiar de pantalla durante una consulta de la primera página, Productos
puede reutilizar el pedido en curso si corresponde a la misma revisión. Las
búsquedas filtradas y otras páginas se cancelan al salir y no reemplazan
la página inicial. La tabla mantiene la opacidad y conserva `aria-busy`
durante la actualización. Antes de recibir datos por primera vez se reserva
el espacio de las filas sin mostrar un total de cero.

Cuentas por pagar prepara la primera página al descargar la copia de deudas
y las opciones. La copia incluye las deudas con saldo y las últimas 100
saldadas. Si alcanza ese límite, la paginación completa se consulta en el
servidor cuando corresponde trabajar en línea. Se respeta la bandeja local.
El listado y su saldo se actualizan juntos. Las búsquedas filtradas no
reemplazan la página de entrada. La demora de 150 ms queda para el texto
del buscador. El botón de pago no espera a que se actualice el listado: al
abrirlo se consulta el saldo de esa factura (SISTEMA-194).

Ofertas prepara el listado de gestión sin filtros cuando hay sesión en línea,
acceso al módulo y un turno de fondo libre. Ventas usa otra consulta que
sólo trae ofertas para vender. Si se abre Ofertas antes de ese turno, empieza
la lectura de inmediato. Una lectura en curso se comparte incluso si la
persona sale y vuelve. Sólo se conserva el listado del contexto activo y se
aplican las reglas de canal y archivo al mostrarlo. La pantalla revalida sin
vaciar las filas. Si aún no hay datos, reserva espacio con filas estáticas.
La búsqueda espera 250 ms y mantiene las filas anteriores con acciones
bloqueadas hasta recibir el resultado. Guardar una oferta actualiza la copia
en memoria y descarta lecturas previas a ese cambio.

La copia por partes publica el índice después de confirmar las escrituras
de IndexedDB. Durante una actualización se puede leer la última versión
completa. Una primera sincronización interrumpida no equivale a un catálogo
vacío. Catálogo y stock se publican por separado.

La prueba de fluidez comprueba el campo visible y el resultado de buscar
«ibu». Para el recorrido sin internet exige que se hayan confirmado la ficha,
el catálogo y el stock, y comprueba los dos índices en disco. Registra la
espera adicional aparte. Los tiempos de «listo» incluyen ahora el trabajo
de cada acción aunque la red ya estuviera quieta. No comparar directamente
esas cifras con las de la prueba anterior.

Para comprobar el reingreso se puede ejecutar
`node scripts/probar-fluidez.mjs --productos 553 --clientes 30 --reingreso`.
La base temporal incluye dos deudas, tres imágenes JPEG de prueba y tres borradores de
ofertas. Después de 20 s de trabajo de fondo, el recorrido adicional comprueba
con 900 ms de latencia que Productos muestre las filas, las imágenes decodificadas
y los cinco contadores desde el primer dibujo. En Cuentas por pagar se
comprueban las dos deudas y el saldo exacto al entrar, volver y limpiar una
búsqueda. Se verifica que la consulta se comparta y que el pago espere
la confirmación de la página y las opciones. Al volver a Productos comprueba la opacidad
y las filas en cada cuadro hasta terminar la consulta. Verifica que las dos
aperturas rápidas compartan la búsqueda. En Ofertas exige que aparezcan los nombres
en el primer dibujo y al volver con 900 ms de latencia. También verifica que
la actualización compartida y la búsqueda mantengan la tabla visible.
Luego filtra Inventario, pasa a la segunda página y exige
las mismas filas y el mismo filtro antes de la respuesta con 900 ms de
latencia. También verifica que Listas, Productos y Ventas presenten filas.
En Ventas son de consulta mientras se validan precios y existencias.

### Arranque y primera sincronización

El inicio de sesión y la sucursal siguen requiriendo validación. Con permiso
de reportes se puede dibujar el último resumen de Inicio de esa persona,
empresa y sucursal al reabrir la aplicación. Debe ser del día en Argentina,
con hasta cinco minutos de antigüedad y sin fecha futura. Se rotula mientras
se consulta al servidor. Sólo se lee el almacenamiento que ya existía.

La cola prioriza Caja, Ventas, Inventario y Listas. Si el puntero o el foco
permanecen 120 ms en una opción se adelanta su trabajo pendiente. La cola
espera a que terminen los pedidos visibles, con pausas de 150 o 400 ms según
la prioridad y 550 ms después de una interacción. Las consultas de intención
pueden avanzar con 50 ms de calma. El máximo de espera sigue en 30 s.
Los detalles de cuentas con deuda se intercalan de a uno. El stock arranca
a partir de 1,2 s, las fichas a los 2 s y el catálogo a los 2,5 s. El stock
tiene el primer turno y alterna con las otras descargas. Si empieza una
interacción durante la descarga, antes de procesar la tanda recibida se
puede esperar hasta 1,5 s sin mantener una transacción abierta. Se incluyen
los clics y los eventos de entrada sin pulsación de tecla. La ficha puede
anticipar una sola tanda mientras guarda la anterior. Las tandas se adaptan
entre 2 y 8 partes según el tiempo, el volumen y el uso de la pantalla.
Para catálogo y stock se puede subir a 16 y 32 si las respuestas llegan
en 200 ms o menos con hasta 32 elementos por parte en promedio. El tope
para las fichas sigue en 8 según el contrato del servidor. Los nombres de
categorías y laboratorios se preparan una vez por sincronización en dos mapas.

Al cortar la conexión el catálogo se transforma parte por parte para evitar
retener a la vez todas las filas originales y su segunda representación.
Se conserva el resultado ordenado de la última sucursal de cada tipo de copia.
Ventas guarda un id por código único y sólo crea arreglos para duplicados.
Al cambiar de lista con el mismo catálogo grande se reutilizan los códigos
y se calculan otra vez los precios efectivos.

El ensayo lee `data-avance-copia` en un elemento oculto fuera del menú.
Se mantiene el mismo diseño con el menú abierto o contraído mientras se
sincronizan stock, catálogo y fichas según los permisos. Cada grupo pesa
igual y se confirma después de guardar. El porcentaje mide las partes
procesadas. La caja, las cuentas, las otras
pantallas y los recursos descargables tienen su propio ciclo de actualización.

La prueba registra en el JSON los tiempos desde enviar las credenciales hasta
que se ve Ventas habilitada en el menú, hasta el resumen confirmado y hasta
completar las tres copias. El paso Entrar también incluye navegación y espera
de red. Los GET repetidos cuentan URL idénticas por paso, incluidas las
revalidaciones intencionales. `libreMinimoMiB` muestrea la memoria física
libre cada 500 ms en cada paso. `intervaloMaximoNodeMs` es el mayor intervalo
del bucle de Node con resolución de 50 ms. Ninguno modifica los umbrales.
Se pueden combinar estas opciones de `scripts/probar-fluidez.mjs`.

- `--solo-ficha` comprueba almacenamiento, consultas, aislamiento por
  operador y sucursal, reemplazo fallido y borrado en IndexedDB de un
  navegador descartable. También mide 24.992 productos sin API ni Docker.
- `--memoria-base 768` limita a 768 MiB el contenedor de PostgreSQL de la
  prueba, sin cambiar la configuración de WSL. Sin la opción rige el
  comportamiento habitual.
- `--comparar --productos 80000 --reingreso` recorre 10 y 80.000 productos.
- `--productos 200000` aumenta el catálogo y conserva el máximo de 20.000 lotes.
  Con `--diagnosticar-copia`, si se agota la espera adicional de 180 s se
  mantiene el fallo y se permite recoger las mediciones posteriores.
- `--latencia-inicial 250` agrega latencia hasta el primer resumen confirmado.
- `--inventario-inicial` abre Inventario en cuanto aparece ese resumen,
  antes de los 20 s de actividad de fondo. Conserva la latencia inicial
  hasta volver a Inicio. Registra la respuesta al clic y cuánto tarda en
  mostrar la primera página completa. El segundo tiempo se comprueba cada
  100 ms. Este recorrido extra se incluye en el tiempo de «Entrar».
  Al comparar tamaños se cuentan los fallos de ambos recorridos.
- `--reinicio` vuelve a abrir Inicio y demora el resumen 900 ms para exigir
  que aparezca la copia reciente y después se confirme la actualización.
- `--vueltas 25` hace 100 aperturas adicionales de Ventas, Inventario,
  Listas y Productos. Mide filas visibles, GET y memoria JavaScript tras
  recolección forzada en la primera vuelta, cada cinco y en la última.

- `--visual` recorre dos veces las pantallas de escritorio con registros de prueba, incluidos Finanzas y los diálogos de Distribución. Agrega 450 ms de red tras la preparación de las copias. Comprueba presencia de datos y estabilidad de filas durante la actualización. Con `--visual --unificados` se comprueba la variante de Pedidos con catálogo y preventa juntos. Para reproducir usá `--productos 553 --clientes 30`. Con datos contables y de Tesorería ya registrados se exige el saldo y el asiento desde el primer dibujo de ambas vueltas. Se verifica también que las vistas previas no inicialicen Finanzas en una empresa nueva. La variante unificada deja la empresa sin configurar para comprobarlo.
- Estos recorridos complementan las mediciones de rendimiento y el arranque sin conexión. Usar `--sin-compilar` únicamente si ya se compiló esa misma versión para la prueba.

Con `--inventario-inicial --latencia-inicial 250` se registran también los viajes de red para la primera página al hacer clic después de aparecer el resumen de Inicio. En el ensayo local con 60.000 productos pasó de 646 a 363 ms al reunir productos y lotes en una respuesta. Con `--visual --finanzas-inicial` se abre el menú Finanzas tras el resumen y se registra la llegada de ambas vistas desde el envío de la clave y desde la apertura del menú. El tiempo hasta poder operar depende además de la validación de cada pantalla.

Ver [cambios, pruebas y puntos para revisar con Claude](SISTEMA-181.md).
